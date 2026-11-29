cronAdd("fieldops_repair_asset_overdue", "* * * * *", () => {
  try {
    const dao = $app.dao();
    const now = Date.now();
    const ist = new Date(now + 19800000).toISOString();
    const istDate = ist.slice(0, 10);
    const hhmm = ist.slice(11, 16);
    const str = (v) => String(v == null ? "" : v);
    const num = (v) => (isFinite(Number(v)) ? Number(v) : 0);
    const toMs = (v) => {
      if (!v) return NaN;
      const s = str(v).trim().replace(" ", "T");
      const t = new Date(s).getTime();
      return isFinite(t) ? t : new Date(str(v)).getTime();
    };

    const notify = (companyId, userId, type, title, body, priority) => {
      try {
        const n = new Record(dao.findCollectionByNameOrId("notifications"));
        n.set("company_id", str(companyId));
        n.set("user_id", str(userId));
        n.set("type", type);
        n.set("title", title);
        n.set("body", body);
        n.set("priority", priority || "HIGH");
        n.set("status", "UNREAD");
        n.set("ist_date", istDate);
        n.set("created", new Date(now).toISOString());
        dao.saveRecord(n);
      } catch (err) {}
    };

    const managers = (companyId) => {
      const out = [];
      for (const role of ["Supervisor", "Moderator", "Administrator", "Platform"]) {
        const rows = dao.findRecordsByFilter(
          "users", "company_id = {:c} && role = {:r} && status = 'Active'", "", 200, 0,
          { c: str(companyId), r: role }
        ) || [];
        for (const u of rows) out.push(u);
      }
      return out;
    };

    const overdueRows = dao.findRecordsByFilter(
      "repair_asset_movements",
      "late = false && transport_due_at != null && transport_completed_at = null && status != 'CLOSED'",
      "-transport_due_at", 500, 0
    ) || [];
    for (const mv of overdueRows) {
      const due = toMs(mv.get("transport_due_at"));
      if (!isFinite(due) || due > now) continue;
      const companyId = str(mv.get("company_id"));
      const serial = str(mv.get("serial_no"));
      let managerId = str(mv.get("responsible_user_id"));
      const jobCardId = str(mv.get("job_card_id"));
      if (jobCardId) {
        try {
          const job = dao.findRecordById("job_cards", jobCardId);
          managerId = str(job.get("responsible_manager_id") || managerId);
          if (managerId) {
            job.set("pending_asset_action", true);
            job.set("responsible_manager_id", managerId);
            dao.saveRecord(job);
          }
        } catch (err) {}
      }
      if (!managerId) {
        const list = managers(companyId);
        if (list.length) managerId = list[0].id;
      }
      const alreadyNotified = mv.get("overdue_notified") === true;
      mv.set("late", true);
      mv.set("status", "OVERDUE");
      if (managerId) mv.set("responsible_user_id", managerId);
      if (!alreadyNotified) {
        mv.set("overdue_notified", true);
        mv.set("overdue_notified_at", new Date(now).toISOString());
      }
      dao.saveRecord(mv);
      try {
        const asset = dao.findRecordById("repair_assets", str(mv.get("asset_id")));
        asset.set("late", true);
        if (managerId) asset.set("responsible_user_id", managerId);
        dao.saveRecord(asset);
      } catch (err) {}
      if (!alreadyNotified) {
        for (const u of managers(companyId)) {
          notify(companyId, u.id, "REPAIR_OVERDUE", "Repair transport overdue", serial + " crossed the 48 hour transport deadline. Manager processing is required.", "HIGH");
        }
      }
    }

    if (hhmm < "09:00" || hhmm >= "09:05") return;
    const companies = dao.findRecordsByFilter("companies", "id != ''", "", 200, 0) || [];
    for (const company of companies) {
      const companyId = str(company.id);
      const key = "repair.digest." + companyId + "." + istDate;
      const markers = dao.findRecordsByFilter("settings", "company_id = {:c} && key = {:k}", "", 1, 0, { c: companyId, k: key }) || [];
      if (markers.length) continue;
      const complaints = dao.findRecordsByFilter(
        "complaints",
        "company_id = {:c} && (source = 'PUBLIC_QR' || is_escalation = true) && status != 'CLOSED' && status != 'CANCELLED'",
        "", 500, 0, { c: companyId }
      ) || [];
      const repairs = dao.findRecordsByFilter(
        "repair_orders", "company_id = {:c} && stage != 'RELEASED' && stage != 'CANCELLED'", "", 500, 0, { c: companyId }
      ) || [];
      const holds = dao.findRecordsByFilter(
        "job_cards", "company_id = {:c} && status = 'ON_HOLD'", "", 500, 0, { c: companyId }
      ) || [];
      const late = dao.findRecordsByFilter(
        "repair_asset_movements",
        "company_id = {:c} && late = true && transport_completed_at = null && status != 'CLOSED'",
        "", 500, 0, { c: companyId }
      ) || [];
      const body = "Pending complaints: " + complaints.length + ". Pending repairs: " + repairs.length +
        ". Jobs on hold: " + holds.length + ". Overdue repair assets: " + late.length + ".";
      for (const u of managers(companyId)) {
        notify(companyId, u.id, "REPAIR_DIGEST", "Daily repair pendency digest", body, "HIGH");
      }
      const marker = new Record(dao.findCollectionByNameOrId("settings"));
      marker.set("company_id", companyId);
      marker.set("key", key);
      marker.set("value", "sent");
      dao.saveRecord(marker);
    }
  } catch (err) {}
});

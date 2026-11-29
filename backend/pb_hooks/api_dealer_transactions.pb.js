/**
 * Dealer/hub transaction drill-down (PocketBase 0.22 JSVM).
 *
 *   POST /api/fieldops/dealer-transactions/dealers   { hubId?, query? }
 *   POST /api/fieldops/dealer-transactions/transactions { dealerId, hubId?, query? }
 *   POST /api/fieldops/dealer-transactions/detail    { jobId, dealerId? }
 *
 * Sessions are passed in the JSON body as sessionToken, matching the other
 * custom fieldops routes.
 */
routerAdd("POST", "/api/fieldops/dealer-transactions/:action", (c) => {
  const action = String(c.pathParam("action") || "");
  const info = $apis.requestInfo(c);
  const body = info.data || {};
  const str = (v) => String(v == null ? "" : v);
  const parseJson = (v, fallback) => {
    if (v && typeof v === "object") return v;
    try { return JSON.parse(String(v || "")); } catch (err) { return fallback; }
  };
  const out = (status, data) => c.json(status, data);

  let user = null;
  try {
    const rows = $app.dao().findRecordsByFilter(
      "users", "active_session_token = {:t}", "", 1, 0,
      { t: str(body.sessionToken || "").trim() }
    ) || [];
    if (rows.length) {
      const expiry = Number(rows[0].get("session_expiry") || 0);
      if (!(expiry > 0 && Date.now() > expiry)) user = rows[0];
    }
  } catch (err) { user = null; }
  if (!user) return out(401, { success: false, code: "SESSION_INVALID", message: "Sign in again." });

  const dao = $app.dao();
  const rankMap = { Technician: 1, Supervisor: 2, Moderator: 3, Administrator: 4, Platform: 99 };
  const role = str(user.get("role"));
  const rank = rankMap[role] || 0;
  if (rank < 2) return out(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
  const companyId = str(user.get("company_id"));
  const userHub = str(user.get("hub_id"));
  const hubFilter = str(body.hubId || (role === "Supervisor" ? userHub : ""));
  const query = str(body.query || "").trim().toLowerCase();

  const findByJob = (collection, jobId) => {
    const rows = dao.findRecordsByFilter(collection, "job_card_id = {:j}", "-created", 100, 0, { j: str(jobId) }) || [];
    return rows.length ? rows[0] : null;
  };
  const nameOf = (collection, id, fields) => {
    if (!id) return "";
    try {
      const rec = dao.findRecordById(collection, str(id));
      for (const field of fields) {
        const v = str(rec.get(field));
        if (v) return v;
      }
    } catch (err) { /* missing relation */ }
    return "";
  };

  const jobRows = dao.findRecordsByFilter("job_cards", "company_id = {:c}", "-created", 2000, 0, { c: companyId }) || [];
  const vehicleRows = dao.findRecordsByFilter("vehicles", "company_id = {:c}", "", 2000, 0, { c: companyId }) || [];
  const vehicleDealer = {};
  const vehicleHub = {};
  for (const v of vehicleRows) {
    vehicleDealer[v.id] = str(v.get("dealer_id"));
    vehicleHub[v.id] = str(v.get("hub_id"));
  }
  const jobDealer = (job) => str(job.get("dealer_id")) || vehicleDealer[str(job.get("vehicle_id"))] || "";
  const jobHub = (job) => str(job.get("hub_id")) || vehicleHub[str(job.get("vehicle_id"))] || "";
  const matchesJob = (job, dealerId) => {
    if (dealerId && jobDealer(job) !== dealerId) return false;
    if (hubFilter && jobHub(job) !== hubFilter) return false;
    return true;
  };

  if (action === "dealers") {
    let dealers = dao.findRecordsByFilter("dealers", "company_id = {:c}", "name", 1000, 0, { c: companyId }) || [];
    if (hubFilter) dealers = dealers.filter((d) => str(d.get("hub_id")) === hubFilter);
    if (query) dealers = dealers.filter((d) => {
      const text = [str(d.get("dealer_code")), str(d.get("name")), str(d.get("city")), str(d.get("phone"))].join(" ").toLowerCase();
      return text.indexOf(query) >= 0;
    });
    const items = dealers.map((d) => {
      const id = d.id;
      const transactions = jobRows.filter((j) => matchesJob(j, id));
      return {
        id: id,
        dealerCode: str(d.get("dealer_code")),
        name: str(d.get("name")),
        hubId: str(d.get("hub_id")),
        hub: nameOf("service_hubs", d.get("hub_id"), ["hub_code", "name"]),
        regionId: str(d.get("region_id")),
        city: str(d.get("city")),
        phone: str(d.get("phone")),
        dealerType: str(d.get("dealer_type")),
        transactionCount: transactions.length,
        locationCount: 0,
        customFields: parseJson(d.get("custom_fields"), {})
      };
    });
    try {
      const locations = dao.findRecordsByFilter("dealer_locations", "company_id = {:c}", "", 2000, 0, { c: companyId }) || [];
      const byDealer = {};
      for (const loc of locations) {
        const key = str(loc.get("dealer_id"));
        byDealer[key] = (Number(byDealer[key]) || 0) + 1;
      }
      for (const item of items) item.locationCount = Number(byDealer[item.id]) || 0;
    } catch (err) { /* locations optional */ }
    return out(200, { success: true, items: items, total: items.length });
  }

  if (action === "transactions") {
    const dealerId = str(body.dealerId);
    if (!dealerId) return out(400, { success: false, code: "VALIDATION", message: "dealerId required." });
    let jobs = jobRows.filter((j) => matchesJob(j, dealerId));
    if (query) jobs = jobs.filter((j) => {
      const text = [str(j.get("job_code")), str(j.get("complaint_no")), str(j.get("vehicle_no")), str(j.get("client")), str(j.get("issue")), str(j.get("fault"))].join(" ").toLowerCase();
      return text.indexOf(query) >= 0;
    });
    const items = jobs.map((j) => {
      const repair = findByJob("repair_orders", j.id);
      const capa = findByJob("capa_records", j.id);
      return {
        id: j.id,
        jobId: j.id,
        jobCode: str(j.get("job_code")),
        complaintNo: str(j.get("complaint_no")),
        plate: str(j.get("vehicle_no")) || nameOf("vehicles", j.get("vehicle_id"), ["plate_no"]),
        client: str(j.get("client")),
        status: str(j.get("status")),
        created: str(j.get("created")),
        repairId: repair ? repair.id : "",
        repairNo: repair ? str(repair.get("repair_no")) : "",
        repairStage: repair ? str(repair.get("stage")) : "",
        capaId: capa ? capa.id : "",
        capaNo: capa ? str(capa.get("capa_no")) : "",
        capaStatus: capa ? str(capa.get("status")) : ""
      };
    });
    return out(200, { success: true, items: items, total: items.length });
  }

  if (action === "detail") {
    const jobId = str(body.jobId);
    if (!jobId) return out(400, { success: false, code: "VALIDATION", message: "jobId required." });
    let job = null;
    try { job = dao.findRecordById("job_cards", jobId); }
    catch (err) { return out(404, { success: false, code: "NOT_FOUND", message: "Job not found." }); }
    if (companyId && str(job.get("company_id")) !== companyId) return out(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });

    const repairRec = findByJob("repair_orders", job.id);
    const capaRec = findByJob("capa_records", job.id);
    const custodyRows = dao.findRecordsByFilter("asset_custody_events", "job_card_id = {:j}", "-occurred_at", 50, 0, { j: job.id }) || [];
    const assetRows = dao.findRecordsByFilter("repair_assets", "job_card_id = {:j}", "-created", 50, 0, { j: job.id }) || [];
    const complaint = str(job.get("complaint_no"))
      ? (dao.findRecordsByFilter("complaints", "complaint_no = {:n}", "", 1, 0, { n: str(job.get("complaint_no")) }) || [])[0]
      : null;
    const detail = {
      job: {
        id: job.id, jobCode: str(job.get("job_code")), complaintNo: str(job.get("complaint_no")),
        plate: str(job.get("vehicle_no")) || nameOf("vehicles", job.get("vehicle_id"), ["plate_no"]),
        client: str(job.get("client")), status: str(job.get("status")),
        rootCause: str(job.get("root_cause")), resolutionNotes: str(job.get("resolution_notes")),
        customFields: parseJson(job.get("custom_fields"), {})
      },
      complaint: complaint ? {
        id: complaint.id, complaintNo: str(complaint.get("complaint_no")),
        category: str(complaint.get("category")), description: str(complaint.get("description") || complaint.get("notes"))
      } : null,
      repair: repairRec ? {
        id: repairRec.id, repairNo: str(repairRec.get("repair_no")), stage: str(repairRec.get("stage")),
        priority: str(repairRec.get("priority")), reportedFault: str(repairRec.get("reported_fault")),
        diagnosis: str(repairRec.get("diagnosis")), workDone: str(repairRec.get("work_done")),
        vendor: str(repairRec.get("vendor")), customFields: parseJson(repairRec.get("custom_fields"), {})
      } : null,
      capa: capaRec ? {
        id: capaRec.id, capaNo: str(capaRec.get("capa_no")), status: str(capaRec.get("status")),
        severity: str(capaRec.get("severity")), rootCause: str(capaRec.get("root_cause")),
        correctiveAction: str(capaRec.get("corrective_action")),
        customFields: parseJson(capaRec.get("custom_fields"), {})
      } : null,
      custody: custodyRows.map((r) => ({
        id: r.id, type: str(r.get("custody_type")), status: str(r.get("status")),
        occurredAt: str(r.get("occurred_at")), notes: str(r.get("notes")),
        customFields: parseJson(r.get("custom_fields"), {})
      })),
      assets: assetRows.map((r) => ({
        id: r.id, serialNo: str(r.get("serial_no")), role: str(r.get("asset_role")),
        state: str(r.get("state")), customFields: parseJson(r.get("custom_fields"), {})
      }))
    };
    return out(200, { success: true, item: detail });
  }

  return out(404, { success: false, code: "NOT_FOUND", message: "Unknown dealer transaction action." });
});

routerAdd("POST", "/api/fieldops/repair-chain/:action", (c) => {
  const action = String(c.pathParam("action") || "");
  const info = $apis.requestInfo(c);
  const body = info.data || {};
  const out = (code, obj) => c.json(code, obj);
  const str = (v) => String(v == null ? "" : v);
  const num = (v) => (isFinite(Number(v)) ? Number(v) : 0);
  const toMs = (v) => {
    if (!v) return NaN;
    const s = str(v).trim().replace(" ", "T");
    const t = new Date(s).getTime();
    return isFinite(t) ? t : new Date(str(v)).getTime();
  };
  const pad = (n, w) => { let s = String(n); while (s.length < w) s = "0" + s; return s; };
  const mask = (v) => {
    const s = str(v);
    if (s.length <= 4) return s;
    if (s.length <= 8) return s.slice(0, 2) + "****" + s.slice(-2);
    return s.slice(0, 3) + "****" + s.slice(-4);
  };
  const sameHash = (a, b) => {
    const x = str(a).toLowerCase();
    const y = str(b).toLowerCase();
    if (!x || !y || x.length !== y.length) return false;
    let diff = 0;
    for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
    return diff === 0;
  };

  try {
    const dao = $app.dao();
    const now = Date.now();
    const ist = new Date(now + 19800000).toISOString();
    const istDate = ist.slice(0, 10);
    const ranks = { Technician: 1, Supervisor: 2, Moderator: 3, Administrator: 4, Platform: 99 };

    let user = null;
    try {
      const rows = dao.findRecordsByFilter(
        "users", "active_session_token = {:t}", "", 1, 0,
        { t: str(body.sessionToken || "").trim() }
      ) || [];
      if (rows.length) {
        const expiry = num(rows[0].get("session_expiry"));
        if (!(expiry > 0 && now > expiry)) user = rows[0];
      }
    } catch (err) { user = null; }
    if (!user) return out(401, { success: false, code: "SESSION_INVALID", message: "Sign in again." });

    const role = str(user.get("role"));
    const rank = ranks[role] || 0;
    const companyId = str(user.get("company_id"));
    const hubId = str(user.get("hub_id"));
    const parseJson = (v, fallback) => {
      if (v && typeof v === "object") return v;
      try { return JSON.parse(String(v || "")); } catch (err) { return fallback; }
    };
    const isoDate = (v) => {
      const s = str(v).trim();
      if (!s) return "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const d = new Date(s);
      return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
    };
    const customPayload = (entity, bodyObj) => {
      const raw = bodyObj.customFields !== undefined ? bodyObj.customFields : bodyObj.custom_fields;
      const cf = parseJson(raw || "{}", {}) || {};
      const errors = [];
      const rows = dao.findRecordsByFilter(
        "master_field_defs", "company_id = {:c} && entity = {:e} && active = true", "sort_order", 500, 0,
        { c: companyId, e: entity }
      ) || [];
      const defs = rows.sort((a, b) => Number(a.get("sort_order") || 0) - Number(b.get("sort_order") || 0));
      for (const def of defs) {
        const key = str(def.get("field_key"));
        const value = cf[key];
        if (def.get("required") && (value === undefined || value === null || str(value).trim() === "")) {
          errors.push("CF_REQUIRED:" + key);
          continue;
        }
        if (value === undefined || value === null || str(value).trim() === "") continue;
        const type = str(def.get("data_type") || "TEXT");
        if (type === "NUMBER" && !Number.isFinite(Number(value))) errors.push("CF_NUMBER:" + key);
        if (type === "DATE" && !isoDate(value)) errors.push("CF_DATE:" + key);
        if (type === "BOOLEAN" && ["true", "false", "1", "0"].indexOf(str(value).toLowerCase()) < 0) errors.push("CF_BOOLEAN:" + key);
        if (type === "SELECT" || type === "MULTISELECT") {
          const options = (parseJson(def.get("options"), []) || []).map(str);
          const values = type === "MULTISELECT" ? str(value).split("|") : [str(value)];
          for (const v of values) if (options.indexOf(v) < 0) errors.push("CF_OPTION:" + key);
        }
      }
      return { value: JSON.stringify(cf), errors: errors };
    };
    const scope = (extra) => {
      let f = "company_id = {:c}";
      const p = { c: companyId };
      if (role === "Supervisor" && hubId) { f += " && hub_id = {:h}"; p.h = hubId; }
      if (extra) f += " && " + extra;
      return { f: f, p: p };
    };

    const findAsset = (id, serial) => {
      const key = str(id || "").trim();
      const sn = str(serial || "").trim();
      if (key) {
        let rec = null;
        try { rec = dao.findRecordById("repair_assets", key); }
        catch (err) { throw new BadRequestError("Asset not found."); }
        if (companyId && str(rec.get("company_id")) !== companyId) throw new BadRequestError("Asset is outside your company.");
        return rec;
      }
      if (sn) {
        const sc = scope("serial_no = {:s}");
        const rows = dao.findRecordsByFilter("repair_assets", sc.f, "", 1, 0, Object.assign(sc.p, { s: sn })) || [];
        if (rows.length) return rows[0];
      }
      throw new BadRequestError("assetId or serialNo is required.");
    };

    const recipientPhone = (type, id) => {
      if (str(type).toUpperCase() !== "DEALER") return str(body.recipientPhone || "");
      try {
        const d = dao.findRecordById("dealers", str(id));
        return str(d.get("phone") || d.get("contact") || "").replace(/[^0-9+]/g, "");
      } catch (err) { return ""; }
    };

    const notify = (userId, type, title, message, priority) => {
      try {
        const n = new Record(dao.findCollectionByNameOrId("notifications"));
        n.set("company_id", companyId);
        n.set("user_id", str(userId));
        n.set("type", type);
        n.set("title", title);
        n.set("body", message);
        n.set("priority", priority || "HIGH");
        n.set("status", "UNREAD");
        n.set("ist_date", istDate);
        n.set("created", new Date().toISOString());
        dao.saveRecord(n);
      } catch (err) {}
    };

    const audit = (type, details) => {
      try {
        const a = new Record(dao.findCollectionByNameOrId("audit_logs"));
        a.set("company_id", companyId);
        a.set("timestamp", new Date().toISOString());
        a.set("user_id", user.id);
        a.set("activity_type", type);
        a.set("details", JSON.stringify(details || {}));
        dao.saveRecord(a);
      } catch (err) {}
    };

    const ACTIONS = {
      ISSUE_BUFFER: { movement: "BUFFER_ISSUE", purpose: "BUFFER_HANDOFF", from: ["WITH_DEALER", "IN_STOCK"], to: "WITH_CUSTOMER", debit: "DEALER", credit: "CUSTOMER", role: "BUFFER", dueHours: 48 },
      PICKUP_ORIGINAL: { movement: "ORIGINAL_PICKUP", purpose: "ORIGINAL_TRANSPORT", from: ["WITH_CUSTOMER", "WITH_DEALER"], to: "WITH_DEALER", debit: "CUSTOMER", credit: "DEALER", role: "ORIGINAL" },
      ORIGINAL_TO_HUB: { movement: "ORIGINAL_TO_HUB", purpose: "ORIGINAL_TRANSPORT", from: ["WITH_DEALER"], to: "AT_HUB", debit: "DEALER", credit: "HUB", role: "ORIGINAL", photo: true, checkDue: true },
      HUB_TO_SUPPLIER: { movement: "HUB_TO_SUPPLIER", purpose: "ORIGINAL_TRANSPORT", from: ["AT_HUB"], to: "WITH_SUPPLIER", debit: "HUB", credit: "SUPPLIER", role: "ORIGINAL" },
      SUPPLIER_TO_HUB: { movement: "SUPPLIER_TO_HUB", purpose: "ORIGINAL_TRANSPORT", from: ["WITH_SUPPLIER"], to: "AT_HUB", debit: "SUPPLIER", credit: "HUB", role: "ORIGINAL" },
      HUB_TO_DEALER: { movement: "HUB_TO_DEALER", purpose: "ORIGINAL_TRANSPORT", from: ["AT_HUB"], to: "WITH_DEALER", debit: "HUB", credit: "DEALER", role: "ORIGINAL" },
      DEALER_TO_CUSTOMER: { movement: "DEALER_TO_CUSTOMER", purpose: "CUSTOMER_HANDOVER", from: ["WITH_DEALER"], to: "WITH_CUSTOMER", debit: "DEALER", credit: "CUSTOMER", role: "BUFFER" },
      BUFFER_RETURN: { movement: "BUFFER_RETURN", purpose: "BUFFER_HANDOFF", from: ["WITH_CUSTOMER"], to: "WITH_DEALER", debit: "CUSTOMER", credit: "DEALER", role: "BUFFER" }
    };

    if (action === "assets" || action === "list") {
      const filters = [];
      if (body.jobCardId) filters.push("job_card_id = {:j}");
      if (body.dealerId) filters.push("dealer_id = {:d}");
      if (body.state) filters.push("state = {:s}");
      if (body.assetRole) filters.push("asset_role = {:r}");
      const sc = scope(filters.join(" && "));
      if (body.jobCardId) sc.p.j = str(body.jobCardId);
      if (body.dealerId) sc.p.d = str(body.dealerId);
      if (body.state) sc.p.s = str(body.state);
      if (body.assetRole) sc.p.r = str(body.assetRole);
      const rows = dao.findRecordsByFilter("repair_assets", sc.f, "-created", 500, 0, sc.p) || [];
      const items = rows.map((r) => ({
        id: r.id, jobCardId: str(r.get("job_card_id")), dealerId: str(r.get("dealer_id")),
        serialNo: str(r.get("serial_no")), partCode: str(r.get("part_code")),
        assetRole: str(r.get("asset_role")), state: str(r.get("state")),
        custodianType: str(r.get("custodian_type")), dueAt: str(r.get("transport_due_at")),
        late: r.get("late") === true, permanent: r.get("is_permanent") === true,
        customFields: parseJson(r.get("custom_fields"), {})
      }));
      return out(200, { success: true, items: items, total: items.length });
    }

    if (action === "movements") {
      const filters = [];
      if (body.jobCardId) filters.push("job_card_id = {:j}");
      if (body.assetId) filters.push("asset_id = {:a}");
      if (body.status) filters.push("status = {:s}");
      const sc = scope(filters.join(" && "));
      if (body.jobCardId) sc.p.j = str(body.jobCardId);
      if (body.assetId) sc.p.a = str(body.assetId);
      if (body.status) sc.p.s = str(body.status);
      const rows = dao.findRecordsByFilter("repair_asset_movements", sc.f, "-occurred_at", 500, 0, sc.p) || [];
      const items = rows.map((r) => ({
        id: r.id, assetId: str(r.get("asset_id")), jobCardId: str(r.get("job_card_id")),
        type: str(r.get("movement_type")), serialNo: str(r.get("serial_no")),
        debit: str(r.get("debit_party_type")), credit: str(r.get("credit_party_type")),
        status: str(r.get("status")), occurredAt: str(r.get("occurred_at")),
        dueAt: str(r.get("transport_due_at")), completedAt: str(r.get("transport_completed_at")),
        late: r.get("late") === true, notes: str(r.get("notes")),
        customFields: parseJson(r.get("custom_fields"), {})
      }));
      return out(200, { success: true, items: items, total: items.length });
    }

    if (action === "create-buffer") {
      if (rank < 2) return out(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
      const serial = str(body.serialNo || "").trim();
      if (!serial) return out(400, { success: false, code: "VALIDATION", message: "serialNo is required." });
      let job = null;
      if (body.jobCardId) {
        try { job = dao.findRecordById("job_cards", str(body.jobCardId)); }
        catch (err) { return out(400, { success: false, code: "VALIDATION", message: "jobCardId not found." }); }
      }
      const dealerId = str(body.dealerId || (job && job.get("dealer_id")) || "").trim();
      const hub = str(body.hubId || (job && job.get("hub_id")) || hubId);
      const roleName = str(body.assetRole || "BUFFER").toUpperCase() === "ORIGINAL" ? "ORIGINAL" : "BUFFER";
      const sc = scope("serial_no = {:s}");
      const dup = dao.findRecordsByFilter("repair_assets", sc.f, "", 5, 0, Object.assign(sc.p, { s: serial })) || [];
      if (dup.length) return out(409, { success: false, code: "DUPLICATE_SERIAL", message: "Serial already registered: " + serial });

      const rec = new Record(dao.findCollectionByNameOrId("repair_assets"));
      rec.set("company_id", companyId);
      if (hub) rec.set("hub_id", hub);
      if (job) rec.set("job_card_id", job.id);
      if (str(body.complaintId || (job && job.get("complaint_id")) || "")) rec.set("complaint_id", str(body.complaintId || job.get("complaint_id")));
      if (str(body.vehicleId || (job && job.get("vehicle_id")) || "")) rec.set("vehicle_id", str(body.vehicleId || job.get("vehicle_id")));
      if (dealerId) rec.set("dealer_id", dealerId);
      if (str(body.clientId || (job && job.get("client_id")) || "")) rec.set("client_id", str(body.clientId || job.get("client_id")));
      rec.set("line_type", roleName);
      rec.set("asset_role", roleName);
      rec.set("line_status", "OPEN");
      rec.set("part_code", str(body.partCode || ""));
      rec.set("part_name", str(body.partName || ""));
      rec.set("serial_no", serial);
      rec.set("model", str(body.model || ""));
      rec.set("state", dealerId ? "WITH_DEALER" : "IN_STOCK");
      rec.set("custodian_type", dealerId ? "DEALER" : "HUB");
      rec.set("custodian_id", dealerId || hub);
      rec.set("serial_photo_url", str(body.serialPhotoUrl || ""));
      rec.set("notes", str(body.notes || ""));
      const assetCustom = customPayload("REPAIR_ASSET", body);
      if (assetCustom.errors.length) return out(400, { success: false, code: "CF_VALIDATION", message: "Invalid custom fields: " + assetCustom.errors.join(", ") });
      rec.set("custom_fields", assetCustom.value);
      rec.set("client_request_id", str(body.clientRequestId || ""));
      rec.set("ist_date", istDate);
      rec.set("fiscal_year", ist.slice(0, 4));
      try { dao.saveRecord(rec); }
      catch (err) { return out(400, { success: false, code: "SAVE_FAILED", message: str(err.message || err) }); }
      audit("REPAIR_ASSET_CREATED", { assetId: rec.id, serialNo: serial, jobCardId: job ? job.id : "" });
      return out(200, { success: true, item: { id: rec.id, serialNo: serial, state: str(rec.get("state")) } });
    }

    if (action === "challenge") {
      const handoff = str(body.handoff || "").toUpperCase();
      const purpose = str(body.purpose || (ACTIONS[handoff] && ACTIONS[handoff].purpose) || "BUFFER_HANDOFF").toUpperCase();
      const recipientType = str(body.recipientType || "DEALER").toUpperCase();
      const recipientId = str(body.recipientId || body.dealerId || "").trim();
      if (!recipientId) return out(400, { success: false, code: "VALIDATION", message: "recipientId or dealerId is required." });
      const phone = recipientPhone(recipientType, recipientId);
      const salt = $security.randomString(16);
      const rec = new Record(dao.findCollectionByNameOrId("verification_challenges"));
      rec.set("company_id", companyId);
      rec.set("purpose", purpose);
      rec.set("handoff", handoff);
      rec.set("payload", {
        handoff: handoff, jobCardId: str(body.jobCardId || ""), assetId: str(body.assetId || ""),
        serialNo: str(body.serialNo || ""), dealerId: recipientId,
        evidencePhotoUrl: str(body.evidencePhotoUrl || ""), notes: str(body.notes || "")
      });
      rec.set("ref_collection", str(body.refCollection || "job_cards"));
      rec.set("ref_id", str(body.refId || body.jobCardId || ""));
      rec.set("channel", "APP_SMS");
      rec.set("origin", str(body.origin || "APP").toUpperCase() === "WEB" ? "WEB" : "APP");
      rec.set("recipient_type", recipientType);
      rec.set("recipient_id", recipientId);
      rec.set("recipient_phone_masked", mask(phone));
      rec.set("code_hash", "");
      rec.set("code_salt", salt);
      rec.set("hash_algo", "SHA256(salt+code)");
      rec.set("status", "PENDING");
      rec.set("attempts", 0);
      rec.set("max_attempts", 5);
      rec.set("expires_at", new Date(now + 10 * 60000).toISOString());
      rec.set("created_by", user.id);
      rec.set("client_request_id", str(body.clientRequestId || ""));
      rec.set("ist_date", istDate);
      try { dao.saveRecord(rec); }
      catch (err) { return out(400, { success: false, code: "SAVE_FAILED", message: str(err.message || err) }); }
      audit("REPAIR_CHALLENGE_CREATED", { challengeId: rec.id, purpose: purpose, recipientId: recipientId });
      return out(200, {
        success: true, challengeId: rec.id, salt: salt, expiresAt: str(rec.get("expires_at")),
        recipientType: recipientType, recipientId: recipientId, recipientPhone: phone,
        recipientPhoneMasked: mask(phone), codeLength: 6
      });
    }

    if (action === "pending-challenges") {
      const sc = scope("status = 'PENDING' && origin = 'WEB'");
      const rows = dao.findRecordsByFilter("verification_challenges", sc.f, "-created", 100, 0, sc.p) || [];
      const items = [];
      for (const r of rows) {
        const exp = toMs(r.get("expires_at"));
        if (!isFinite(exp) || exp < now) continue;
        items.push({
          challengeId: r.id, purpose: str(r.get("purpose")), handoff: str(r.get("handoff")),
          refId: str(r.get("ref_id")), payload: r.get("payload"),
          salt: str(r.get("code_salt")), recipientType: str(r.get("recipient_type")),
          recipientId: str(r.get("recipient_id")), recipientPhoneMasked: str(r.get("recipient_phone_masked")),
          expiresAt: str(r.get("expires_at"))
        });
      }
      return out(200, { success: true, items: items, total: items.length });
    }

    if (action === "commit-challenge") {
      let ch;
      try { ch = dao.findRecordById("verification_challenges", str(body.challengeId)); }
      catch (err) { return out(404, { success: false, code: "NOT_FOUND", message: "Challenge not found." }); }
      if (companyId && str(ch.get("company_id")) !== companyId) return out(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
      if (str(ch.get("status")) !== "PENDING") return out(409, { success: false, code: "CHALLENGE_STATE", message: "Challenge is no longer pending." });
      const exp = toMs(ch.get("expires_at"));
      if (!isFinite(exp) || exp < now) {
        ch.set("status", "EXPIRED");
        dao.saveRecord(ch);
        return out(410, { success: false, code: "EXPIRED", message: "Challenge expired." });
      }
      const hash = str(body.codeHash || "").trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(hash)) return out(400, { success: false, code: "VALIDATION", message: "codeHash must be a 64-character SHA-256 hex string." });
      ch.set("code_hash", hash);
      ch.set("status", "SENT");
      ch.set("sent_at", new Date().toISOString());
      dao.saveRecord(ch);
      return out(200, { success: true, challengeId: ch.id });
    }

    if (action === "handoff") {
      if (rank < 2) return out(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
      const handoff = str(body.handoff || "").toUpperCase();
      const spec = ACTIONS[handoff];
      if (!spec) return out(400, { success: false, code: "VALIDATION", message: "Unknown handoff action: " + handoff });
      let ch;
      try { ch = dao.findRecordById("verification_challenges", str(body.challengeId)); }
      catch (err) { return out(404, { success: false, code: "NOT_FOUND", message: "Challenge not found." }); }
      if (companyId && str(ch.get("company_id")) !== companyId) return out(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
      if (str(ch.get("purpose")) !== spec.purpose) return out(400, { success: false, code: "PURPOSE_MISMATCH", message: "Challenge purpose does not match this handoff." });
      if (str(ch.get("status")) !== "SENT") return out(409, { success: false, code: "CHALLENGE_STATE", message: "Challenge has not been sent or is already used." });
      const exp = toMs(ch.get("expires_at"));
      if (!isFinite(exp) || exp < now) {
        ch.set("status", "EXPIRED");
        dao.saveRecord(ch);
        return out(410, { success: false, code: "EXPIRED", message: "Challenge expired." });
      }
      const attempts = num(ch.get("attempts")) + 1;
      if (attempts > num(ch.get("max_attempts") || 5)) {
        ch.set("status", "LOCKED");
        ch.set("attempts", attempts);
        dao.saveRecord(ch);
        audit("REPAIR_OTP_LOCKED", { challengeId: ch.id });
        return out(429, { success: false, code: "OTP_LOCKED", message: "Too many failed attempts." });
      }
      ch.set("attempts", attempts);
      if (!sameHash(str(ch.get("code_hash")), body.codeHash)) {
        dao.saveRecord(ch);
        return out(401, { success: false, code: "OTP_INVALID", message: "Code does not match.", attemptsLeft: Math.max(0, num(ch.get("max_attempts") || 5) - attempts) });
      }

      const asset = findAsset(body.assetId, body.serialNo);
      const currentState = str(asset.get("state"));
      if (spec.from.indexOf(currentState) < 0) return out(409, { success: false, code: "STATE_CONFLICT", message: "Asset is " + currentState + ", expected " + spec.from.join(" or ") + "." });
      if (spec.role && str(asset.get("asset_role")) !== spec.role) return out(400, { success: false, code: "ROLE_MISMATCH", message: "This handoff needs a " + spec.role + " asset." });
      if (spec.photo && !str(body.evidencePhotoUrl || "").trim()) return out(400, { success: false, code: "PHOTO_REQUIRED", message: "Serial-number photo is required for transport." });

      let job = null;
      const jobCardId = str(body.jobCardId || asset.get("job_card_id"));
      if (jobCardId) {
        try { job = dao.findRecordById("job_cards", jobCardId); }
        catch (err) { return out(400, { success: false, code: "VALIDATION", message: "jobCardId not found." }); }
        if (!str(asset.get("job_card_id"))) asset.set("job_card_id", job.id);
      }

      const dueAt = handoff === "ISSUE_BUFFER" ? new Date(now + spec.dueHours * 3600000).toISOString() : str(asset.get("transport_due_at") || "");
      const late = spec.checkDue && dueAt && now > toMs(dueAt);
      const custodianId = spec.credit === "DEALER"
        ? str(body.dealerId || asset.get("dealer_id") || (job && job.get("dealer_id")) || "")
        : spec.credit === "HUB"
          ? str(body.hubId || asset.get("hub_id") || hubId)
          : spec.credit === "CUSTOMER"
            ? str(body.customerId || "")
            : str(body.supplierId || "");

      const mv = new Record(dao.findCollectionByNameOrId("repair_asset_movements"));
      mv.set("company_id", companyId);
      if (hubId || body.hubId) mv.set("hub_id", str(body.hubId || asset.get("hub_id") || hubId));
      mv.set("asset_id", asset.id);
      if (job) mv.set("job_card_id", job.id);
      if (str(body.complaintId || asset.get("complaint_id") || (job && job.get("complaint_id")) || "")) {
        mv.set("complaint_id", str(body.complaintId || asset.get("complaint_id") || job.get("complaint_id")));
      }
      if (str(body.repairOrderId || "")) mv.set("repair_order_id", str(body.repairOrderId));
      mv.set("movement_group_id", "CHG-" + ch.id);
      mv.set("movement_type", spec.movement);
      mv.set("asset_role", spec.role);
      mv.set("debit_party_type", spec.debit);
      mv.set("credit_party_type", spec.credit);
      mv.set("debit_role", str(asset.get("asset_role")));
      mv.set("credit_role", str(asset.get("asset_role")));
      mv.set("serial_no", str(asset.get("serial_no")));
      mv.set("qty", 1);
      mv.set("otp_challenge_id", ch.id);
      mv.set("evidence_photo_url", str(body.evidencePhotoUrl || ""));
      mv.set("occurred_at", new Date().toISOString());
      mv.set("status", late ? "OVERDUE" : "VERIFIED");
      if (dueAt) mv.set("transport_due_at", dueAt);
      if (handoff === "ORIGINAL_TO_HUB") mv.set("transport_completed_at", new Date().toISOString());
      if (late) {
        mv.set("late", true);
        mv.set("responsible_user_id", user.id);
        mv.set("notes", str(body.notes || "") + " | Overdue transport accepted; responsibility moved to manager.");
      } else {
        mv.set("notes", str(body.notes || ""));
      }
      mv.set("client_request_id", str(body.clientRequestId || ""));
      const movementCustom = customPayload("REPAIR_MOVEMENT", body);
      if (movementCustom.errors.length) return out(400, { success: false, code: "CF_VALIDATION", message: "Invalid custom fields: " + movementCustom.errors.join(", ") });
      mv.set("custom_fields", movementCustom.value);
      mv.set("ist_date", istDate);
      mv.set("fiscal_year", ist.slice(0, 4));
      try { dao.saveRecord(mv); }
      catch (err) { return out(400, { success: false, code: "SAVE_FAILED", message: str(err.message || err) }); }

      asset.set("state", spec.to);
      asset.set("custodian_type", spec.credit);
      asset.set("custodian_id", custodianId);
      asset.set("line_status", spec.to === "CONVERTED_PERMANENT" ? "CONVERTED" : "IN_TRANSIT");
      if (handoff === "ISSUE_BUFFER") {
        asset.set("buffer_issued_at", new Date().toISOString());
        asset.set("transport_due_at", dueAt);
      }
      if (handoff === "ORIGINAL_TO_HUB") asset.set("transport_completed_at", new Date().toISOString());
      if (late) {
        asset.set("late", true);
        asset.set("responsible_user_id", user.id);
      }
      if (str(body.serialPhotoUrl || "").trim()) asset.set("serial_photo_url", str(body.serialPhotoUrl));
      dao.saveRecord(asset);

      if (job) {
        if (handoff === "ISSUE_BUFFER") {
          job.set("buffer_asset_id", asset.id);
          job.set("buffer_issued_at", new Date().toISOString());
          job.set("asset_chain_status", "BUFFER_ISSUED");
        }
        if (handoff === "ORIGINAL_TO_HUB") {
          job.set("original_asset_id", asset.id);
          job.set("original_transport_status", late ? "OVERDUE" : "RECEIVED");
          job.set("asset_chain_status", "AT_HUB");
        }
        if (late) {
          job.set("responsible_manager_id", user.id);
          job.set("pending_asset_action", true);
        }
        dao.saveRecord(job);
      }
      ch.set("status", "VERIFIED");
      ch.set("verified_at", new Date().toISOString());
      ch.set("verified_by", user.id);
      dao.saveRecord(ch);

      audit("REPAIR_ASSET_HANDOFF", { challengeId: ch.id, handoff: handoff, movementId: mv.id, assetId: asset.id, serialNo: str(asset.get("serial_no")), late: late });
      if (late) notify(user.id, "REPAIR_OVERDUE", "Repair transport overdue", str(asset.get("serial_no")) + " was transported after the 48 hour deadline. Manager processing is now required.", "HIGH");
      return out(200, { success: true, movementId: mv.id, assetId: asset.id, state: spec.to, dueAt: dueAt, late: late });
    }

    if (action === "custom-set") {
      if (rank < 2) return out(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
      const kind = str(body.kind || "asset").toLowerCase() === "movement" ? "movement" : "asset";
      const entity = kind === "movement" ? "REPAIR_MOVEMENT" : "REPAIR_ASSET";
      const collection = kind === "movement" ? "repair_asset_movements" : "repair_assets";
      let rec = null;
      try { rec = dao.findRecordById(collection, str(body.id)); }
      catch (err) { return out(404, { success: false, code: "NOT_FOUND", message: "Record not found." }); }
      if (companyId && str(rec.get("company_id")) !== companyId) return out(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
      const custom = customPayload(entity, body);
      if (custom.errors.length) return out(400, { success: false, code: "CF_VALIDATION", message: "Invalid custom fields: " + custom.errors.join(", ") });
      rec.set("custom_fields", custom.value);
      try { dao.saveRecord(rec); }
      catch (err) { return out(400, { success: false, code: "SAVE_FAILED", message: str(err.message || err) }); }
      audit("REPAIR_CUSTOM_FIELDS_SET", { kind: kind, id: rec.id });
      return out(200, { success: true, item: { id: rec.id, kind: kind, customFields: parseJson(custom.value, {}) } });
    }

    if (action === "convert") {
      if (rank < 2) return out(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
      const asset = findAsset(body.assetId, body.serialNo);
      if (str(asset.get("asset_role")) !== "BUFFER") return out(400, { success: false, code: "ROLE_MISMATCH", message: "Only buffer assets can be converted." });
      const reason = str(body.reason || "").trim();
      if (!reason) return out(400, { success: false, code: "VALIDATION", message: "Conversion reason is required." });
      asset.set("state", "CONVERTED_PERMANENT");
      asset.set("custodian_type", "CUSTOMER");
      asset.set("line_status", "CONVERTED");
      asset.set("is_permanent", true);
      asset.set("conversion_reason", reason);
      asset.set("converted_at", new Date().toISOString());
      dao.saveRecord(asset);
      const mv = new Record(dao.findCollectionByNameOrId("repair_asset_movements"));
      mv.set("company_id", companyId);
      mv.set("hub_id", str(asset.get("hub_id") || hubId));
      mv.set("asset_id", asset.id);
      mv.set("job_card_id", str(asset.get("job_card_id")));
      mv.set("complaint_id", str(asset.get("complaint_id")));
      mv.set("movement_type", "BUFFER_CONVERT_PERMANENT");
      mv.set("asset_role", "BUFFER");
      mv.set("debit_party_type", "DEALER");
      mv.set("credit_party_type", "CUSTOMER");
      mv.set("serial_no", str(asset.get("serial_no")));
      mv.set("qty", 1);
      mv.set("occurred_at", new Date().toISOString());
      mv.set("status", "CLOSED");
      mv.set("notes", reason);
      mv.set("ist_date", istDate);
      dao.saveRecord(mv);
      audit("REPAIR_BUFFER_CONVERTED", { assetId: asset.id, serialNo: str(asset.get("serial_no")), reason: reason });
      return out(200, { success: true, assetId: asset.id, state: "CONVERTED_PERMANENT" });
    }

    if (action === "digest") {
      if (rank < 2) return out(403, { success: false, code: "FORBIDDEN", message: "Manager role required." });
      const base = companyId ? { c: companyId } : {};
      const cf = companyId ? "company_id = {:c}" : "id != ''";
      const complaints = dao.findRecordsByFilter(
        "complaints", cf + " && (source = 'PUBLIC_QR' || is_escalation = true) && status != 'CLOSED' && status != 'CANCELLED'",
        "-created", 100, 0, base
      ) || [];
      const repairs = dao.findRecordsByFilter(
        "repair_orders", cf + " && stage != 'RELEASED' && stage != 'CANCELLED'", "-created", 100, 0, base
      ) || [];
      const holds = dao.findRecordsByFilter("job_cards", cf + " && status = 'ON_HOLD'", "-updated", 100, 0, base) || [];
      const overdue = dao.findRecordsByFilter(
        "repair_asset_movements", cf + " && late = true && transport_completed_at = null && status != 'CLOSED'",
        "-transport_due_at", 100, 0, base
      ) || [];
      const shapeComplaint = (r) => ({
        id: r.id, complaintNo: str(r.get("complaint_no")), audience: str(r.get("audience")),
        description: str(r.get("description")), urgency: str(r.get("urgency")),
        status: str(r.get("status")), reportedAt: str(r.get("reported_at"))
      });
      const shapeRepair = (r) => ({
        id: r.id, repairNo: str(r.get("repair_no")), stage: str(r.get("stage")),
        promisedAt: str(r.get("promised_at")), reportedFault: str(r.get("reported_fault"))
      });
      const shapeJob = (r) => ({
        id: r.id, jobCode: str(r.get("job_code")), status: str(r.get("status")),
        plateNo: str(r.get("plate_no")), assetChainStatus: str(r.get("asset_chain_status"))
      });
      const shapeOverdue = (r) => ({
        id: r.id, movementType: str(r.get("movement_type")), serialNo: str(r.get("serial_no")),
        dueAt: str(r.get("transport_due_at")), jobCardId: str(r.get("job_card_id")),
        responsibleUserId: str(r.get("responsible_user_id"))
      });
      return out(200, {
        success: true,
        counts: {
          pendingComplaints: complaints.length, pendingRepairs: repairs.length,
          jobsOnHold: holds.length, overdueAssets: overdue.length
        },
        pendingComplaints: complaints.slice(0, 30).map(shapeComplaint),
        pendingRepairs: repairs.slice(0, 30).map(shapeRepair),
        jobsOnHold: holds.slice(0, 30).map(shapeJob),
        overdueAssets: overdue.slice(0, 30).map(shapeOverdue)
      });
    }

    return out(400, { success: false, code: "UNKNOWN_ACTION", message: "Unknown action: " + action });
  } catch (err) {
    if (err instanceof BadRequestError) return out(400, { success: false, code: "VALIDATION", message: str(err.message || err) });
    return out(500, { success: false, message: "repair-chain failed: " + str(err.message || err) });
  }
});

routerAdd("POST", "/api/fieldops/public-tokens/:action", (c) => {
  const action = String(c.pathParam("action") || "");
  const info = $apis.requestInfo(c);
  const body = info.data || {};
  const out = (code, obj) => c.json(code, obj);
  const str = (v) => String(v == null ? "" : v);
  const num = (v) => (isFinite(Number(v)) ? Number(v) : 0);

  try {
    const dao = $app.dao();
    const ranks = { Technician: 1, Supervisor: 2, Moderator: 3, Administrator: 4, Platform: 99 };
    let user = null;
    try {
      const rows = dao.findRecordsByFilter("users", "active_session_token = {:t}", "", 1, 0, { t: str(body.sessionToken || "").trim() }) || [];
      if (rows.length) {
        const expiry = num(rows[0].get("session_expiry"));
        if (!(expiry > 0 && Date.now() > expiry)) user = rows[0];
      }
    } catch (err) { user = null; }
    if (!user) return out(401, { success: false, code: "SESSION_INVALID", message: "Sign in again." });
    if ((ranks[str(user.get("role"))] || 0) < 2) return out(403, { success: false, code: "FORBIDDEN", message: "Manager role required." });
    const companyId = str(user.get("company_id"));
    const role = str(user.get("role"));
    const hubId = str(user.get("hub_id"));

    if (action === "create") {
      const audience = str(body.audience || "CUSTOMER").toUpperCase() === "DEALER" ? "DEALER" : "CUSTOMER";
      const token = "PC-" + $security.randomString(24);
      const rec = new Record(dao.findCollectionByNameOrId("public_form_tokens"));
      rec.set("company_id", companyId);
      if (body.hubId || hubId) rec.set("hub_id", str(body.hubId || hubId));
      if (body.dealerId) rec.set("dealer_id", str(body.dealerId));
      rec.set("audience", audience);
      rec.set("token", token);
      rec.set("label", str(body.label || audience + " complaint QR"));
      rec.set("status", "ACTIVE");
      rec.set("submissions", 0);
      rec.set("created_by", user.id);
      rec.set("created_at", new Date().toISOString());
      rec.set("ist_date", new Date(Date.now() + 19800000).toISOString().slice(0, 10));
      dao.saveRecord(rec);
      return out(200, { success: true, id: rec.id, token: token, url: "#/public/complaint?token=" + token });
    }

    if (action === "list") {
      let filter = "company_id = {:c}";
      const params = { c: companyId };
      if (role === "Supervisor" && hubId) { filter += " && hub_id = {:h}"; params.h = hubId; }
      const rows = dao.findRecordsByFilter("public_form_tokens", filter, "-created", 200, 0, params) || [];
      const items = rows.map((r) => ({
        id: r.id, token: str(r.get("token")), audience: str(r.get("audience")),
        label: str(r.get("label")), status: str(r.get("status")),
        submissions: num(r.get("submissions")), url: "#/public/complaint?token=" + str(r.get("token"))
      }));
      return out(200, { success: true, items: items, total: items.length });
    }

    if (action === "revoke") {
      let rec;
      try { rec = dao.findRecordById("public_form_tokens", str(body.id)); }
      catch (err) { return out(404, { success: false, code: "NOT_FOUND", message: "Token not found." }); }
      if (str(rec.get("company_id")) !== companyId) return out(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
      rec.set("status", "REVOKED");
      dao.saveRecord(rec);
      return out(200, { success: true, id: rec.id });
    }

    return out(400, { success: false, code: "UNKNOWN_ACTION", message: "Unknown action: " + action });
  } catch (err) {
    return out(500, { success: false, message: "public-tokens failed: " + str(err.message || err) });
  }
});

routerAdd("POST", "/api/fieldops/public/complaint", (c) => {
  const info = $apis.requestInfo(c);
  const body = info.data || {};
  const out = (code, obj) => c.json(code, obj);
  const str = (v) => String(v == null ? "" : v);

  try {
    const dao = $app.dao();
    const now = Date.now();
    const tokenValue = str(body.token || "").trim();
    if (!tokenValue) return out(400, { success: false, code: "VALIDATION", message: "QR token is required." });
    const tokens = dao.findRecordsByFilter("public_form_tokens", "token = {:t} && status = 'ACTIVE'", "", 1, 0, { t: tokenValue }) || [];
    if (!tokens.length) return out(404, { success: false, code: "INVALID_TOKEN", message: "This complaint QR is inactive or invalid." });
    const token = tokens[0];
    const description = str(body.description || "").trim();
    if (!description) return out(400, { success: false, code: "VALIDATION", message: "Please describe the problem." });
    const phone = str(body.customerPhone || body.phone || "").trim();
    const bucket = Math.floor(now / 600000);
    const crid = "PUBQR:" + tokenValue + ":" + phone + ":" + bucket;
    const dup = dao.findRecordsByFilter("complaints", "client_request_id = {:c}", "", 1, 0, { c: crid }) || [];
    if (dup.length) {
      return out(200, {
        success: true, duplicate: true, id: dup[0].id,
        complaintNo: str(dup[0].get("complaint_no")), message: "Complaint already recorded."
      });
    }

    let hubId = str(token.get("hub_id"));
    if (!hubId && str(token.get("dealer_id"))) {
      try { hubId = str(dao.findRecordById("dealers", str(token.get("dealer_id"))).get("hub_id")); }
      catch (err) { hubId = ""; }
    }
    if (!hubId) {
      const hubs = dao.findRecordsByFilter("service_hubs", "company_id = {:c}", "", 1, 0, { c: str(token.get("company_id")) }) || [];
      if (hubs.length) hubId = hubs[0].id;
    }
    if (!hubId) return out(400, { success: false, code: "NO_HUB", message: "No hub is configured for this QR token." });

    const rec = new Record(dao.findCollectionByNameOrId("complaints"));
    rec.set("company_id", str(token.get("company_id")));
    rec.set("hub_id", hubId);
    if (str(token.get("dealer_id"))) rec.set("dealer_id", str(token.get("dealer_id")));
    rec.set("source", "PUBLIC_QR");
    rec.set("audience", str(token.get("audience")) || "CUSTOMER");
    rec.set("token_id", token.id);
    rec.set("customer_name", str(body.customerName || body.name || ""));
    rec.set("customer_phone", phone);
    rec.set("plate_no", str(body.plateNo || ""));
    rec.set("vin", str(body.vin || ""));
    rec.set("description", description);
    rec.set("category", ["PRODUCT", "SERVICE", "WARRANTY", "BILLING", "OTHER"].indexOf(str(body.category).toUpperCase()) >= 0 ? str(body.category).toUpperCase() : "OTHER");
    rec.set("urgency", ["LOW", "NORMAL", "HIGH"].indexOf(str(body.urgency).toUpperCase()) >= 0 ? str(body.urgency).toUpperCase() : "NORMAL");
    rec.set("is_escalation", true);
    rec.set("status", "OPEN");
    rec.set("reported_at", new Date(now).toISOString());
    rec.set("client_request_id", crid);
    const photos = body.photos;
    if (Array.isArray(photos)) rec.set("photos", photos.slice(0, 3));
    dao.saveRecord(rec);
    rec = dao.findRecordById("complaints", rec.id);

    token.set("submissions", num(token.get("submissions")) + 1);
    dao.saveRecord(token);

    const managers = [];
    for (const role of ["Supervisor", "Moderator", "Administrator", "Platform"]) {
      const rows = dao.findRecordsByFilter(
        "users", "company_id = {:c} && role = {:r} && status = 'Active'", "", 200, 0,
        { c: str(token.get("company_id")), r: role }
      ) || [];
      for (const u of rows) managers.push(u);
    }
    const seen = {};
    for (const u of managers) {
      if (seen[u.id]) continue;
      seen[u.id] = true;
      try {
        const n = new Record(dao.findCollectionByNameOrId("notifications"));
        n.set("company_id", str(token.get("company_id")));
        n.set("user_id", u.id);
        n.set("type", "PUBLIC_COMPLAINT");
        n.set("title", "Escalated complaint " + str(rec.get("complaint_no")));
        n.set("body", description.slice(0, 240));
        n.set("priority", str(rec.get("urgency")) === "HIGH" ? "HIGH" : "NORMAL");
        n.set("status", "UNREAD");
        n.set("ist_date", new Date(now + 19800000).toISOString().slice(0, 10));
        n.set("created", new Date(now).toISOString());
        dao.saveRecord(n);
      } catch (err) {}
    }

    return out(200, {
      success: true, id: rec.id, complaintNo: str(rec.get("complaint_no")),
      message: "Complaint registered. All managers have been notified."
    });
  } catch (err) {
    if (err instanceof BadRequestError) return out(400, { success: false, code: "VALIDATION", message: str(err.message || err) });
    return out(500, { success: false, message: "public complaint failed: " + str(err.message || err) });
  }
});

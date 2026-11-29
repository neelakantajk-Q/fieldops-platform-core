/**
 * CAPA workflow routes (PocketBase 0.22 JSVM).
 *
 *   POST /api/fieldops/capa/list        { status?, severity?, jobCardId?, search?, page? }
 *   POST /api/fieldops/capa/get         { id }
 *   POST /api/fieldops/capa/create      { jobCardId, severity, rootCauseCategory, rootCause,
 *                                         containmentAction, correctiveAction, preventiveAction, dueDate, notes }
 *   POST /api/fieldops/capa/update      { id, ...fields }
 *   POST /api/fieldops/capa/transition  { id, to, note }
 *   POST /api/fieldops/capa/export      { status? }
 *
 * 5-stage flow: OPEN -> INVESTIGATING -> ACTION_PLANNED -> VERIFIED -> CLOSED
 * (RESOLVED kept for legacy rows). Verification (VERIFIED/CLOSED) is Supervisor+.
 *
 * NOTE (0.22 JSVM): top-level helpers are not visible inside route callbacks,
 * so the session guard and shaping helpers are inlined in every route.
 */
routerAdd("POST", "/api/fieldops/capa/:action", (c) => {
    const action = String(c.pathParam("action") || "");
    const info = $apis.requestInfo(c);
    const body = info.data || {};

    let user = null;
    try {
        const rows = $app.dao().findRecordsByFilter(
            "users", "active_session_token = {:t}", "", 1, 0,
            { t: String(body.sessionToken || "").trim() }
        );
        if (rows && rows.length) {
            const expiry = Number(rows[0].get("session_expiry") || 0);
            if (!(expiry > 0 && Date.now() > expiry)) user = rows[0];
        }
    } catch (err) { user = null; }
    if (!user) {
        return c.json(401, { success: false, code: "SESSION_INVALID", message: "Sign in again." });
    }

    const ranks = { Technician: 1, Supervisor: 2, Moderator: 3, Administrator: 4, Platform: 99 };
    const companyId = String(user.get("company_id") || "");
    const userRole = String(user.get("role") || "");
    const userHub = String(user.get("hub_id") || "");
    const rank = ranks[userRole] || 0;
    const dao = $app.dao();

    const parseJson = (v, fallback) => {
      if (v && typeof v === "object") return v;
      try { return JSON.parse(String(v || "")); } catch (err) { return fallback; }
    };
    const isoDate = (v) => {
      const s = String(v || "").trim();
      if (!s) return "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const d = new Date(s);
      return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
    };
    const customDefs = () => {
      const rows = dao.findRecordsByFilter(
        "master_field_defs", "company_id = {:c} && entity = {:e} && active = true", "sort_order", 500, 0,
        { c: companyId, e: "CAPA" }
      ) || [];
      return rows.sort((a, b) => Number(a.get("sort_order") || 0) - Number(b.get("sort_order") || 0));
    };
    const customPayload = (bodyObj) => {
      const raw = bodyObj.customFields !== undefined ? bodyObj.customFields : bodyObj.custom_fields;
      const cf = parseJson(raw || "{}", {}) || {};
      const errors = [];
      for (const def of customDefs()) {
        const key = String(def.get("field_key") || "");
        const value = cf[key];
        if (def.get("required") && (value === undefined || value === null || String(value).trim() === "")) {
          errors.push("CF_REQUIRED:" + key);
          continue;
        }
        if (value === undefined || value === null || String(value).trim() === "") continue;
        const type = String(def.get("data_type") || "TEXT");
        if (type === "NUMBER" && !Number.isFinite(Number(value))) errors.push("CF_NUMBER:" + key);
        if (type === "DATE" && !isoDate(value)) errors.push("CF_DATE:" + key);
        if (type === "BOOLEAN" && ["true", "false", "1", "0"].indexOf(String(value).toLowerCase()) < 0) errors.push("CF_BOOLEAN:" + key);
        if (type === "SELECT" || type === "MULTISELECT") {
          const options = (parseJson(def.get("options"), []) || []).map(String);
          const values = type === "MULTISELECT" ? String(value).split("|") : [String(value)];
          for (const v of values) if (options.indexOf(v) < 0) errors.push("CF_OPTION:" + key);
        }
      }
      return { value: JSON.stringify(cf), errors: errors };
    };

    const scopeFilter = (extra) => {
        let f = "company_id = {:c}";
        const params = { c: companyId };
        if (userRole === "Supervisor" && userHub) { f += " && hub_id = {:h}"; params.h = userHub; }
        if (extra) f += " && " + extra;
        return { filter: f, params: params };
    };

    const shape = (r) => {
        const out = {
            id: r.id,
            capaNo: r.get("capa_no") || "",
            jobCardId: String(r.get("job_card_id") || ""),
            vehicleId: String(r.get("vehicle_id") || ""),
            technicianId: String(r.get("technician_id") || ""),
            holdId: String(r.get("hold_id") || ""),
            jobCode: "",
            plate: "",
            technician: "",
            severity: r.get("severity") || "",
            status: r.get("status") || "",
            rootCauseCategory: r.get("root_cause_category") || "",
            rootCause: r.get("root_cause") || "",
            correctiveAction: r.get("corrective_action") || "",
            preventiveAction: r.get("preventive_action") || "",
            containmentAction: r.get("containment_action") || "",
            dueDate: r.get("due_date") || "",
            verifiedAt: r.get("verified_at") || "",
            effectivenessNotes: r.get("effectiveness_notes") || "",
            openedAt: r.get("opened_at") || "",
            closedAt: r.get("closed_at") || "",
            notes: r.get("notes") || "",
            customFields: parseJson(r.get("custom_fields"), {}),
            created: r.get("created") || ""
        };
        try {
            if (out.jobCardId) {
                const jc = dao.findRecordById("job_cards", out.jobCardId);
                out.jobCode = jc.get("job_code") || "";
                if (!out.vehicleId) out.vehicleId = String(jc.get("vehicle_id") || "");
                if (!out.technicianId) out.technicianId = String(jc.get("technician_id") || "");
            }
        } catch (err) { /* relation gone */ }
        try {
            if (out.vehicleId) {
                const v = dao.findRecordById("vehicles", out.vehicleId);
                out.plate = v.get("plate_no") || "";
            }
        } catch (err) { /* relation gone */ }
        try {
            if (out.technicianId) {
                const u = dao.findRecordById("users", out.technicianId);
                out.technician = u.get("username") || u.get("user_code") || "";
            }
        } catch (err) { /* relation gone */ }
        return out;
    };

    if (action === "list") {
        if (rank < 1) return c.json(403, { success: false, code: "FORBIDDEN", message: "Sign in required." });
        const extra = [];
        if (body.status) { extra.push("status = {:s}"); }
        if (body.severity) { extra.push("severity = {:v}"); }
        if (body.jobCardId) { extra.push("job_card_id = {:j}"); }
        const sc = scopeFilter(extra.join(" && "));
        if (body.status) sc.params.s = String(body.status);
        if (body.severity) sc.params.v = String(body.severity);
        if (body.jobCardId) sc.params.j = String(body.jobCardId);
        const rows = dao.findRecordsByFilter("capa_records", sc.filter, "-created", 500, 0, sc.params) || [];
        let items = rows.map(shape);
        const search = String(body.search || "").trim().toLowerCase();
        if (search) {
            items = items.filter((r) =>
                (r.capaNo + " " + r.jobCode + " " + r.plate + " " + r.technician + " " + r.rootCause)
                    .toLowerCase().indexOf(search) >= 0
            );
        }
        return c.json(200, { success: true, items: items, total: items.length });
    }

    if (action === "get") {
        if (rank < 1) return c.json(403, { success: false, code: "FORBIDDEN", message: "Sign in required." });
        let rec;
        try { rec = dao.findRecordById("capa_records", String(body.id || "")); }
        catch (err) { return c.json(404, { success: false, code: "NOT_FOUND", message: "CAPA not found." }); }
        if (companyId && String(rec.get("company_id") || "") && String(rec.get("company_id") || "") !== companyId) {
            return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        }
        return c.json(200, { success: true, item: shape(rec) });
    }

    if (action === "create") {
        if (rank < 1) return c.json(403, { success: false, code: "FORBIDDEN", message: "Sign in required." });
        let job;
        try { job = dao.findRecordById("job_cards", String(body.jobCardId || "")); }
        catch (err) { return c.json(400, { success: false, code: "VALIDATION", message: "Valid jobCardId required." }); }
        if (companyId && String(job.get("company_id") || "") !== companyId) {
            return c.json(403, { success: false, code: "FORBIDDEN", message: "Job is outside your company." });
        }
        const severity = ["LOW", "MEDIUM", "HIGH", "CRITICAL"].indexOf(String(body.severity || "").toUpperCase()) >= 0
            ? String(body.severity).toUpperCase() : "MEDIUM";
        const category = ["MAN_POWER", "MACHINE", "MATERIAL", "METHOD", "MEASUREMENT", "ENVIRONMENT", "PROCESS", "OTHER"]
            .indexOf(String(body.rootCauseCategory || "").toUpperCase()) >= 0
            ? String(body.rootCauseCategory).toUpperCase() : "OTHER";

        // CAPA number is the complaint number (C{YY}{INITIALS}{NNNN}).
        const capaNo = String(job.get("complaint_no") || "");
        if (!capaNo) return c.json(400, { success: false, code: "VALIDATION", message: "Job has no complaint number." });

        const rec = new Record(dao.findCollectionByNameOrId("capa_records"));
        rec.set("company_id", companyId || String(job.get("company_id") || ""));
        rec.set("hub_id", String(job.get("hub_id") || ""));
        rec.set("vehicle_id", String(job.get("vehicle_id") || ""));
        rec.set("technician_id", String(job.get("technician_id") || ""));
        rec.set("job_card_id", job.id);
        rec.set("capa_no", capaNo);
        rec.set("severity", severity);
        rec.set("root_cause_category", category);
        rec.set("root_cause", String(body.rootCause || ""));
        rec.set("containment_action", String(body.containmentAction || ""));
        rec.set("corrective_action", String(body.correctiveAction || ""));
        rec.set("preventive_action", String(body.preventiveAction || ""));
        rec.set("due_date", String(body.dueDate || ""));
        rec.set("notes", String(body.notes || ""));
        const custom = customPayload(body);
        if (custom.errors.length) {
            return c.json(400, { success: false, code: "CF_VALIDATION", message: "Invalid custom fields: " + custom.errors.join(", ") });
        }
        rec.set("custom_fields", custom.value);
        rec.set("opened_at", new Date().toISOString());
        rec.set("status", "OPEN");
        try { dao.saveRecord(rec); }
        catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err.message || err) }); }

        try {
            const a = new Record(dao.findCollectionByNameOrId("audit_logs"));
            a.set("company_id", companyId || "");
            a.set("timestamp", new Date().toISOString());
            a.set("user_id", user.id);
            a.set("activity_type", "CAPA_CREATE");
            a.set("details", JSON.stringify({ capaId: rec.id, capaNo: capaNo, jobCardId: job.id }));
            dao.saveRecord(a);
        } catch (err) { /* audit best effort */ }

        return c.json(200, { success: true, item: shape(rec) });
    }

    if (action === "update") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        let rec;
        try { rec = dao.findRecordById("capa_records", String(body.id || "")); }
        catch (err) { return c.json(404, { success: false, code: "NOT_FOUND", message: "CAPA not found." }); }
        if (companyId && String(rec.get("company_id") || "") && String(rec.get("company_id") || "") !== companyId) {
            return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        }
        if (String(rec.get("status") || "") === "CLOSED" && rank < 4) {
            return c.json(409, { success: false, code: "LOCKED", message: "Closed CAPA is immutable." });
        }
        const setIf = (k, f) => { if (body[k] !== undefined) rec.set(f, String(body[k])); };
        setIf("severity", "severity");
        setIf("rootCauseCategory", "root_cause_category");
        setIf("rootCause", "root_cause");
        setIf("containmentAction", "containment_action");
        setIf("correctiveAction", "corrective_action");
        setIf("preventiveAction", "preventive_action");
        setIf("dueDate", "due_date");
        setIf("effectivenessNotes", "effectiveness_notes");
        setIf("notes", "notes");
        if (body.customFields !== undefined || body.custom_fields !== undefined) {
            const customUpdate = customPayload(body);
            if (customUpdate.errors.length) {
                return c.json(400, { success: false, code: "CF_VALIDATION", message: "Invalid custom fields: " + customUpdate.errors.join(", ") });
            }
            rec.set("custom_fields", customUpdate.value);
        }
        try { dao.saveRecord(rec); }
        catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err.message || err) }); }
        return c.json(200, { success: true, item: shape(rec) });
    }

    if (action === "transition") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        let rec;
        try { rec = dao.findRecordById("capa_records", String(body.id || "")); }
        catch (err) { return c.json(404, { success: false, code: "NOT_FOUND", message: "CAPA not found." }); }
        if (companyId && String(rec.get("company_id") || "") && String(rec.get("company_id") || "") !== companyId) {
            return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        }
        const from = String(rec.get("status") || "OPEN");
        const to = String(body.to || "").toUpperCase();
        const allowed = {
            OPEN: ["INVESTIGATING", "CLOSED"],
            INVESTIGATING: ["ACTION_PLANNED", "CLOSED"],
            ACTION_PLANNED: ["VERIFIED", "CLOSED"],
            VERIFIED: ["CLOSED"],
            RESOLVED: ["CLOSED"],
            CLOSED: []
        };
        const nexts = allowed[from] || [];
        if (nexts.indexOf(to) < 0) {
            return c.json(409, { success: false, code: "INVALID_TRANSITION", message: "Cannot move " + from + " to " + to + "." });
        }
        rec.set("status", to);
        if (to === "VERIFIED") {
            rec.set("verified_at", new Date().toISOString());
            rec.set("verified_by", user.id);
        }
        if (to === "CLOSED") rec.set("closed_at", new Date().toISOString());
        const note = String(body.note || "").trim();
        if (note) {
            const prev = String(rec.get("notes") || "");
            rec.set("notes", (prev ? prev + "\n" : "") + "[" + new Date().toISOString() + " " + from + "->" + to + "] " + note);
        }
        try { dao.saveRecord(rec); }
        catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err.message || err) }); }

        try {
            const a = new Record(dao.findCollectionByNameOrId("audit_logs"));
            a.set("company_id", companyId || "");
            a.set("timestamp", new Date().toISOString());
            a.set("user_id", user.id);
            a.set("activity_type", "CAPA_TRANSITION");
            a.set("details", JSON.stringify({ capaId: rec.id, from: from, to: to }));
            dao.saveRecord(a);
        } catch (err) { /* audit best effort */ }

        return c.json(200, { success: true, item: shape(rec) });
    }

    if (action === "export") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        const extra = [];
        if (body.status) extra.push("status = {:s}");
        const sc = scopeFilter(extra.join(" && "));
        if (body.status) sc.params.s = String(body.status);
        const rows = dao.findRecordsByFilter("capa_records", sc.filter, "-created", 5000, 0, sc.params) || [];
        const esc = (v) => {
            const s = String(v == null ? "" : v);
            return (s.indexOf(",") >= 0 || s.indexOf('"') >= 0 || s.indexOf("\n") >= 0)
                ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        const lines = ["capa_no,job_code,vehicle,technician,severity,status,root_cause_category,root_cause,corrective_action,preventive_action,due_date,opened_at,verified_at,closed_at"];
        rows.map(shape).forEach((r) => {
            lines.push([
                esc(r.capaNo), esc(r.jobCode), esc(r.plate), esc(r.technician), esc(r.severity), esc(r.status),
                esc(r.rootCauseCategory), esc(r.rootCause), esc(r.correctiveAction), esc(r.preventiveAction),
                esc(r.dueDate), esc(r.openedAt), esc(r.verifiedAt), esc(r.closedAt)
            ].join(","));
        });
        return c.json(200, {
            success: true,
            filename: "capa-" + String(new Date().toISOString()).slice(0, 10) + ".csv",
            csv: lines.join("\n"),
            count: rows.length
        });
    }

﻿    if (action === "tfr-submit") {
        if (rank < 1) return c.json(403, { success: false, code: "FORBIDDEN", message: "Sign in required." });
        const jobId = String(body.jobCardId || "");
        if (!jobId) return c.json(400, { success: false, code: "VALIDATION", message: "jobCardId required." });
        const job = dao.findRecordById("job_cards", jobId);
        if (companyId && String(job.get("company_id") || "") !== companyId) return c.json(403, { success: false, code: "FORBIDDEN", message: "Job is outside your company." });
        const severity = ["LOW", "MEDIUM", "HIGH", "CRITICAL"].indexOf(String(body.severity || "").toUpperCase()) >= 0 ? String(body.severity).toUpperCase() : "MEDIUM";
        const category = ["MAN_POWER", "MACHINE", "MATERIAL", "METHOD", "MEASUREMENT", "ENVIRONMENT", "PROCESS", "OTHER"].indexOf(String(body.rootCauseCategory || "").toUpperCase()) >= 0 ? String(body.rootCauseCategory).toUpperCase() : "OTHER";
        // CAPA number is the complaint number (C{YY}{INITIALS}{NNNN}).
        const capaNo = String(job.get("complaint_no") || "");
        if (!capaNo) return c.json(400, { success: false, code: "VALIDATION", message: "Job has no complaint number." });

        const linked = dao.findRecordsByFilter("capa_records", "job_card_id = {:j}", "", 1, 0, { j: job.id }) || [];
        const linkedCapa = linked.length ? linked[0] : null;
        const existingTfr = dao.findRecordsByFilter(
            "capa_records", "job_card_id = {:j} && report_type = 'TFR_FIR'", "", 1, 0, { j: job.id }
        ) || [];
        if (existingTfr.length) {
            return c.json(409, { success: false, code: "ALREADY_SUBMITTED", message: "TFR already submitted for this job.", item: shape(existingTfr[0]) });
        }
        const rootCause = String(job.get("root_cause") || (linkedCapa && linkedCapa.get("root_cause")) || "");
        const resolution = String(job.get("resolution_notes") || (linkedCapa && linkedCapa.get("corrective_action")) || "");
        const requiredJobFields = [
            ["client_id", "Client"], ["vehicle_id", "Vehicle number"], ["technician_id", "Assigned user"],
            ["hub_id", "Hub"], ["checklist", "Checklist"], ["parts_used", "Parts used"],
            ["service_notes", "Service notes"], ["remarks", "Remarks"]
        ];
        const missing = [];
        for (const pair of requiredJobFields) {
            if (!String(job.get(pair[0]) || "").trim()) missing.push(pair[1]);
        }
        if (!rootCause.trim()) missing.push("Root cause");
        if (!resolution.trim()) missing.push("Resolution notes");
        if (missing.length) {
            return c.json(400, { success: false, code: "VALIDATION", message: "Complete manager fields before submitting TFR: " + missing.join(", ") });
        }

        const rec = new Record(dao.findCollectionByNameOrId("capa_records"));
        rec.set("company_id", companyId || String(job.get("company_id") || ""));
        rec.set("hub_id", String(job.get("hub_id") || ""));
        rec.set("vehicle_id", String(job.get("vehicle_id") || ""));
        rec.set("technician_id", String(job.get("technician_id") || ""));
        rec.set("job_card_id", job.id);
        rec.set("capa_no", capaNo);
        rec.set("report_type", "TFR_FIR");
        rec.set("source", "TECHNICIAN");
        rec.set("created_by", String(job.get("technician_id") || user.id));
        rec.set("severity", severity);
        rec.set("root_cause_category", category);
        rec.set("root_cause", String(body.problemDescription || rootCause || ""));
        rec.set("root_cause_summary", String(body.problemDescription || rootCause || ""));
        rec.set("containment_action", String(body.containmentAction || job.get("checklist") || ""));
        rec.set("corrective_action", String(body.correctiveAction || resolution || ""));
        rec.set("preventive_action", String(body.preventiveAction || job.get("parts_used") || ""));
        rec.set("due_date", String(body.dueDate || ""));
        rec.set("notes", String(body.notes || ""));
        rec.set("opened_at", new Date().toISOString());
        rec.set("status", "OPEN");
        dao.saveRecord(rec);
        const audit = new Record(dao.findCollectionByNameOrId("audit_logs"));
        audit.set("company_id", companyId || "");
        audit.set("timestamp", new Date().toISOString());
        audit.set("user_id", user.id);
        audit.set("activity_type", "CAPA_TFR_SUBMIT");
        audit.set("details", JSON.stringify({ capaId: rec.id, capaNo: capaNo, jobCardId: job.id }));
        dao.saveRecord(audit);
        const supervisors = dao.findRecordsByFilter("users", "company_id = {:c} && hub_id = {:h} && role = {:r}", "", 20, 0, { c: companyId, h: String(job.get("hub_id") || ""), r: "Supervisor" }) || [];
        for (let i = 0; i < supervisors.length; i++) {
            const manager = supervisors[i];
            if (String(manager.get("id") || "") === String(user.get("id") || "")) continue;
            const n = new Record(dao.findCollectionByNameOrId("notifications"));
            n.set("company_id", companyId);
            n.set("user_id", String(manager.get("id") || ""));
            n.set("type", "CAPA_TFR");
            n.set("title", "New CAPA TFR");
            n.set("body", capaNo + " submitted from job " + String(job.get("job_code") || job.id));
            n.set("priority", "HIGH");
            n.set("status", "UNREAD");
            n.set("ist_date", String(new Date(Date.now() + 19800000).toISOString()).slice(0, 10));
            n.set("created", new Date().toISOString());
            n.set("ref_collection", "capa_records");
            n.set("ref_id", rec.id);
            try { dao.saveRecord(n); } catch (err) { }
        }
        return c.json(200, { success: true, item: shape(rec) });
    }

    if (action === "forward-cqa") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        const capaRec = dao.findRecordById("capa_records", String(body.id || ""));
        if (companyId && String(capaRec.get("company_id") || "") !== companyId) return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        if (String(capaRec.get("status") || "") !== "OPEN") return c.json(409, { success: false, code: "INVALID_STATE", message: "Only OPEN CAPAs can be forwarded to CQA." });
        capaRec.set("status", "INVESTIGATING");
        capaRec.set("investigation_started_at", new Date().toISOString());
        capaRec.set("cqa_owner_id", String(body.cqaUserId || ""));
        capaRec.set("escalation_level", String(body.escalationLevel || ""));
        dao.saveRecord(capaRec);
        const escalation = new Record(dao.findCollectionByNameOrId("capa_escalations"));
        escalation.set("company_id", String(capaRec.get("company_id") || ""));
        escalation.set("hub_id", String(capaRec.get("hub_id") || ""));
        escalation.set("capa_id", capaRec.id);
        escalation.set("escalation_type", "CQA");
        escalation.set("reason", String(body.reason || "CAPA forwarded to CQA"));
        escalation.set("status", "OPEN");
        escalation.set("triggered_at", new Date().toISOString());
        try { dao.saveRecord(escalation); } catch (err) { }
        const audit = new Record(dao.findCollectionByNameOrId("audit_logs"));
        audit.set("company_id", companyId || "");
        audit.set("timestamp", new Date().toISOString());
        audit.set("user_id", user.id);
        audit.set("activity_type", "CAPA_FORWARD_CQA");
        audit.set("details", JSON.stringify({ capaId: capaRec.id, to: "CQA", cqaUserId: String(body.cqaUserId || "") }));
        dao.saveRecord(audit);
        return c.json(200, { success: true, item: shape(capaRec) });
    }

    if (action === "create-warranty") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        const capaRec = dao.findRecordById("capa_records", String(body.capaId || ""));
        if (companyId && String(capaRec.get("company_id") || "") !== companyId) return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        const claim = new Record(dao.findCollectionByNameOrId("warranty_claims"));
        claim.set("company_id", String(capaRec.get("company_id") || ""));
        claim.set("hub_id", String(capaRec.get("hub_id") || ""));
        claim.set("capa_id", capaRec.id);
        claim.set("job_card_id", String(body.jobCardId || capaRec.get("job_card_id") || ""));
        claim.set("claim_no", String(body.claimNo || "W-" + String(new Date().getFullYear()) + "-" + String(Date.now()).slice(-6)));
        claim.set("part_code", String(body.partCode || ""));
        claim.set("part_name", String(body.partName || ""));
        claim.set("supplier", String(body.supplier || ""));
        claim.set("failure_at", String(body.failureAt || ""));
        claim.set("warranty_start_at", String(body.warrantyStartAt || ""));
        claim.set("warranty_end_at", String(body.warrantyEndAt || ""));
        claim.set("amount", Number(body.amount || 0));
        claim.set("status", String(body.submit === false ? "DRAFT" : "SUBMITTED"));
        claim.set("source", "MANAGER");
        claim.set("created_by", user.id);
        try { dao.saveRecord(claim); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        return c.json(200, { success: true, item: { id: claim.id, capaId: capaRec.id, status: String(claim.get("status") || "") } });
    }

    if (action === "save-8d") {
        if (rank < 2 && !Boolean(user.get("cqa"))) return c.json(403, { success: false, code: "FORBIDDEN", message: "CQA or Supervisor required." });
        const capaRec = dao.findRecordById("capa_records", String(body.id || ""));
        if (companyId && String(capaRec.get("company_id") || "") !== companyId) return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        const eightD = new Record(dao.findCollectionByNameOrId("capa_8d"));
        eightD.set("company_id", String(capaRec.get("company_id") || ""));
        eightD.set("hub_id", String(capaRec.get("hub_id") || ""));
        eightD.set("capa_id", capaRec.id);
        eightD.set("job_card_id", String(capaRec.get("job_card_id") || ""));
        eightD.set("vehicle_id", String(capaRec.get("vehicle_id") || ""));
        eightD.set("eight_d", JSON.stringify(body.eightD || {}));
        eightD.set("five_why", JSON.stringify(body.fiveWhy || {}));
        eightD.set("how", String(body.how || ""));
        eightD.set("how_much", String(body.howMuch || ""));
        eightD.set("analysis_format", String(body.analysisFormat || "8D_5WHY_2H"));
        eightD.set("status", String(body.status || "DRAFT"));
        try { dao.saveRecord(eightD); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        capaRec.set("status", String(body.status || "ACTION_PLANNED"));
        if (String(body.status || "") === "SUBMITTED") capaRec.set("investigation_started_at", new Date().toISOString());
        try { dao.saveRecord(capaRec); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        return c.json(200, { success: true, item: { eightDId: eightD.id, capaId: capaRec.id, status: String(eightD.get("status") || "") } });
    }

    if (action === "warranty-decision") {
        if (rank < 2 && !Boolean(user.get("cqa"))) return c.json(403, { success: false, code: "FORBIDDEN", message: "CQA or Supervisor required." });
        const capaRec = dao.findRecordById("capa_records", String(body.capaId || ""));
        const claims = dao.findRecordsByFilter("warranty_claims", "capa_id = {:c}", "", 1, 0, { c: capaRec.id }) || [];
        const target = claims && claims.length ? claims[0] : null;
        if (!target) return c.json(404, { success: false, code: "NOT_FOUND", message: "Warranty claim not found." });
        const decision = String(body.decision || "").toUpperCase();
        if (["APPROVED", "REJECTED"].indexOf(decision) < 0) return c.json(400, { success: false, code: "VALIDATION", message: "decision must be APPROVED or REJECTED." });
        target.set("status", decision);
        target.set("decision", decision);
        target.set("decision_by", user.id);
        target.set("decision_at", new Date().toISOString());
        target.set("decision_notes", String(body.decisionNotes || ""));
        target.set("proof_url", String(body.proofUrl || ""));
        target.set("management_approved", Boolean(body.managementApproved));
        target.set("management_approved_by", String(body.managementApprovedBy || ""));
        target.set("management_approved_at", String(body.managementApprovedAt || ""));
        dao.saveRecord(target);
        capaRec.set("status", "PENDING_ACK");
        capaRec.set("warranty_flag", true);
        try { dao.saveRecord(capaRec); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        return c.json(200, { success: true, item: { warrantyId: target.id, capaId: capaRec.id, status: decision } });
    }

    if (action === "acknowledge") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        const capaRec = dao.findRecordById("capa_records", String(body.id || ""));
        if (companyId && String(capaRec.get("company_id") || "") !== companyId) return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        if (String(capaRec.get("status") || "") !== "PENDING_ACK") return c.json(409, { success: false, code: "INVALID_STATE", message: "CAPA is not awaiting manager acknowledgement." });
        capaRec.set("status", "VERIFIED");
        capaRec.set("manager_acknowledged_at", new Date().toISOString());
        capaRec.set("manager_acknowledged_by", user.id);
        capaRec.set("manager_ack_notes", String(body.note || ""));
        capaRec.set("verified_at", new Date().toISOString());
        capaRec.set("verified_by", user.id);
        try { dao.saveRecord(capaRec); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        const audit = new Record(dao.findCollectionByNameOrId("audit_logs"));
        audit.set("company_id", companyId || "");
        audit.set("timestamp", new Date().toISOString());
        audit.set("user_id", user.id);
        audit.set("activity_type", "CAPA_MANAGER_ACK");
        audit.set("details", JSON.stringify({ capaId: capaRec.id, status: "VERIFIED" }));
        dao.saveRecord(audit);
        return c.json(200, { success: true, item: shape(capaRec) });
    }

    if (action === "escalate") {
        if (rank < 2 && !Boolean(user.get("cqa"))) return c.json(403, { success: false, code: "FORBIDDEN", message: "CQA or Supervisor required." });
        const capaRec = dao.findRecordById("capa_records", String(body.id || ""));
        const escalation = new Record(dao.findCollectionByNameOrId("capa_escalations"));
        escalation.set("company_id", String(capaRec.get("company_id") || ""));
        escalation.set("hub_id", String(capaRec.get("hub_id") || ""));
        escalation.set("capa_id", capaRec.id);
        escalation.set("escalation_type", String(body.escalationType || ""));
        escalation.set("target_user_id", String(body.targetUserId || ""));
        escalation.set("reason", String(body.reason || "CAPA escalated"));
        escalation.set("status", "OPEN");
        escalation.set("triggered_at", new Date().toISOString());
        try { dao.saveRecord(escalation); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        return c.json(200, { success: true, item: { escalationId: escalation.id, capaId: capaRec.id } });
    }

    if (action === "reopen") {
        if (rank < 2 && !Boolean(user.get("cqa"))) return c.json(403, { success: false, code: "FORBIDDEN", message: "CQA or Supervisor required." });
        const capaRec = dao.findRecordById("capa_records", String(body.id || ""));
        if (companyId && String(capaRec.get("company_id") || "") !== companyId) return c.json(403, { success: false, code: "FORBIDDEN", message: "Outside your company." });
        capaRec.set("status", "INVESTIGATING");
        capaRec.set("reopened_at", new Date().toISOString());
        capaRec.set("reopened_by", user.id);
        capaRec.set("reopened_reason", String(body.reason || ""));
        capaRec.set("reopened_proof", String(body.proof || ""));
        try { dao.saveRecord(capaRec); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        return c.json(200, { success: true, item: shape(capaRec) });
    }

    if (action === "external-link") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        const capaRec = dao.findRecordById("capa_records", String(body.id || ""));
        const token = "TOK-" + $security.randomString(40);
        const code = $security.randomStringWithAlphabet(6, "0123456789");
        const link = new Record(dao.findCollectionByNameOrId("capa_external_links"));
        link.set("company_id", String(capaRec.get("company_id") || ""));
        link.set("hub_id", String(capaRec.get("hub_id") || ""));
        link.set("capa_id", capaRec.id);
        link.set("section", String(body.section || "8D"));
        link.set("token", token);
        link.set("code", code);
        link.set("issuer_user_id", user.id);
        link.set("recipient_name", String(body.recipientName || ""));
        link.set("recipient_email", String(body.recipientEmail || ""));
        link.set("organization", String(body.organization || ""));
        link.set("permissions", String(body.permissions || "SUBMIT"));
        link.set("expires_at", new Date(Date.now() + Number(body.expiresInDays || 7) * 86400000).toISOString());
        link.set("max_submissions", Number(body.maxSubmissions || 1));
        link.set("submissions", 0);
        link.set("status", "ACTIVE");
        try { dao.saveRecord(link); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        const url = "https://fieldops-pb.onrender.com/#/external/capa?token=" + token + "&code=" + code;
        return c.json(200, { success: true, item: { id: link.id, url: url, token: token, code: code, status: "ACTIVE", expiresAt: String(link.get("expires_at") || "") } });
    }

    if (action === "external-revoke") {
        if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
        const link = dao.findRecordById("capa_external_links", String(body.linkId || ""));
        link.set("status", "REVOKED");
        link.set("revoked_at", new Date().toISOString());
        try { dao.saveRecord(link); } catch (err) { return c.json(400, { success: false, code: "SAVE_FAILED", message: String(err && err.message ? err.message : err) }); }
        return c.json(200, { success: true, item: { id: link.id, status: "REVOKED" } });
    }

    return c.json(404, { success: false, code: "NOT_FOUND", message: "Unknown CAPA action." });
});

migrate((db) => {
  const dao = new Dao(db);
  const now = new Date();
  const iso = (d) => d.toISOString();
  const day = 86400000;
  const fiscalYear = "FY26-27";
  const findOne = (collection, field, value) => {
    try {
      const rows = dao.findRecordsByFilter(collection, field + " = {:v}", "", 1, 0, { v: value });
      return rows.length ? rows[0] : null;
    } catch (err) { return null; }
  };
  let jobs = [];
  try { jobs = dao.findRecordsByFilter("job_cards", "id != ''", "-created", 1, 0); } catch (err) { jobs = []; }
  if (!jobs.length) return;
  const job = jobs[0];
  const companyId = String(job.get("company_id") || "");
  const hubId = String(job.get("hub_id") || "");
  const vehicleId = String(job.get("vehicle_id") || "");
  const technicianId = String(job.get("technician_id") || "");
  const admin = findOne("users", "username", "admin");
  const adminId = admin ? admin.id : "";
  const actorId = technicianId || adminId;

  let capa = findOne("capa_records", "capa_no", "CAPA-26-DEMO-EXT");
  if (!capa) {
    capa = new Record(dao.findCollectionByNameOrId("capa_records"));
    capa.set("job_card_id", job.id);
    capa.set("company_id", companyId);
    capa.set("hub_id", hubId);
    capa.set("vehicle_id", vehicleId);
    capa.set("technician_id", technicianId);
    capa.set("capa_no", "CAPA-26-DEMO-EXT");
    capa.set("report_type", "TFR");
    capa.set("source", "WEB");
    capa.set("created_by", adminId);
    capa.set("manager_id", adminId);
    capa.set("cqa_owner_id", adminId);
    capa.set("warranty_flag", true);
    capa.set("repeat_flag", true);
    capa.set("repeat_count", 4);
    capa.set("repeat_window_months", JSON.stringify([3, 6]));
    capa.set("escalation_level", "SUPPLIER_QUALITY");
    capa.set("status", "INVESTIGATING");
    capa.set("severity", "HIGH");
    capa.set("root_cause_category", "MATERIAL");
    capa.set("root_cause", "Premature bearing wear traced to a supplier batch variation.");
    capa.set("containment_action", "Suspect batch quarantined; customer vehicle held at hub.");
    capa.set("corrective_action", "Replace bearing with verified batch; supplier 8D requested.");
    capa.set("preventive_action", "Add incoming inspection and monthly supplier scorecard review.");
    capa.set("root_cause_summary", "Bearing race surface showed uneven hardening across the suspect batch.");
    capa.set("root_cause_ica", "Quarantine suspect batch and inspect all stock for the same lot code.");
    capa.set("corrective_action_ica", "Fit verified bearing batch and road-test the vehicle.");
    capa.set("preventive_action_ica", "Add hardness check to incoming inspection and supplier audit.");
    capa.set("investigation_notes", "Demo sample for warranty repeat failure, external supplier 8D and verification code.");
    capa.set("opened_at", iso(new Date(now.getTime() - 2 * day)));
    capa.set("investigation_started_at", iso(new Date(now.getTime() - day)));
    capa.set("due_date", iso(new Date(now.getTime() + 5 * day)));
    capa.set("notes", "Sample CAPA with warranty, repeat failure, external 8D link and custody trail.");
    try { dao.saveRecord(capa); } catch (err) { return; }
  }

  let link = findOne("capa_external_links", "token", "TOK-DEMO-CAPA-EXT-001");
  if (!link) {
    link = new Record(dao.findCollectionByNameOrId("capa_external_links"));
    link.set("company_id", companyId);
    link.set("hub_id", hubId);
    link.set("capa_id", capa.id);
    link.set("section", "8D");
    link.set("token", "TOK-DEMO-CAPA-EXT-001");
    link.set("code", "482913");
    link.set("issuer_user_id", adminId);
    link.set("recipient_name", "Demo Supplier Quality");
    link.set("recipient_email", "supplier.quality@example.com");
    link.set("organization", "Demo Bearings Pvt Ltd");
    link.set("permissions", "SUBMIT");
    link.set("expires_at", iso(new Date(now.getTime() + 30 * day)));
    link.set("max_submissions", 3);
    link.set("submissions", 0);
    link.set("status", "ACTIVE");
    try { dao.saveRecord(link); } catch (err) {}
  }

  let eight = findOne("capa_8d", "client_request_id", "SEED-CAPA-8D-DEMO-001");
  if (!eight) {
    eight = new Record(dao.findCollectionByNameOrId("capa_8d"));
    eight.set("company_id", companyId);
    eight.set("hub_id", hubId);
    eight.set("capa_id", capa.id);
    eight.set("job_card_id", job.id);
    eight.set("vehicle_id", vehicleId);
    eight.set("opened_at", iso(new Date(now.getTime() - day)));
    eight.set("reported_at", iso(new Date(now.getTime() - 2 * day)));
    eight.set("eight_d", JSON.stringify({
      d1: "Team formed with CQA, hub manager and supplier quality.",
      d2: "Warranty repeat failure confirmed on bearing batch DEMO-0426.",
      d3: "Containment: suspect stock quarantined and vehicle held.",
      d4: "Root cause: inconsistent bearing race hardness in supplier batch.",
      d5: "Corrective action: replace with verified batch and inspect stock.",
      d6: "Preventive action: incoming hardness check and supplier audit.",
      d7: "Prevention: update supplier scorecard and inspection plan.",
      d8: "Recognition: supplier quality and hub team acknowledged."
    }));
    eight.set("five_why", JSON.stringify({
      why1: "Bearing failed early.",
      why2: "Race surface wore unevenly.",
      why3: "Hardness varied across the batch.",
      why4: "Supplier heat-treatment process drifted.",
      why5: "No incoming hardness check for this lot."
    }));
    eight.set("how", "Supplier 8D submitted with batch traceability and inspection evidence.");
    eight.set("how_much", "Estimated warranty exposure INR 18,500.");
    eight.set("analysis_format", "8D_5WHY_2H");
    eight.set("status", "SUBMITTED");
    eight.set("notes", "Demo 8D/5 Why sample linked to CAPA-26-DEMO-EXT.");
    eight.set("client_request_id", "SEED-CAPA-8D-DEMO-001");
    eight.set("fiscal_year", fiscalYear);
    try { dao.saveRecord(eight); } catch (err) {}
  }

  let warranty = findOne("warranty_claims", "claim_no", "WC-26-DEMO-001");
  if (!warranty) {
    warranty = new Record(dao.findCollectionByNameOrId("warranty_claims"));
    warranty.set("company_id", companyId);
    warranty.set("hub_id", hubId);
    warranty.set("capa_id", capa.id);
    warranty.set("job_card_id", job.id);
    warranty.set("claim_no", "WC-26-DEMO-001");
    warranty.set("part_code", "BRG-0426");
    warranty.set("part_name", "Wheel bearing assembly");
    warranty.set("supplier", "Demo Bearings Pvt Ltd");
    warranty.set("failure_at", iso(new Date(now.getTime() - 2 * day)));
    warranty.set("warranty_start_at", iso(new Date(now.getTime() - 180 * day)));
    warranty.set("warranty_end_at", iso(new Date(now.getTime() + 180 * day)));
    warranty.set("amount", 18500);
    warranty.set("status", "CQA_REVIEW");
    warranty.set("decision", "");
    warranty.set("decision_by", "");
    warranty.set("proof_url", "");
    warranty.set("management_approved", false);
    warranty.set("notes", "Demo warranty claim for repeat bearing failure.");
    warranty.set("source", "WEB");
    warranty.set("created_by", adminId);
    warranty.set("due_at", iso(new Date(now.getTime() + 3 * day)));
    warranty.set("client_request_id", "SEED-WC-DEMO-001");
    warranty.set("fiscal_year", fiscalYear);
    try { dao.saveRecord(warranty); } catch (err) {}
  }

  const custody = [
    { id: "SEED-CUST-DEMO-001", type: "ISSUE", from: adminId, to: actorId, status: "CLOSED", offset: -4, odo: 45100, fuel: 62, note: "Vehicle issued to technician with spare bearing kit." },
    { id: "SEED-CUST-DEMO-002", type: "HANDOVER", from: actorId, to: adminId, status: "ACKNOWLEDGED", offset: -3, odo: 45118, fuel: 58, note: "Vehicle handed to hub for bearing replacement." },
    { id: "SEED-CUST-DEMO-003", type: "RETURN", from: adminId, to: actorId, status: "CLOSED", offset: -2, odo: 45142, fuel: 55, note: "Vehicle returned after repair and road test." },
    { id: "SEED-CUST-DEMO-004", type: "GATE_PASS", from: adminId, to: actorId, status: "OPEN", offset: -1, odo: 45150, fuel: 53, note: "Gate pass raised for supplier bearing inspection." },
    { id: "SEED-CUST-DEMO-005", type: "RELEASE", from: actorId, to: adminId, status: "CLOSED", offset: 0, odo: 45152, fuel: 52, note: "Vehicle released to customer after QA sign-off." }
  ];
  for (let i = 0; i < custody.length; i++) {
    const c = custody[i];
    if (findOne("asset_custody_events", "client_request_id", c.id)) continue;
    const ev = new Record(dao.findCollectionByNameOrId("asset_custody_events"));
    ev.set("company_id", companyId);
    ev.set("hub_id", hubId);
    ev.set("vehicle_id", vehicleId);
    ev.set("job_card_id", job.id);
    ev.set("repair_order_id", "");
    ev.set("custody_type", c.type);
    ev.set("from_user_id", c.from);
    ev.set("to_user_id", c.to);
    ev.set("from_hub_id", hubId);
    ev.set("to_hub_id", hubId);
    ev.set("odometer", c.odo);
    ev.set("fuel_level", c.fuel);
    ev.set("condition_notes", c.note);
    ev.set("photo", "");
    ev.set("signature", "");
    ev.set("occurred_at", iso(new Date(now.getTime() + c.offset * day)));
    ev.set("status", c.status);
    ev.set("client_request_id", c.id);
    ev.set("notes", "Demo custody chain sample.");
    ev.set("fiscal_year", fiscalYear);
    try { dao.saveRecord(ev); } catch (err) {}
  }
}, (db) => {
  const dao = new Dao(db);
  const remove = (collection, field, value) => {
    try {
      const rows = dao.findRecordsByFilter(collection, field + " = {:v}", "", 100, 0, { v: value });
      for (let i = 0; i < rows.length; i++) {
        try { dao.deleteRecord(rows[i]); } catch (err) {}
      }
    } catch (err) {}
  };
  remove("capa_external_links", "token", "TOK-DEMO-CAPA-EXT-001");
  remove("warranty_claims", "claim_no", "WC-26-DEMO-001");
  remove("capa_8d", "client_request_id", "SEED-CAPA-8D-DEMO-001");
  remove("asset_custody_events", "client_request_id", "SEED-CUST-DEMO-001");
  remove("asset_custody_events", "client_request_id", "SEED-CUST-DEMO-002");
  remove("asset_custody_events", "client_request_id", "SEED-CUST-DEMO-003");
  remove("asset_custody_events", "client_request_id", "SEED-CUST-DEMO-004");
  remove("asset_custody_events", "client_request_id", "SEED-CUST-DEMO-005");
  remove("capa_records", "capa_no", "CAPA-26-DEMO-EXT");
});

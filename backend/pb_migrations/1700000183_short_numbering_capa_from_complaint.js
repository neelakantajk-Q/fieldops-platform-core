migrate((db) => {
  const dao = new Dao(db);
  const findOne = (collection, field, value) => {
    try {
      const rows = dao.findRecordsByFilter(collection, field + " = {:v}", "", 1, 0, { v: value });
      return rows.length ? rows[0] : null;
    } catch (err) { return null; }
  };
  const capa = findOne("capa_records", "capa_no", "CAPA-26-DEMO-EXT");
  if (!capa) return;
  let demoJob = findOne("job_cards", "job_code", "JC-DEMO-CAPA-001");
  if (!demoJob) demoJob = findOne("job_cards", "job_code", "J26TE0001");
  if (!demoJob) return;

  const technicianId = String(demoJob.get("technician_id") || capa.get("technician_id") || "");
  const tech = technicianId ? findOne("users", "id", technicianId) : null;
  let initials = "";
  if (tech) {
    const fn = String(tech.get("first_name") || "").trim();
    const ln = String(tech.get("last_name") || "").trim();
    if (fn && ln) initials = (fn.charAt(0) + ln.charAt(0)).toUpperCase().replace(/[^A-Z]/g, "");
    if (initials.length < 2) {
      const base = String(tech.get("short_code") || tech.get("user_code") || tech.get("username") || "").toUpperCase().replace(/[^A-Z]/g, "");
      initials = (base + "XX").slice(0, 2);
    }
  }
  if (initials.length < 2) initials = "TE";
  const yy = String(new Date(Date.now() + 19800000).getUTCFullYear()).slice(-2);
  const jobCode = "J" + yy + initials + "0001";
  const complaintNo = "C" + yy + initials + "0001";

  const clash = findOne("job_cards", "job_code", jobCode);
  if (clash && clash.id !== demoJob.id) return;
  const capaClash = findOne("capa_records", "capa_no", complaintNo);
  if (capaClash && capaClash.id !== capa.id) return;

  let complaint = findOne("complaints", "client_request_id", "SEED-CMP-DEMO-CAPA-001");
  if (!complaint) complaint = findOne("complaints", "complaint_no", complaintNo);
  if (!complaint) {
    complaint = new Record(dao.findCollectionByNameOrId("complaints"));
    complaint.set("complaint_no", complaintNo);
    complaint.set("company_id", String(demoJob.get("company_id") || capa.get("company_id") || ""));
    complaint.set("hub_id", String(demoJob.get("hub_id") || capa.get("hub_id") || ""));
    complaint.set("vehicle_id", String(demoJob.get("vehicle_id") || capa.get("vehicle_id") || ""));
    complaint.set("plate_no", String(demoJob.get("plate_source") || ""));
    complaint.set("description", "Demo complaint linked to the CAPA/custody sample job card.");
    complaint.set("status", "JOB_CREATED");
    complaint.set("reported_at", new Date().toISOString());
    complaint.set("reported_by", technicianId);
    complaint.set("ist_date", String(new Date(Date.now() + 19800000).toISOString()).slice(0, 10));
    complaint.set("code_version", 3);
    complaint.set("fiscal_year", String(demoJob.get("fiscal_year") || "FY26-27"));
    complaint.set("client_request_id", "SEED-CMP-DEMO-CAPA-001");
    try { dao.saveRecord(complaint); } catch (err) { return; }
  }

  demoJob.set("job_code", jobCode);
  demoJob.set("complaint_id", complaint.id);
  demoJob.set("complaint_no", complaintNo);
  demoJob.set("service_notes", "DEMO: linked to " + complaintNo + ", warranty claim WC-26-DEMO-001, external 8D link TOK-DEMO-CAPA-EXT-001 and custody chain SEED-CUST-DEMO-001..005.");
  demoJob.set("remarks", "Sample job card " + jobCode + " for CAPA + custody flow.");
  try { dao.saveRecord(demoJob); } catch (err) { return; }

  capa.set("capa_no", complaintNo);
  capa.set("job_card_id", demoJob.id);
  try { dao.saveRecord(capa); } catch (err) {}

  const eight = findOne("capa_8d", "client_request_id", "SEED-CAPA-8D-DEMO-001");
  if (eight) {
    eight.set("job_card_id", demoJob.id);
    eight.set("notes", "Demo 8D/5 Why sample linked to " + complaintNo + ".");
    try { dao.saveRecord(eight); } catch (err) {}
  }
  const warranty = findOne("warranty_claims", "claim_no", "WC-26-DEMO-001");
  if (warranty) {
    warranty.set("job_card_id", demoJob.id);
    warranty.set("notes", "Demo warranty claim for " + complaintNo + ".");
    try { dao.saveRecord(warranty); } catch (err) {}
  }
  for (let i = 1; i <= 5; i++) {
    const custody = findOne("asset_custody_events", "client_request_id", "SEED-CUST-DEMO-00" + i);
    if (!custody) continue;
    custody.set("job_card_id", demoJob.id);
    try { dao.saveRecord(custody); } catch (err) {}
  }
}, (db) => {
  const dao = new Dao(db);
  const findOne = (collection, field, value) => {
    try {
      const rows = dao.findRecordsByFilter(collection, field + " = {:v}", "", 1, 0, { v: value });
      return rows.length ? rows[0] : null;
    } catch (err) { return null; }
  };
  const complaint = findOne("complaints", "client_request_id", "SEED-CMP-DEMO-CAPA-001");
  if (!complaint) return;
  const complaintNo = String(complaint.get("complaint_no") || "");
  const jobCode = "J" + complaintNo.slice(1);
  const demoJob = findOne("job_cards", "job_code", jobCode);
  if (demoJob) {
    demoJob.set("job_code", "JC-DEMO-CAPA-001");
    demoJob.set("complaint_id", "");
    demoJob.set("complaint_no", "");
    demoJob.set("service_notes", "DEMO: linked to CAPA-26-DEMO-EXT, warranty claim WC-26-DEMO-001, external 8D link TOK-DEMO-CAPA-EXT-001 and custody chain SEED-CUST-DEMO-001..005.");
    demoJob.set("remarks", "Sample job card for CAPA + custody flow. Open CAPA-26-DEMO-EXT and the Custody page to see the same job code.");
    try { dao.saveRecord(demoJob); } catch (err) {}
  }
  const capa = findOne("capa_records", "capa_no", complaintNo);
  if (capa) {
    capa.set("capa_no", "CAPA-26-DEMO-EXT");
    try { dao.saveRecord(capa); } catch (err) {}
  }
  const eight = findOne("capa_8d", "client_request_id", "SEED-CAPA-8D-DEMO-001");
  if (eight) {
    eight.set("notes", "Demo 8D/5 Why sample linked to CAPA-26-DEMO-EXT.");
    try { dao.saveRecord(eight); } catch (err) {}
  }
  const warranty = findOne("warranty_claims", "claim_no", "WC-26-DEMO-001");
  if (warranty) {
    warranty.set("notes", "Demo warranty claim for repeat bearing failure.");
    try { dao.saveRecord(warranty); } catch (err) {}
  }
  try { dao.deleteRecord(complaint); } catch (err) {}
});

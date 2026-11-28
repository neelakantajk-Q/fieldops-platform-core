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
  const companyId = String(capa.get("company_id") || "");
  const hubId = String(capa.get("hub_id") || "");
  const vehicleId = String(capa.get("vehicle_id") || "");
  const technicianId = String(capa.get("technician_id") || "");
  let demoJob = findOne("job_cards", "job_code", "JC-DEMO-CAPA-001");
  if (!demoJob) {
    demoJob = new Record(dao.findCollectionByNameOrId("job_cards"));
    demoJob.set("company_id", companyId);
    demoJob.set("job_code", "JC-DEMO-CAPA-001");
    demoJob.set("vehicle_id", vehicleId);
    demoJob.set("technician_id", technicianId);
    demoJob.set("hub_id", hubId);
    demoJob.set("status", "OPEN");
    demoJob.set("job_type", "HUB_REPAIR");
    demoJob.set("plate_source", "DEMO");
    demoJob.set("start_odometer", 45100);
    demoJob.set("odometer_unit", "km");
    demoJob.set("service_notes", "DEMO: linked to CAPA-26-DEMO-EXT, warranty claim WC-26-DEMO-001, external 8D link TOK-DEMO-CAPA-EXT-001 and custody chain SEED-CUST-DEMO-001..005.");
    demoJob.set("remarks", "Sample job card for CAPA + custody flow. Open CAPA-26-DEMO-EXT and the Custody page to see the same job code.");
    demoJob.set("fiscal_year", "FY26-27");
    try { dao.saveRecord(demoJob); } catch (err) { return; }
  }
  if (String(capa.get("job_card_id") || "") !== demoJob.id) {
    capa.set("job_card_id", demoJob.id);
    try { dao.saveRecord(capa); } catch (err) {}
  }
  const eight = findOne("capa_8d", "client_request_id", "SEED-CAPA-8D-DEMO-001");
  if (eight) {
    eight.set("job_card_id", demoJob.id);
    try { dao.saveRecord(eight); } catch (err) {}
  }
  const warranty = findOne("warranty_claims", "claim_no", "WC-26-DEMO-001");
  if (warranty) {
    warranty.set("job_card_id", demoJob.id);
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
  const demoJob = findOne("job_cards", "job_code", "JC-DEMO-CAPA-001");
  if (!demoJob) return;
  let fallback = null;
  try {
    const jobs = dao.findRecordsByFilter("job_cards", "id != {:id}", "-created", 1, 0, { id: demoJob.id });
    fallback = jobs.length ? jobs[0] : null;
  } catch (err) { fallback = null; }
  const relink = (collection, field, value) => {
    const rec = findOne(collection, field, value);
    if (!rec) return;
    rec.set("job_card_id", fallback ? fallback.id : "");
    try { dao.saveRecord(rec); } catch (err) {}
  };
  relink("capa_records", "capa_no", "CAPA-26-DEMO-EXT");
  relink("capa_8d", "client_request_id", "SEED-CAPA-8D-DEMO-001");
  relink("warranty_claims", "claim_no", "WC-26-DEMO-001");
  for (let i = 1; i <= 5; i++) relink("asset_custody_events", "client_request_id", "SEED-CUST-DEMO-00" + i);
  try { dao.deleteRecord(demoJob); } catch (err) {}
});

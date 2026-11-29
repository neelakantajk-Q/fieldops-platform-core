/// <reference path="../pb_data/types.d.ts" />
/**
 * 1700000210_job_hold_decisions.js
 *
 * Adds an explicit approval state to job-card holds so the Pending Jobs queue
 * can distinguish awaiting approval, approved/on-hold and rejected/resumed.
 * Existing active holds are treated as PENDING; resumed holds as APPROVED.
 */
migrate((db) => {
  const dao = new Dao(db);

  const T = (name) => Object.assign({
    name, type: "text", required: false, unique: false,
    options: { min: null, max: null, pattern: "" }
  });
  const D = (name) => ({ name, type: "date", required: false, unique: false, options: { min: "", max: "" } });
  const S = (name, values) => ({ name, type: "select", required: false, unique: false, options: { maxSelect: 1, values } });
  const R = (name, collectionId) => ({ name, type: "relation", required: false, unique: false, options: { collectionId, cascadeDelete: false, minSelect: 0, maxSelect: 1 } });

  const ensureField = (colName, def) => {
    const col = dao.findCollectionByNameOrId(colName);
    let existing = null;
    try { existing = col.schema.getFieldByName(def.name); } catch (err) { existing = null; }
    if (!existing) {
      col.schema.addField(new SchemaField(Object.assign({}, def, { unique: false })));
      dao.saveCollection(col);
    }
    return col;
  };

  [
    S("decision", ["PENDING", "APPROVED", "REJECTED"]),
    D("decided_at"),
    R("decided_by", "users0000000000"),
    T("decision_note")
  ].forEach((f) => ensureField("job_card_holds", f));

  const rows = dao.findRecordsByFilter("job_card_holds", "id != ''", "", 5000, 0) || [];
  for (const row of rows) {
    const decision = String(row.get("decision") || "");
    if (decision) continue;
    const resumed = String(row.get("resumed_at") || "");
    row.set("decision", resumed ? "APPROVED" : "PENDING");
    if (resumed && !String(row.get("decided_at") || "")) row.set("decided_at", resumed);
    try { dao.saveRecord(row); } catch (err) { /* keep going */ }
  }
}, (db) => {
  const dao = new Dao(db);
  try {
    const col = dao.findCollectionByNameOrId("job_card_holds");
    ["decision", "decided_at", "decided_by", "decision_note"].forEach((name) => {
      try {
        const field = col.schema.getFieldByName(name);
        if (field) col.schema.removeField(field.id);
      } catch (err) { /* absent */ }
    });
    dao.saveCollection(col);
  } catch (err) { /* collection absent */ }
});

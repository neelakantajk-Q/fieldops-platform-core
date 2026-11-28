/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const dao = new Dao(db);
  const T = (name, required, extra) => Object.assign({ name, type: "text", required: !!required, unique: false, options: { min: null, max: null, pattern: "" } }, extra || {});
  const N = (name, required, extra) => Object.assign({ name, type: "number", required: !!required, unique: false, options: { min: null, max: null, noDecimal: false } }, extra || {});
  const B = (name) => ({ name, type: "bool", required: false, unique: false, options: {} });
  const J = (name) => ({ name, type: "json", required: false, unique: false, options: { maxSize: 2000000 } });
  const D = (name, required) => ({ name, type: "date", required: !!required, unique: false, options: { min: "", max: "" } });
  const S = (name, values, required) => ({ name, type: "select", required: !!required, unique: false, options: { maxSelect: 1, values } });
  const R = (name, collectionId, required) => ({ name, type: "relation", required: !!required, unique: false, options: { collectionId, cascadeDelete: false, minSelect: 0, maxSelect: 1 } });
  const F = (name, maxSelect) => ({ name, type: "file", required: false, unique: false, options: { maxSelect: maxSelect || 1, maxSize: 10485760, mimeTypes: ["image/jpeg", "image/png"] } });
  const ensureCollection = (id, name, schema, rules, indexes) => {
    let col;
    try { col = dao.findCollectionByNameOrId(name); } catch (err) { col = null; }
    if (!col) {
      col = new Collection({ id, name, type: "base", system: false });
      for (let i = 0; i < schema.length; i++) { col.schema.addField(new SchemaField(Object.assign({}, schema[i], { unique: false }))); }
      Object.assign(col, rules || { listRule: "", viewRule: "", createRule: "", updateRule: "", deleteRule: "" });
      col.indexes = indexes || [];
      try { dao.saveCollection(col); } catch (err) { }
    }
    return col;
  };
  const addField = (col, field) => { try { if (!col.schema.getFieldByName(field.name)) col.schema.addField(new SchemaField(field)); } catch (err) { } };
  const users = dao.findCollectionByNameOrId("users");
  addField(users, B("cqa"));
  addField(users, T("cqa_level"));
  addField(users, J("cqa_permissions"));
  dao.saveCollection(users);
  const capa = dao.findCollectionByNameOrId("capa_records");
  addField(capa, R("report_type", "text", { required: false }));
  addField(capa, R("source", "text", { required: false }));
  addField(capa, R("created_by", "text", { required: false }));
  addField(capa, R("manager_id", "text", { required: false }));
  addField(capa, R("cqa_owner_id", "text", { required: false }));
  addField(capa, R("warranty_flag", "bool", { required: false }));
  addField(capa, R("repeat_flag", "bool", { required: false }));
  addField(capa, R("repeat_count", "number", { required: false }));
  addField(capa, R("repeat_window_months", "json", { required: false }));
  addField(capa, R("escalation_level", "text", { required: false }));
  addField(capa, R("manager_acknowledged_at", "date", { required: false }));
  addField(capa, R("manager_acknowledged_by", "text", { required: false }));
  addField(capa, R("manager_ack_notes", "text", { required: false }));
  addField(capa, R("investigation_started_at", "date", { required: false }));
  addField(capa, R("action_plan_approved_at", "date", { required: false }));
  addField(capa, R("root_cause_summary", "text", { required: false }));
  addField(capa, R("root_cause_ica", "text", { required: false }));
  addField(capa, R("corrective_action_ica", "text", { required: false }));
  addField(capa, R("preventive_action_ica", "text", { required: false }));
  addField(capa, R("investigation_notes", "text", { required: false }));
  addField(capa, R("reopened_at", "date", { required: false }));
  addField(capa, R("reopened_by", "text", { required: false }));
  addField(capa, R("reopened_reason", "text", { required: false }));
  addField(capa, R("closed_by", "text", { required: false }));
  const capaStatus = capa.schema.getFieldByName("status");
  if (capaStatus && capaStatus.options) { capaStatus.options.values = ["OPEN", "INVESTIGATING", "ACTION_PLANNED", "PENDING_ACK", "VERIFIED", "RESOLVED", "CLOSED"]; }
  dao.saveCollection(capa);
  const READ_ONLY = { listRule: "", viewRule: "", createRule: null, updateRule: null, deleteRule: null };
  ensureCollection("capa8d0000000000", "capa_8d", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    R("job_card_id", "job_cards000000"),
    R("vehicle_id", "vehicles0000000"),
    T("opened_at"),
    T("reported_at"),
    J("eight_d"),
    J("five_why"),
    T("how"),
    T("how_much"),
    T("analysis_format"),
    F("images", 8),
    S("status", ["DRAFT", "SUBMITTED", "APPROVED"], true),
    T("notes"),
    T("client_request_id"),
    T("fiscal_year")
  ], READ_ONLY, [
    "CREATE INDEX idx_c8d_capa ON capa_8d (capa_id)",
    "CREATE INDEX idx_c8d_job ON capa_8d (job_card_id)"
  ]);
  ensureCollection("warranty0000000000", "warranty_claims", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    R("job_card_id", "job_cards000000"),
    T("claim_no", true, { unique: true }),
    T("part_code"),
    T("part_name"),
    T("supplier"),
    D("failure_at"),
    D("warranty_start_at"),
    D("warranty_end_at"),
    N("amount"),
    S("status", ["DRAFT", "SUBMITTED", "CQA_REVIEW", "APPROVED", "REJECTED", "ESCALATED", "CLOSED"], true),
    T("decision"),
    T("decision_by"),
    D("decision_at"),
    T("proof_url"),
    T("proof_file_id"),
    B("management_approved"),
    T("management_approved_by"),
    D("management_approved_at"),
    T("notes"),
    T("source"),
    T("created_by"),
    D("due_at"),
    D("resolved_at"),
    D("closed_at"),
    T("client_request_id"),
    T("fiscal_year")
  ], READ_ONLY);
  ensureCollection("capaescal00000000", "capa_escalations", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    S("escalation_type", ["CQA", "SUPPLIER_QUALITY", "RND", "MANUFACTURING_HEAD", "SUPPLIER"], true),
    T("target_user_id"),
    T("target_contact_id"),
    T("reason"),
    T("notes"),
    S("status", ["OPEN", "IN_PROGRESS", "RESOLVED", "REJECTED"], true),
    D("triggered_at"),
    T("response"),
    D("response_at"),
    D("resolved_at"),
    T("created_by")
  ], READ_ONLY);
  ensureCollection("capacomments0000", "capa_comments", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    T("author_type"),
    T("author_id"),
    T("author_name"),
    S("visibility", ["INTERNAL", "EXTERNAL"], true),
    T("body"),
    D("created"),
    T("client_request_id")
  ], READ_ONLY);
  ensureCollection("capadocs000000000", "capa_documents", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    S("doc_type", ["IMAGE", "PDF", "8D_PROOF", "WARRANTY_PROOF", "EXTERNAL_RESPONSE"], true),
    S("source", ["INTERNAL", "EXTERNAL"], true),
    T("url"),
    T("file_id"),
    T("file_name"),
    T("mime_type"),
    T("uploaded_by"),
    T("uploaded_by_name"),
    D("uploaded_at"),
    S("status", ["PENDING", "ACCEPTED", "REJECTED"], true),
    T("notes")
  ], READ_ONLY);
  ensureCollection("capatasks0000000", "capa_tasks", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    T("title", true),
    S("task_type", ["CQA", "WARRANTY", "CAPA", "EXTERNAL", "INVESTIGATION", "ACTION_PLAN"], true),
    T("assignee_user_id"),
    T("assignee_contact_id"),
    T("assignee_name"),
    T("assignee_role"),
    S("status", ["OPEN", "IN_PROGRESS", "DONE", "CANCELLED"], true),
    D("due_at"),
    T("created_by"),
    D("created_at"),
    D("completed_at"),
    T("notes")
  ], READ_ONLY);
  ensureCollection("capacontacts0000", "capa_contacts", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    T("user_id"),
    T("contact_name"),
    T("organization"),
    T("email"),
    T("phone"),
    S("role", ["SUPPLIER", "SUPPLIER_QUALITY", "RND", "MANUFACTURING", "INTERNAL"], true),
    B("active"),
    T("notes")
  ], { listRule: "", viewRule: "", createRule: "", updateRule: "", deleteRule: "" });
  ensureCollection("capaevents00000", "capa_events", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    T("event_type", true),
    T("actor_type"),
    T("actor_id"),
    T("actor_name"),
    J("payload"),
    T("from_status"),
    T("to_status"),
    D("created")
  ], READ_ONLY);
  ensureCollection("capaext0000000000", "capa_external_links", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    T("section", true),
    T("token"),
    T("code"),
    T("issuer_user_id"),
    T("recipient_name"),
    T("recipient_email"),
    T("organization"),
    T("permissions"),
    S("status", ["ACTIVE", "EXPIRED", "USED", "REVOKED"], true),
    D("expires_at"),
    N("max_submissions"),
    N("submissions"),
    D("revoked_at"),
    T("client_request_id")
  ], READ_ONLY, [
    "CREATE INDEX idx_capex_capa ON capa_external_links (capa_id)",
    "CREATE INDEX idx_capex_status ON capa_external_links (status, expires_at)"
  ]);
  ensureCollection("caparesponses0000", "capa_external_responses", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("capa_id", "capa_records000", true),
    T("link_id"),
    T("section"),
    T("responder_name"),
    T("organization"),
    J("payload"),
    T("documents"),
    D("submitted_at"),
    S("status", ["SUBMITTED", "ACCEPTED", "REJECTED"], true),
    D("resolved_at")
  ], READ_ONLY);
}, (db) => {
  const dao = new Dao(db);
  const names = [
    "capa_external_responses",
    "capa_external_links",
    "capa_events",
    "capa_contacts",
    "capa_tasks",
    "capa_documents",
    "capa_comments",
    "capa_escalations",
    "warranty_claims",
    "capa_8d"
  ];
  for (let i = 0; i < names.length; i++) {
    try { dao.deleteCollection(dao.findCollectionByNameOrId(names[i])); } catch (err) { }
  }
  try { dao.deleteCollection(dao.findCollectionByNameOrId("users")); } catch (err) { }
  try { dao.deleteCollection(dao.findCollectionByNameOrId("capa_records")); } catch (err) { }
});

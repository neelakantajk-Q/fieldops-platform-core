/// <reference path="../pb_data/types.d.ts" />
/**
 * 1700000200_repair_asset_chain.js
 *
 * Repair asset chain: serial-level buffer/original custody, double-entry
 * movement ledger, hashed OTP challenges, public complaint QR tokens and
 * job-card/complaint extensions.
 *
 * All helpers are inlined inside the migrate callback (PocketBase 0.22 JSVM).
 */
migrate((db) => {
  const dao = new Dao(db);

  const T = (name, required, extra) => Object.assign({
    name, type: "text", required: !!required, unique: false,
    options: { min: null, max: null, pattern: "" }
  }, extra || {});
  const N = (name, required) => ({
    name, type: "number", required: !!required, unique: false,
    options: { min: null, max: null, noDecimal: false }
  });
  const B = (name) => ({ name, type: "bool", required: false, unique: false, options: {} });
  const J = (name) => ({ name, type: "json", required: false, unique: false, options: { maxSize: 5000000 } });
  const D = (name, required) => ({ name, type: "date", required: !!required, unique: false, options: { min: "", max: "" } });
  const S = (name, values, required) => ({
    name, type: "select", required: !!required, unique: false,
    options: { maxSelect: 1, values }
  });
  const R = (name, collectionId, required) => ({
    name, type: "relation", required: !!required, unique: false,
    options: { collectionId, cascadeDelete: false, minSelect: 0, maxSelect: 1 }
  });
  const LOCKED = { listRule: "", viewRule: "", createRule: null, updateRule: null, deleteRule: null };

  const ensureCollection = (id, name, schema, rules, indexes) => {
    let col;
    try { col = dao.findCollectionByNameOrId(name); } catch (err) { col = null; }
    if (!col) {
      col = new Collection(Object.assign({ id, name, type: "base", system: false }, rules || LOCKED));
      for (let i = 0; i < schema.length; i++) {
        col.schema.addField(new SchemaField(Object.assign({}, schema[i], { unique: schema[i].unique || false })));
      }
      col.indexes = indexes || [];
    } else {
      for (let i = 0; i < schema.length; i++) {
        let existing = null;
        try { existing = col.schema.getFieldByName(schema[i].name); } catch (err) { existing = null; }
        if (!existing) col.schema.addField(new SchemaField(Object.assign({}, schema[i], { unique: false })));
      }
      Object.assign(col, rules || LOCKED);
      col.indexes = indexes || col.indexes || [];
    }
    dao.saveCollection(col);
    return col;
  };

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

  const STATES = ["IN_STOCK", "WITH_DEALER", "WITH_CUSTOMER", "IN_TRANSIT_TO_HUB", "AT_HUB",
    "WITH_SUPPLIER", "IN_TRANSIT_TO_DEALER", "CONVERTED_PERMANENT", "WRITTEN_OFF", "RETIRED"];
  const PARTIES = ["DEALER", "CUSTOMER", "HUB", "SUPPLIER", "MANAGER"];

  /* ------------------------------ repair_assets ------------------------------ */
  ensureCollection("repair_assets00", "repair_assets", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("job_card_id", "job_cards000000"),
    R("complaint_id", "complaints00000"),
    R("vehicle_id", "vehicles0000000"),
    R("dealer_id", "dealers00000"),
    R("client_id", "clients00000000"),
    S("line_type", ["BUFFER", "ORIGINAL"]),
    T("line_no"),
    S("line_status", ["OPEN", "ISSUED", "IN_TRANSIT", "RECEIVED", "RETURNED", "CONVERTED", "WRITTEN_OFF", "CLOSED"]),
    S("asset_role", ["BUFFER", "ORIGINAL"], true),
    T("part_code"), T("part_name"), T("serial_no", true), T("model"),
    S("state", STATES),
    S("custodian_type", PARTIES),
    T("custodian_id"),
    D("buffer_issued_at"), D("transport_due_at"), D("transport_completed_at"),
    B("late"), B("is_permanent"),
    T("conversion_reason"), D("converted_at"),
    T("serial_photo_url"),
    R("responsible_user_id", "users0000000000"),
    T("notes"), T("client_request_id"), T("ist_date"), T("fiscal_year")
  ], LOCKED, [
    "CREATE INDEX idx_ra_asset_serial ON repair_assets (company_id, serial_no)",
    "CREATE INDEX idx_ra_dealer_state ON repair_assets (dealer_id, state)",
    "CREATE INDEX idx_ra_job ON repair_assets (job_card_id)"
  ]);

  /* ------------------------- repair_asset_movements -------------------------- */
  ensureCollection("repair_moves000", "repair_asset_movements", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("asset_id", "repair_assets00", true),
    R("job_card_id", "job_cards000000"),
    R("complaint_id", "complaints00000"),
    R("repair_order_id", "repair_orders00"),
    T("movement_group_id"),
    S("movement_type", ["BUFFER_ISSUE", "ORIGINAL_PICKUP", "ORIGINAL_TO_HUB", "HUB_TO_SUPPLIER",
      "SUPPLIER_TO_HUB", "HUB_TO_DEALER", "DEALER_TO_CUSTOMER", "BUFFER_RETURN",
      "BUFFER_CONVERT_PERMANENT", "WRITE_OFF", "WARRANTY_CLAIM"], true),
    S("asset_role", ["BUFFER", "ORIGINAL"]),
    S("debit_party_type", PARTIES), T("debit_party_id"),
    S("credit_party_type", PARTIES), T("credit_party_id"),
    T("debit_role"), T("credit_role"),
    T("serial_no"), N("qty"),
    R("otp_challenge_id", "verify_chals000"),
    T("evidence_photo_url"),
    D("occurred_at"),
    S("status", ["PENDING_OTP", "VERIFIED", "OVERDUE", "DISPUTED", "CLOSED"]),
    D("transport_due_at"), D("transport_completed_at"), B("late"),
    B("overdue_notified"), D("overdue_notified_at"),
    R("responsible_user_id", "users0000000000"),
    T("notes"), T("client_request_id"), T("ist_date"), T("fiscal_year")
  ], LOCKED, [
    "CREATE INDEX idx_ram_asset ON repair_asset_movements (asset_id)",
    "CREATE INDEX idx_ram_job ON repair_asset_movements (job_card_id)",
    "CREATE INDEX idx_ram_status_due ON repair_asset_movements (status, transport_due_at)"
  ]);

  /* ------------------------ verification_challenges -------------------------- */
  ensureCollection("verify_chals000", "verification_challenges", [
    R("company_id", "companies000000", true),
    S("purpose", ["BUFFER_HANDOFF", "ORIGINAL_TRANSPORT", "CUSTOMER_HANDOVER", "PERMANENT_CONVERSION"], true),
    T("handoff"), J("payload"), T("ref_collection"), T("ref_id"),
    S("channel", ["APP_SMS", "WEB_NO_INSTALL"]),
    S("origin", ["APP", "WEB"]),
    S("recipient_type", PARTIES), T("recipient_id"), T("recipient_phone_masked"),
    T("code_hash"), T("code_salt"), T("hash_algo"),
    S("status", ["PENDING", "SENT", "VERIFIED", "EXPIRED", "LOCKED"]),
    N("attempts"), N("max_attempts"),
    D("sent_at"), D("expires_at"), D("verified_at"),
    R("verified_by", "users0000000000"), R("created_by", "users0000000000"),
    T("client_request_id"), T("ist_date")
  ], LOCKED, [
    "CREATE INDEX idx_vc_status_exp ON verification_challenges (status, expires_at)"
  ]);

  /* ---------------------------- public_form_tokens --------------------------- */
  ensureCollection("public_tokens00", "public_form_tokens", [
    R("company_id", "companies000000", true),
    R("hub_id", "service_hubs000"),
    R("dealer_id", "dealers00000"),
    S("audience", ["CUSTOMER", "DEALER"], true),
    T("token", true, { unique: true }),
    T("label"),
    S("status", ["ACTIVE", "REVOKED"], true),
    N("submissions"),
    R("created_by", "users0000000000"),
    D("created_at"), T("ist_date")
  ], LOCKED, [
    "CREATE UNIQUE INDEX idx_pft_token ON public_form_tokens (token)"
  ]);

  /* ----------------------------- job_cards ----------------------------------- */
  [
    R("dealer_id", "dealers00000"),
    R("buffer_asset_id", "repair_assets00"),
    R("original_asset_id", "repair_assets00"),
    D("buffer_issued_at"),
    D("original_transport_due_at"),
    S("original_transport_status", ["NONE", "PENDING", "IN_TRANSIT", "RECEIVED", "OVERDUE"]),
    S("asset_chain_status", ["NOT_STARTED", "BUFFER_ISSUED", "ORIGINAL_WITH_DEALER",
      "ORIGINAL_IN_TRANSIT", "AT_HUB", "WITH_SUPPLIER", "RETURNED", "CONVERTED"]),
    R("responsible_manager_id", "users0000000000"),
    B("pending_asset_action")
  ].forEach((f) => ensureField("job_cards", f));

  /* ----------------------------- complaints ---------------------------------- */
  [
    T("source"),
    S("audience", ["CUSTOMER", "DEALER", "INTERNAL"]),
    R("token_id", "public_tokens00"),
    R("dealer_id", "dealers00000"),
    T("vin"),
    J("photos"),
    S("urgency", ["LOW", "NORMAL", "HIGH"]),
    S("category", ["PRODUCT", "SERVICE", "WARRANTY", "BILLING", "OTHER"]),
    B("is_escalation"),
    R("assigned_to", "users0000000000"),
    D("resolved_at"),
    T("resolution_notes")
  ].forEach((f) => ensureField("complaints", f));
}, (db) => {
  const dao = new Dao(db);
  ["repair_asset_movements", "verification_challenges", "repair_assets", "public_form_tokens"].forEach((name) => {
    try { dao.deleteCollection(dao.findCollectionByNameOrId(name)); } catch (err) { /* absent */ }
  });
  [
    ["job_cards", ["dealer_id", "buffer_asset_id", "original_asset_id", "buffer_issued_at", "original_transport_due_at",
      "original_transport_status", "asset_chain_status", "responsible_manager_id", "pending_asset_action"]],
    ["complaints", ["source", "audience", "token_id", "dealer_id", "vin", "photos", "urgency",
      "category", "is_escalation", "assigned_to", "resolved_at", "resolution_notes"]]
  ].forEach((pair) => {
    try {
      const col = dao.findCollectionByNameOrId(pair[0]);
      pair[1].forEach((name) => {
        try { const f = col.schema.getFieldByName(name); if (f) col.schema.removeField(f.id); } catch (err) { /* absent */ }
      });
      dao.saveCollection(col);
    } catch (err) { /* absent */ }
  });
});

/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const dao = new Dao(db);

  const T = (name, required, extra) => Object.assign({
    name, type: "text", required: !!required, unique: false,
    options: { min: null, max: null, pattern: "" }
  }, extra || {});
  const N = (name, required, extra) => Object.assign({
    name, type: "number", required: !!required, unique: false,
    options: { min: null, max: null, noDecimal: false }
  }, extra || {});
  const B = (name) => ({ name, type: "bool", required: false, unique: false, options: {} });
  const D = (name) => ({ name, type: "date", required: false, unique: false, options: { min: "", max: "" } });
  const S = (name, values, required) => ({ name, type: "select", required: !!required, unique: false, options: { maxSelect: 1, values } });
  const J = (name) => ({ name, type: "json", required: false, unique: false, options: { maxSize: 2000000 } });
  const R = (name, collectionId, required) => ({ name, type: "relation", required: !!required, unique: false, options: { collectionId, cascadeDelete: false, minSelect: 0, maxSelect: 1 } });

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

  const newCollection = (id, name, schema, indexes) => {
    const c = new Collection({
      id, name, type: "base", system: false,
      listRule: "", viewRule: "", createRule: "", updateRule: "", deleteRule: ""
    });
    for (let i = 0; i < schema.length; i++) {
      c.schema.addField(new SchemaField(Object.assign({}, schema[i], { unique: false })));
    }
    c.indexes = indexes || [];
    dao.saveCollection(c);
    return c;
  };

  [
    T("legal_name"), T("dealer_type"), B("is_b2b"), B("is_b2c"), T("contact_name"), T("phone"), T("email"),
    T("gstin"), T("pan"), T("address"), T("city"), T("state"), T("pincode"),
    R("region_id", "regions00000000"), R("hub_id", "service_hubs000"),
    T("sales_area"), N("credit_limit"), N("credit_days"), T("external_ref"),
    T("notes"), J("custom_fields"), T("search_text")
  ].forEach((f) => ensureField("dealers", f));

  [
    T("location_code"), T("name"), S("location_type", ["HUB", "OPERATIONS", "SALES", "SERVICE", "WAREHOUSE", "OTHER"]),
    B("is_primary"), T("contact_name"), T("phone"), T("city"), T("state"), T("pincode"),
    T("external_ref"), J("custom_fields"), T("search_text"),
    S("geocode_status", ["PENDING", "OK", "FAILED", "MANUAL", "APPROXIMATE"]),
    S("geocode_source", ["NOMINATIM", "GOOGLE", "MANUAL"]),
    T("formatted_address"), T("place_id"), D("geocoded_at"), T("address_hash"), B("pin_verified")
  ].forEach((f) => ensureField("dealer_locations", f));

  [
    R("dealer_id", "dealers00000"), R("dealer_location_id", "dealer_locs00"),
    S("sales_channel", ["B2B", "B2C"]), T("serial_no"), D("sale_date"), D("warranty_start_date"),
    N("current_odo_km"), N("warranty_start_odo_km"), N("warranty_odo_limit_km"),
    N("battery_warranty_years"), N("motor_warranty_years"), N("charger_warranty_years"),
    N("controller_warranty_years"), T("warranty_notes"), T("external_ref"),
    J("custom_fields"), T("search_text")
  ].forEach((f) => ensureField("vehicles", f));

  newCollection("vehicle_devices", "vehicle_devices", [
    R("company_id", "companies000000", true),
    R("vehicle_id", "vehicles0000000", true),
    S("device_type", ["IOT", "GPS", "TELEMATICS", "OTHER"]),
    T("device_id"), T("serial_no"), T("imei"), T("sim_no"), T("provider"),
    D("installed_at"), D("removed_at"), B("active"), T("notes")
  ], [
    "CREATE INDEX idx_vehicle_devices_vehicle ON vehicle_devices (vehicle_id)",
    "CREATE INDEX idx_vehicle_devices_device ON vehicle_devices (device_id)"
  ]);

  newCollection("master_options1", "master_options", [
    R("company_id", "companies000000", true),
    T("list_key", true), T("value", true), T("label", true), N("sort"),
    B("active"), J("metadata"), B("is_system")
  ], [
    "CREATE UNIQUE INDEX idx_master_options_key_value ON master_options (company_id, list_key, value)"
  ]);

  newCollection("master_fields01", "master_field_defs", [
    R("company_id", "companies000000", true),
    S("entity", ["DEALER", "DEALER_LOCATION", "VEHICLE"], true),
    T("field_key", true), T("label", true),
    S("data_type", ["TEXT", "NUMBER", "DATE", "BOOLEAN", "SELECT", "MULTISELECT"]),
    J("options"), B("required"), B("unique"), T("default_value"),
    B("show_in_list"), B("searchable"), N("sort_order"), B("active"), T("help_text")
  ], [
    "CREATE UNIQUE INDEX idx_master_fields_key ON master_field_defs (company_id, entity, field_key)"
  ]);

  newCollection("master_imports1", "master_import_profiles", [
    R("company_id", "companies000000", true),
    S("entity", ["DEALER", "DEALER_LOCATION", "VEHICLE"], true),
    T("name", true), S("source_type", ["XLSX", "CSV"]), T("sheet_name"), N("header_row"),
    J("mapping"), J("key_fields"), S("mode", ["UPSERT", "CREATE_ONLY", "UPDATE_ONLY"]),
    B("active"), R("created_by", "users0000000000")
  ], []);

  newCollection("geocode_cache00", "geocode_cache", [
    R("company_id", "companies000000"),
    T("address_hash", true), T("query", true), N("latitude"), N("longitude"),
    T("formatted_address"), T("place_id"), T("source"), N("confidence"), D("created")
  ], [
    "CREATE UNIQUE INDEX idx_geocode_cache_hash ON geocode_cache (address_hash)"
  ]);

  const companies = dao.findRecordsByFilter("companies", "id != ''", "", 1, 0, {}) || [];
  const companyId = companies.length ? String(companies[0].get("id") || "") : "";
  if (companyId) {
    const seeds = [
      ["DEALER_TYPE", ["AUTHORIZED", "SUB_DEALER", "FLEET", "SERVICE", "OTHER"]],
      ["DEALER_CATEGORY", ["B2B", "B2C", "BOTH"]],
      ["SALES_CHANNEL", ["B2B", "B2C"]],
      ["VEHICLE_STATUS", ["Active", "Idle", "OutOfZone", "Unknown", "UnderRepair", "Archived"]],
      ["LOCATION_TYPE", ["HUB", "OPERATIONS", "SALES", "SERVICE", "WAREHOUSE", "OTHER"]],
      ["WARRANTY_COMPONENT", ["BATTERY", "MOTOR", "CHARGER", "CONTROLLER"]],
      ["GEOCODE_SOURCE", ["NOMINATIM", "GOOGLE", "MANUAL"]]
    ];
    for (let i = 0; i < seeds.length; i++) {
      const listKey = seeds[i][0];
      const values = seeds[i][1];
      for (let j = 0; j < values.length; j++) {
        const value = values[j];
        const rows = dao.findRecordsByFilter(
          "master_options", "company_id = {:c} && list_key = {:k} && value = {:v}", "", 1, 0,
          { c: companyId, k: listKey, v: value }
        ) || [];
        if (rows.length) continue;
        const col = dao.findCollectionByNameOrId("master_options");
        const rec = new Record(col);
        rec.set("company_id", companyId);
        rec.set("list_key", listKey);
        rec.set("value", value);
        rec.set("label", value);
        rec.set("sort", (j + 1) * 10);
        rec.set("active", true);
        rec.set("is_system", true);
        dao.saveRecord(rec);
      }
    }
  }

  const vehicles = dao.findRecordsByFilter("vehicles", "id != ''", "", 1000, 0, {}) || [];
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const vin = String(v.get("vin") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const plate = String(v.get("plate_no") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const existing = vin
      ? dao.findRecordsByFilter("vehicle_registry", "vin = {:v}", "", 1, 0, { v: vin }) || []
      : [];
    if (!vin || existing.length) continue;
    const col = dao.findCollectionByNameOrId("vehicle_registry");
    const rec = new Record(col);
    rec.set("company_id", String(v.get("company_id") || companyId));
    rec.set("vin", vin);
    rec.set("plate_no", plate);
    rec.set("model", String(v.get("model") || ""));
    rec.set("hub_id", String(v.get("hub_id") || ""));
    rec.set("active", v.get("active") !== false);
    dao.saveRecord(rec);
  }

  return;
}, (db) => {});

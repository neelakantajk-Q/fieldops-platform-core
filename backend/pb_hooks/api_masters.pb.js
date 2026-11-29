routerAdd("POST", "/api/fieldops/masters/:action", (c) => {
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
  if (!user) return c.json(401, { success: false, code: "SESSION_INVALID", message: "Sign in again." });

  const companyId = String(user.get("company_id") || "");
  const userRole = String(user.get("role") || "");
  const userHub = String(user.get("hub_id") || "");
  const rank = { Technician: 1, Supervisor: 2, Moderator: 3, Administrator: 4, Platform: 99 }[userRole] || 0;
  if (rank < 2) return c.json(403, { success: false, code: "FORBIDDEN", message: "Supervisor role or above required." });
  const canWrite = rank >= 4;

  const escCsv = (v) => {
    const s = String(v == null ? "" : v);
    if (s.indexOf(",") >= 0 || s.indexOf('"') >= 0 || s.indexOf("\n") >= 0) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };
  const parseJson = (v, fallback) => {
    if (v && typeof v === "object") return v;
    try { return JSON.parse(String(v || "")); } catch (err) { return fallback; }
  };
  const plain = (collectionName, rec, extra) => {
    const out = {};
    try {
      const col = $app.dao().findCollectionByNameOrId(collectionName);
      const fields = col.schema && typeof col.schema.fields === "function" ? col.schema.fields() : [];
      for (const field of fields) {
        const name = String(field && field.name || "");
        if (!name) continue;
        try { out[name] = rec.get(name); } catch (err) {}
      }
    } catch (err) {}
    out.id = String(rec.get("id") || "");
    if (extra) Object.keys(extra).forEach((key) => { out[key] = extra[key]; });
    return out;
  };
  const bool = (v, fallback) => {
    if (v === undefined || v === null || v === "") return !!fallback;
    if (typeof v === "boolean") return v;
    const s = String(v).trim().toLowerCase();
    if (["1", "true", "yes", "y"].indexOf(s) >= 0) return true;
    if (["0", "false", "no", "n"].indexOf(s) >= 0) return false;
    return !!fallback;
  };
  const num = (v, fallback) => {
    if (v === undefined || v === null || String(v).trim() === "") return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const isoDate = (v) => {
    const s = String(v || "").trim();
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  };
  const normalizeVin = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const normalizePlate = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const hashText = (text) => {
    const s = String(text || "");
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return ("00000000" + h.toString(16)).slice(-8);
  };
  const readSetting = (key) => {
    try {
      const list = $app.dao().findRecordsByFilter("settings", "key = {:k}", "", 100, 0, { k: key }) || [];
      let pick = null;
      for (const r of list) {
        if (String(r.get("company_id") || "") === companyId) { pick = r; break; }
        if (!pick) pick = r;
      }
      return pick ? String(pick.get("value") || "").trim() : "";
    } catch (err) { return ""; }
  };
  const inScope = (hubId) => {
    if (userRole !== "Supervisor" || !userHub) return true;
    return !hubId || String(hubId) === userHub;
  };
  const findOne = (collection, filter, params) => {
    const rows = $app.dao().findRecordsByFilter(collection, filter, "", 1, 0, params || {}) || [];
    return rows.length ? rows[0] : null;
  };
  const syncVehicleRegistry = (rec) => {
    const vin = normalizeVin(rec.get("vin"));
    if (!vin) return;
    const existing = findOne("vehicle_registry", "vin = {:v}", { v: vin });
    const reg = existing || new Record($app.dao().findCollectionByNameOrId("vehicle_registry"));
    reg.set("company_id", String(rec.get("company_id") || companyId));
    reg.set("vin", vin);
    reg.set("plate_no", normalizePlate(rec.get("plate_no")));
    reg.set("model", String(rec.get("model") || ""));
    reg.set("hub_id", String(rec.get("hub_id") || ""));
    reg.set("active", rec.get("active") !== false);
    $app.dao().saveRecord(reg);
  };
  const findHub = (codeOrName) => {
    const v = String(codeOrName || "").trim();
    if (!v) return null;
    return findOne("service_hubs", "company_id = {:c} && (hub_code = {:v} || name = {:v})", { c: companyId, v: v });
  };
  const findRegion = (codeOrName) => {
    const v = String(codeOrName || "").trim();
    if (!v) return null;
    return findOne("regions", "company_id = {:c} && (region_code = {:v} || name = {:v})", { c: companyId, v: v });
  };
  const findDealer = (codeOrName) => {
    const v = String(codeOrName || "").trim();
    if (!v) return null;
    return findOne("dealers", "company_id = {:c} && (dealer_code = {:v} || name = {:v})", { c: companyId, v: v });
  };
  const findLocation = (dealerId, codeOrName) => {
    const v = String(codeOrName || "").trim();
    if (!v) return null;
    return findOne("dealer_locations", "dealer_id = {:d} && (location_code = {:v} || name = {:v})", { d: dealerId, v: v });
  };
  const customDefs = (entity) => {
    const rows = $app.dao().findRecordsByFilter(
      "master_field_defs", "company_id = {:c} && entity = {:e} && active = true", "", 500, 0,
      { c: companyId, e: entity }
    ) || [];
    return rows.sort((a, b) => Number(a.get("sort_order") || 0) - Number(b.get("sort_order") || 0));
  };
  const buildSearchText = (entity, payload) => {
    const bits = [];
    const keys = entity === "DEALER"
      ? ["dealer_code", "name", "legal_name", "phone", "email", "city", "state", "pincode", "contact_name"]
      : entity === "DEALER_LOCATION"
        ? ["location_code", "name", "address", "city", "state", "pincode", "phone", "contact_name"]
        : ["plate_no", "vin", "serial_no", "make", "model", "status", "warranty_notes"];
    for (const k of keys) if (payload[k] !== undefined && payload[k] !== null) bits.push(String(payload[k]));
    const cf = parseJson(payload.custom_fields, {});
    for (const k of Object.keys(cf || {})) bits.push(String(cf[k]));
    return bits.join(" ").toLowerCase();
  };
  const validateCustomFields = (entity, customFields, errors) => {
    const cf = parseJson(customFields, {}) || {};
    for (const def of customDefs(entity)) {
      const key = String(def.get("field_key") || "");
      const value = cf[key];
      const required = Boolean(def.get("required"));
      if (required && (value === undefined || value === null || String(value).trim() === "")) {
        errors.push("CF_REQUIRED:" + key);
        continue;
      }
      if (value === undefined || value === null || String(value).trim() === "") continue;
      const type = String(def.get("data_type") || "TEXT");
      if (type === "NUMBER" && !Number.isFinite(Number(value))) errors.push("CF_NUMBER:" + key);
      if (type === "DATE" && !isoDate(value)) errors.push("CF_DATE:" + key);
      if (type === "BOOLEAN" && ["true", "false", "1", "0"].indexOf(String(value).toLowerCase()) < 0) errors.push("CF_BOOLEAN:" + key);
      if (type === "SELECT" || type === "MULTISELECT") {
        const options = parseJson(def.get("options"), []) || [];
        const values = type === "MULTISELECT" ? String(value).split("|") : [String(value)];
        for (const v of values) if (options.map(String).indexOf(v) < 0) errors.push("CF_OPTION:" + key);
      }
    }
    return cf;
  };
  const saveRecord = (collectionName, id, data) => {
    const col = $app.dao().findCollectionByNameOrId(collectionName);
    let rec = null;
    if (id) {
      try { rec = $app.dao().findRecordById(collectionName, String(id)); } catch (err) { rec = null; }
    }
    if (!rec) rec = new Record(col);
    Object.keys(data || {}).forEach((k) => {
      if (k === "id") return;
      const v = data[k];
      rec.set(k, v === undefined ? null : v);
    });
    $app.dao().saveRecord(rec);
    return rec;
  };
  const syncRegistry = (vehicle) => {
    const vin = normalizeVin(vehicle.get("vin"));
    if (!vin) return;
    const rec = saveRecord("vehicle_registry", null, {
      company_id: String(vehicle.get("company_id") || companyId),
      vin: vin,
      plate_no: normalizePlate(vehicle.get("plate_no")),
      model: String(vehicle.get("model") || ""),
      hub_id: String(vehicle.get("hub_id") || ""),
      active: vehicle.get("active") !== false
    });
    return rec;
  };

  const geocodeAddress = (address, city, state, pincode) => {
    const query = [address, city, state, pincode].filter((v) => String(v || "").trim()).join(", ");
    if (!query) return { success: false, code: "ADDRESS_REQUIRED", message: "Address is required for geocoding." };
    const addressHash = hashText(query.toLowerCase().replace(/\s+/g, " "));
    const cached = findOne("geocode_cache", "address_hash = {:h}", { h: addressHash });
    if (cached) {
      return {
        success: true, source: String(cached.get("source") || "OSM"),
        latitude: Number(cached.get("latitude") || 0), longitude: Number(cached.get("longitude") || 0),
        formattedAddress: String(cached.get("formatted_address") || query),
        placeId: String(cached.get("place_id") || ""), confidence: Number(cached.get("confidence") || 0.5),
        cached: true
      };
    }
    const provider = String(readSetting("geocoder_provider") || "OSM").toUpperCase();
    const googleKey = String(readSetting("google_maps_api_key") || "").trim();
    let result = null;
    if (provider === "GOOGLE" && googleKey) {
      const url = "https://maps.googleapis.com/maps/api/geocode/json?address=" + encodeURIComponent(query) + "&key=" + encodeURIComponent(googleKey);
      const resp = $http.send({ method: "GET", url: url, headers: { "Content-Type": "application/json" } });
      const parsed = parseJson(resp && resp.body ? resp.body : "{}", {});
      const hit = parsed && parsed.results && parsed.results.length ? parsed.results[0] : null;
      if (hit && hit.geometry && hit.geometry.location) {
        result = {
          source: "GOOGLE", latitude: Number(hit.geometry.location.lat || 0),
          longitude: Number(hit.geometry.location.lng || 0),
          formattedAddress: String(hit.formatted_address || query),
          placeId: String(hit.place_id || ""), confidence: 0.9
        };
      }
    } else {
      const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(query);
      const resp = $http.send({
        method: "GET", url: url,
        headers: { "User-Agent": "FieldOpsPB/2.2", "Accept": "application/json" }
      });
      const parsed = parseJson(resp && resp.body ? resp.body : "[]", []);
      const hit = Array.isArray(parsed) && parsed.length ? parsed[0] : null;
      if (hit) {
        result = {
          source: "NOMINATIM", latitude: Number(hit.lat || 0), longitude: Number(hit.lon || 0),
          formattedAddress: String(hit.display_name || query),
          placeId: String(hit.place_id || ""), confidence: Number(hit.importance || 0.6)
        };
      }
    }
    if (!result || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude)) {
      return { success: false, code: "GEOCODE_NOT_FOUND", message: "No map match found for this address." };
    }
    try {
      saveRecord("geocode_cache", null, {
        company_id: companyId, address_hash: addressHash, query: query,
        latitude: result.latitude, longitude: result.longitude,
        formatted_address: result.formattedAddress, place_id: result.placeId,
        source: result.source, confidence: result.confidence, created: new Date().toISOString()
      });
    } catch (err) { /* cache is best effort */ }
    return Object.assign({ success: true, cached: false }, result);
  };

  const writeDealer = (payload) => {
    const data = {
      company_id: companyId,
      dealer_code: String(payload.dealer_code || "").trim(),
      name: String(payload.name || "").trim(),
      legal_name: String(payload.legal_name || ""),
      type: String(payload.dealer_type || payload.type || "AUTHORIZED"),
      is_b2b: bool(payload.is_b2b), is_b2c: bool(payload.is_b2c),
      contact_name: String(payload.contact_name || ""),
      phone: String(payload.phone || payload.contact || ""),
      email: String(payload.email || ""), gstin: String(payload.gstin || ""), pan: String(payload.pan || ""),
      address: String(payload.address || ""), city: String(payload.city || ""), state: String(payload.state || ""),
      pincode: String(payload.pincode || ""),
      region_id: String(payload.region_id || ""), hub_id: String(payload.hub_id || ""),
      sales_area: String(payload.sales_area || ""),
      credit_limit: num(payload.credit_limit, 0), credit_days: num(payload.credit_days, 0),
      external_ref: String(payload.external_ref || ""), notes: String(payload.notes || ""),
      custom_fields: validateCustomFields("DEALER", payload.custom_fields, []),
      active: payload.active === undefined ? true : bool(payload.active, true)
    };
    data.search_text = buildSearchText("DEALER", data);
    const rec = saveRecord("dealers", payload.id, data);
    return rec;
  };

  const writeLocation = (payload) => {
    const data = {
      dealer_id: String(payload.dealer_id || ""),
      location_code: String(payload.location_code || "").trim(),
      name: String(payload.name || ""),
      location_type: String(payload.location_type || "OTHER"),
      is_primary: bool(payload.is_primary),
      address: String(payload.address || ""), city: String(payload.city || ""),
      state: String(payload.state || ""), pincode: String(payload.pincode || ""),
      latitude: payload.latitude === undefined || payload.latitude === "" ? 0 : num(payload.latitude, 0),
      longitude: payload.longitude === undefined || payload.longitude === "" ? 0 : num(payload.longitude, 0),
      contact_name: String(payload.contact_name || ""), phone: String(payload.phone || ""),
      geocode_status: String(payload.geocode_status || "PENDING"),
      geocode_source: String(payload.geocode_source || ""),
      formatted_address: String(payload.formatted_address || ""), place_id: String(payload.place_id || ""),
      geocoded_at: String(payload.geocoded_at || ""), address_hash: String(payload.address_hash || ""),
      pin_verified: bool(payload.pin_verified),
      external_ref: String(payload.external_ref || ""),
      custom_fields: validateCustomFields("DEALER_LOCATION", payload.custom_fields, []),
      active: payload.active === undefined ? true : bool(payload.active, true)
    };
    data.search_text = buildSearchText("DEALER_LOCATION", data);
    if (data.is_primary) {
      const others = $app.dao().findRecordsByFilter(
        "dealer_locations", "dealer_id = {:d} && id != {:i}", "", 500, 0,
        { d: data.dealer_id, i: String(payload.id || "") }
      ) || [];
      for (const other of others) if (other.get("is_primary")) { other.set("is_primary", false); $app.dao().saveRecord(other); }
    }
    const rec = saveRecord("dealer_locations", payload.id, data);
    return rec;
  };

  const writeVehicle = (payload) => {
    const data = {
      company_id: companyId,
      plate_no: String(payload.plate_no || "").trim(),
      plate_raw: String(payload.plate_no || "").trim(),
      vin: normalizeVin(payload.vin),
      make: String(payload.make || ""), model: String(payload.model || ""),
      dealer_id: String(payload.dealer_id || ""), dealer_location_id: String(payload.dealer_location_id || ""),
      sales_channel: String(payload.sales_channel || ""),
      serial_no: String(payload.serial_no || ""),
      hub_id: String(payload.hub_id || ""),
      assigned_user_id: String(payload.assigned_user_id || ""),
      status: String(payload.status || "Active"),
      sale_date: isoDate(payload.sale_date), warranty_start_date: isoDate(payload.warranty_start_date || payload.sale_date),
      current_odo_km: num(payload.current_odo_km, 0),
      warranty_start_odo_km: num(payload.warranty_start_odo_km, payload.current_odo_km || 0),
      warranty_odo_limit_km: num(payload.warranty_odo_limit_km, 0),
      battery_warranty_years: num(payload.battery_warranty_years, 0),
      motor_warranty_years: num(payload.motor_warranty_years, 0),
      charger_warranty_years: num(payload.charger_warranty_years, 0),
      controller_warranty_years: num(payload.controller_warranty_years, 0),
      warranty_notes: String(payload.warranty_notes || ""),
      external_ref: String(payload.external_ref || ""),
      custom_fields: validateCustomFields("VEHICLE", payload.custom_fields, []),
      active: payload.active === undefined ? true : bool(payload.active, true)
    };
    data.search_text = buildSearchText("VEHICLE", data);
    const rec = saveRecord("vehicles", payload.id, data);
    return rec;
  };

  const writeRecord = (entity, payload) => {
    if (entity === "DEALER") return writeDealer(payload);
    if (entity === "DEALER_LOCATION") return writeLocation(payload);
    if (entity === "VEHICLE") return writeVehicle(payload);
    throw new Error("Unsupported entity.");
  };

  if (action === "dealer-list") {
    const q = String(body.query || "").trim();
    const rows = $app.dao().findRecordsByFilter(
      "dealers", "company_id = {:c}" + (q ? " && search_text ~ {:q}" : ""), "-created", 1000, 0,
      q ? { c: companyId, q: q.toLowerCase() } : { c: companyId }
    ) || [];
    const out = [];
    for (const r of rows) {
      const hubId = String(r.get("hub_id") || "");
      if (!inScope(hubId)) continue;
      const locCount = ($app.dao().findRecordsByFilter("dealer_locations", "dealer_id = {:d}", "", 1000, 0, { d: String(r.get("id")) }) || []).length;
      out.push(plain("dealers", r, { location_count: locCount }));
    }
    return c.json(200, { success: true, canWrite: canWrite, dealers: out });
  }

  if (action === "dealer-search") {
    const q = String(body.query || "").trim();
    let filter = "company_id = {:c} && active = true";
    const params = { c: companyId };
    if (q) { filter += " && search_text ~ {:q}"; params.q = q.toLowerCase(); }
    if (body.hubId) { filter += " && hub_id = {:h}"; params.h = String(body.hubId); }
    const rows = $app.dao().findRecordsByFilter("dealers", filter, "name", Number(body.limit || 20), 0, params) || [];
    const out = [];
    for (const r of rows) {
      const isB2B = Boolean(r.get("is_b2b"));
      const isB2C = Boolean(r.get("is_b2c"));
      if (body.category === "B2B" && !isB2B) continue;
      if (body.category === "B2C" && !isB2C) continue;
      if (!inScope(String(r.get("hub_id") || ""))) continue;
      out.push({
        id: r.get("id"), dealerCode: String(r.get("dealer_code") || ""), name: String(r.get("name") || ""),
        isB2B: isB2B, isB2C: isB2C, hubId: String(r.get("hub_id") || ""),
        city: String(r.get("city") || ""), state: String(r.get("state") || "")
      });
    }
    return c.json(200, { success: true, dealers: out });
  }

  if (action === "dealer-get") {
    const dealer = findOne("dealers", "id = {:i} && company_id = {:c}", { i: String(body.id || ""), c: companyId });
    if (!dealer) return c.json(404, { success: false, code: "NOT_FOUND", message: "Dealer not found." });
    const locations = $app.dao().findRecordsByFilter("dealer_locations", "dealer_id = {:d}", "name", 500, 0, { d: String(dealer.get("id")) }) || [];
    return c.json(200, {
      success: true, canWrite: canWrite,
      dealer: plain("dealers", dealer),
      locations: locations.map((l) => plain("dealer_locations", l))
    });
  }

  if (action === "dealer-upsert") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const errors = [];
    if (!String(body.dealerCode || "").trim()) errors.push("DEALER_CODE_REQUIRED");
    if (!String(body.name || "").trim()) errors.push("NAME_REQUIRED");
    if (!bool(body.isB2B) && !bool(body.isB2C)) errors.push("CATEGORY_REQUIRED");
    if (errors.length) return c.json(400, { success: false, code: "VALIDATION_FAILED", message: errors.join("; ") });
    const hub = findHub(body.hubId || body.hubCode);
    const region = findRegion(body.regionId || body.regionCode);
    const existing = body.id ? findOne("dealers", "id = {:i} && company_id = {:c}", { i: String(body.id), c: companyId }) : findDealer(body.dealerCode);
    const payload = {
      id: existing ? existing.get("id") : "",
      dealer_code: String(body.dealerCode || "").trim(), name: String(body.name || "").trim(),
      legal_name: String(body.legalName || ""), dealer_type: String(body.dealerType || "AUTHORIZED"),
      is_b2b: bool(body.isB2B), is_b2c: bool(body.isB2C),
      contact_name: String(body.contactName || ""), phone: String(body.phone || ""), email: String(body.email || ""),
      gstin: String(body.gstin || ""), pan: String(body.pan || ""), address: String(body.address || ""),
      city: String(body.city || ""), state: String(body.state || ""), pincode: String(body.pincode || ""),
      region_id: region ? String(region.get("id")) : "", hub_id: hub ? String(hub.get("id")) : "",
      sales_area: String(body.salesArea || ""), credit_limit: num(body.creditLimit, 0), credit_days: num(body.creditDays, 0),
      external_ref: String(body.externalRef || ""), notes: String(body.notes || ""),
      custom_fields: parseJson(body.customFields, {}), active: body.active === undefined ? true : bool(body.active, true)
    };
    if (!inScope(payload.hub_id)) return c.json(403, { success: false, code: "OUT_OF_SCOPE", message: "Dealer is outside your hub." });
    if (existing && String(existing.get("dealer_code")) !== payload.dealer_code) {
      const clash = findDealer(payload.dealer_code);
      if (clash && String(clash.get("id")) !== String(existing.get("id"))) return c.json(409, { success: false, code: "DUPLICATE_CODE", message: "Dealer code already exists." });
    }
    const rec = writeDealer(payload);
    return c.json(200, { success: true, dealer: rec });
  }

  if (action === "dealer-archive") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const rec = findOne("dealers", "id = {:i} && company_id = {:c}", { i: String(body.id || ""), c: companyId });
    if (!rec) return c.json(404, { success: false, code: "NOT_FOUND", message: "Dealer not found." });
    rec.set("active", false);
    $app.dao().saveRecord(rec);
    return c.json(200, { success: true });
  }

  if (action === "location-list") {
    const filterParts = ["d.company_id = {:c}"];
    const params = { c: companyId };
    if (body.dealerId) { filterParts.push("l.dealer_id = {:d}"); params.d = String(body.dealerId); }
    if (body.state) { filterParts.push("l.state = {:s}"); params.s = String(body.state); }
    const rows = $app.dao().findRecordsByFilter("dealer_locations", "id != ''", "name", 2000, 0, {}) || [];
    const out = [];
    for (const r of rows) {
      let dealer = null;
      try { dealer = $app.dao().findRecordById("dealers", String(r.get("dealer_id") || "")); } catch (err) { dealer = null; }
      if (!dealer || String(dealer.get("company_id") || "") !== companyId) continue;
      if (body.dealerId && String(r.get("dealer_id")) !== String(body.dealerId)) continue;
      if (body.state && String(r.get("state") || "") !== String(body.state)) continue;
      if (!inScope(String(dealer.get("hub_id") || ""))) continue;
      out.push(plain("dealer_locations", r, {
        dealer_name: String(dealer.get("name") || ""),
        dealer_code: String(dealer.get("dealer_code") || "")
      }));
    }
    return c.json(200, { success: true, canWrite: canWrite, locations: out });
  }

  if (action === "location-upsert") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const dealer = findOne("dealers", "id = {:i} && company_id = {:c}", { i: String(body.dealerId || ""), c: companyId });
    if (!dealer) return c.json(404, { success: false, code: "DEALER_NOT_FOUND", message: "Dealer not found." });
    if (!inScope(String(dealer.get("hub_id") || ""))) return c.json(403, { success: false, code: "OUT_OF_SCOPE", message: "Dealer is outside your hub." });
    const rec = writeLocation({
      id: String(body.id || ""), dealer_id: String(dealer.get("id")),
      location_code: String(body.locationCode || "").trim() || ("LOC-" + Math.random().toString(36).slice(2, 7).toUpperCase()),
      name: String(body.name || ""), location_type: String(body.locationType || "OTHER"),
      is_primary: bool(body.isPrimary), address: String(body.address || ""), city: String(body.city || ""),
      state: String(body.state || ""), pincode: String(body.pincode || ""),
      contact_name: String(body.contactName || ""), phone: String(body.phone || ""),
      latitude: body.latitude, longitude: body.longitude,
      geocode_status: String(body.geocodeStatus || ""), geocode_source: String(body.geocodeSource || ""),
      formatted_address: String(body.formattedAddress || ""), place_id: String(body.placeId || ""),
      geocoded_at: String(body.geocodedAt || ""), address_hash: String(body.addressHash || ""),
      pin_verified: bool(body.pinVerified), external_ref: String(body.externalRef || ""),
      custom_fields: parseJson(body.customFields, {}), active: body.active === undefined ? true : bool(body.active, true)
    });
    return c.json(200, { success: true, location: rec });
  }

  if (action === "vehicle-list") {
    const q = String(body.query || "").trim();
    const rows = $app.dao().findRecordsByFilter(
      "vehicles", "company_id = {:c}" + (q ? " && search_text ~ {:q}" : ""), "-created", 2000, 0,
      q ? { c: companyId, q: q.toLowerCase() } : { c: companyId }
    ) || [];
    const out = [];
    for (const r of rows) {
      if (!inScope(String(r.get("hub_id") || ""))) continue;
      let dealerName = "";
      try {
        const d = $app.dao().findRecordById("dealers", String(r.get("dealer_id") || ""));
        if (d) dealerName = String(d.get("name") || "");
      } catch (err) { dealerName = ""; }
      out.push(plain("vehicles", r, { dealer_name: dealerName }));
    }
    return c.json(200, { success: true, canWrite: canWrite, vehicles: out });
  }

  if (action === "vehicle-upsert") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const plate = normalizePlate(body.plateNo);
    const vin = normalizeVin(body.vin);
    const errors = [];
    if (!plate) errors.push("PLATE_REQUIRED");
    if (!vin) errors.push("VIN_REQUIRED");
    if (errors.length) return c.json(400, { success: false, code: "VALIDATION_FAILED", message: errors.join("; ") });
    const existing = body.id
      ? findOne("vehicles", "id = {:i} && company_id = {:c}", { i: String(body.id), c: companyId })
      : null;
    if (body.id && !existing) return c.json(404, { success: false, code: "NOT_FOUND", message: "Vehicle not found." });
    const byVin = findOne("vehicles", "vin = {:v} && company_id = {:c}", { v: vin, c: companyId });
    if (byVin && (!existing || String(byVin.get("id")) !== String(existing.get("id")))) {
      return c.json(409, { success: false, code: "DUPLICATE_VIN", message: "VIN already exists." });
    }
    const byPlate = findOne("vehicles", "plate_no = {:p} && company_id = {:c}", { p: plate, c: companyId });
    if (byPlate && (!existing || String(byPlate.get("id")) !== String(existing.get("id")))) {
      return c.json(409, { success: false, code: "DUPLICATE_PLATE", message: "Plate number already exists." });
    }
    const hub = findHub(body.hubId || body.hubCode);
    const dealer = findDealer(body.dealerId || body.dealerCode);
    const loc = dealer ? findLocation(String(dealer.get("id")), body.dealerLocationId || body.dealerLocationCode) : null;
    const warrantyYears = [body.batteryWarrantyYears, body.motorWarrantyYears, body.chargerWarrantyYears, body.controllerWarrantyYears].map((v) => num(v, 0));
    if (warrantyYears.some((n) => n > 0) && !isoDate(body.saleDate)) return c.json(400, { success: false, code: "SALE_DATE_REQUIRED", message: "Sale date is required when warranty years are set." });
    const rec = writeVehicle({
      id: existing ? existing.get("id") : "",
      plate_no: plate, vin: vin, make: String(body.make || ""), model: String(body.model || ""),
      dealer_id: dealer ? String(dealer.get("id")) : "", dealer_location_id: loc ? String(loc.get("id")) : "",
      sales_channel: String(body.salesChannel || ""), serial_no: String(body.serialNo || ""),
      hub_id: hub ? String(hub.get("id")) : "", assigned_user_id: String(body.assignedUserId || ""),
      status: String(body.status || "Active"), sale_date: body.saleDate, warranty_start_date: body.warrantyStartDate,
      current_odo_km: body.currentOdoKm, warranty_start_odo_km: body.warrantyStartOdoKm,
      warranty_odo_limit_km: body.warrantyOdoLimitKm,
      battery_warranty_years: body.batteryWarrantyYears, motor_warranty_years: body.motorWarrantyYears,
      charger_warranty_years: body.chargerWarrantyYears, controller_warranty_years: body.controllerWarrantyYears,
      warranty_notes: String(body.warrantyNotes || ""), external_ref: String(body.externalRef || ""),
      custom_fields: parseJson(body.customFields, {}), active: body.active === undefined ? true : bool(body.active, true)
    });
    syncVehicleRegistry(rec);
    return c.json(200, { success: true, vehicle: plain("vehicles", rec) });
  }

  if (action === "vehicle-archive") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const rec = findOne("vehicles", "id = {:i} && company_id = {:c}", { i: String(body.id || ""), c: companyId });
    if (!rec) return c.json(404, { success: false, code: "NOT_FOUND", message: "Vehicle not found." });
    rec.set("active", false); rec.set("status", "Archived");
    $app.dao().saveRecord(rec);
    return c.json(200, { success: true });
  }

  if (action === "device-list") {
    const rows = $app.dao().findRecordsByFilter("vehicle_devices", "company_id = {:c}", "-created", 1000, 0, { c: companyId }) || [];
    return c.json(200, { success: true, canWrite: canWrite, devices: rows });
  }

  if (action === "device-upsert") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const vehicle = findOne("vehicles", "id = {:i} && company_id = {:c}", { i: String(body.vehicleId || ""), c: companyId });
    if (!vehicle) return c.json(404, { success: false, code: "VEHICLE_NOT_FOUND", message: "Vehicle not found." });
    const rec = saveRecord("vehicle_devices", String(body.id || ""), {
      company_id: companyId, vehicle_id: String(vehicle.get("id")),
      device_type: String(body.deviceType || "IOT"), device_id: String(body.deviceId || ""),
      serial_no: String(body.serialNo || ""), imei: String(body.imei || ""), sim_no: String(body.simNo || ""),
      provider: String(body.provider || ""), installed_at: isoDate(body.installedAt), removed_at: isoDate(body.removedAt),
      active: body.active === undefined ? true : bool(body.active, true), notes: String(body.notes || "")
    });
    return c.json(200, { success: true, device: rec });
  }

  if (action === "device-archive") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const rec = findOne("vehicle_devices", "id = {:i} && company_id = {:c}", { i: String(body.id || ""), c: companyId });
    if (!rec) return c.json(404, { success: false, code: "NOT_FOUND", message: "Device not found." });
    rec.set("active", false); $app.dao().saveRecord(rec);
    return c.json(200, { success: true });
  }

  if (action === "options-list") {
    const params = { c: companyId };
    let filter = "company_id = {:c}";
    if (body.listKey) { filter += " && list_key = {:k}"; params.k = String(body.listKey); }
    if (body.activeOnly !== false) filter += " && active = true";
    const rows = $app.dao().findRecordsByFilter("master_options", filter, "sort", 1000, 0, params) || [];
    return c.json(200, { success: true, canWrite: canWrite, options: rows });
  }

  if (action === "options-upsert") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    if (!String(body.listKey || "").trim() || !String(body.value || "").trim()) return c.json(400, { success: false, code: "VALIDATION_FAILED", message: "List key and value are required." });
    const existing = body.id ? findOne("master_options", "id = {:i} && company_id = {:c}", { i: String(body.id), c: companyId })
      : findOne("master_options", "company_id = {:c} && list_key = {:k} && value = {:v}", { c: companyId, k: String(body.listKey), v: String(body.value) });
    const rec = saveRecord("master_options", existing ? existing.get("id") : "", {
      company_id: companyId, list_key: String(body.listKey).trim(), value: String(body.value).trim(),
      label: String(body.label || body.value).trim(), sort: num(body.sort, 100),
      active: body.active === undefined ? true : bool(body.active, true),
      metadata: parseJson(body.metadata, {}), is_system: existing ? Boolean(existing.get("is_system")) : false
    });
    return c.json(200, { success: true, option: rec });
  }

  if (action === "options-archive") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const rec = findOne("master_options", "id = {:i} && company_id = {:c}", { i: String(body.id || ""), c: companyId });
    if (!rec) return c.json(404, { success: false, code: "NOT_FOUND", message: "Option not found." });
    rec.set("active", false); $app.dao().saveRecord(rec);
    return c.json(200, { success: true });
  }

  if (action === "fields-list") {
    const params = { c: companyId };
    let filter = "company_id = {:c}";
    if (body.entity) { filter += " && entity = {:e}"; params.e = String(body.entity); }
    const rows = $app.dao().findRecordsByFilter("master_field_defs", filter, "sort_order", 1000, 0, params) || [];
    return c.json(200, { success: true, canWrite: canWrite, fields: rows });
  }

  if (action === "fields-upsert") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const key = String(body.fieldKey || "").trim().replace(/[^A-Za-z0-9_]/g, "_");
    if (!key || !String(body.label || "").trim()) return c.json(400, { success: false, code: "VALIDATION_FAILED", message: "Field key and label are required." });
    const existing = body.id ? findOne("master_field_defs", "id = {:i} && company_id = {:c}", { i: String(body.id), c: companyId })
      : findOne("master_field_defs", "company_id = {:c} && entity = {:e} && field_key = {:k}", { c: companyId, e: String(body.entity), k: key });
    const rec = saveRecord("master_field_defs", existing ? existing.get("id") : "", {
      company_id: companyId, entity: String(body.entity || "DEALER"),
      field_key: key, label: String(body.label).trim(), data_type: String(body.dataType || "TEXT"),
      options: parseJson(body.options, []), required: bool(body.required), unique: bool(body.uniqueField),
      default_value: String(body.defaultValue || ""), show_in_list: bool(body.showInList),
      searchable: bool(body.searchable), sort_order: num(body.sortOrder, 100),
      active: body.active === undefined ? true : bool(body.active, true), help_text: String(body.helpText || "")
    });
    return c.json(200, { success: true, field: rec });
  }

  if (action === "fields-archive") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const rec = findOne("master_field_defs", "id = {:i} && company_id = {:c}", { i: String(body.id || ""), c: companyId });
    if (!rec) return c.json(404, { success: false, code: "NOT_FOUND", message: "Field not found." });
    rec.set("active", false); $app.dao().saveRecord(rec);
    return c.json(200, { success: true });
  }

  if (action === "mappings-list") {
    const params = { c: companyId };
    let filter = "company_id = {:c}";
    if (body.entity) { filter += " && entity = {:e}"; params.e = String(body.entity); }
    const rows = $app.dao().findRecordsByFilter("master_import_profiles", filter, "name", 500, 0, params) || [];
    return c.json(200, { success: true, canWrite: canWrite, mappings: rows });
  }

  if (action === "mappings-upsert") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const rec = saveRecord("master_import_profiles", String(body.id || ""), {
      company_id: companyId, entity: String(body.entity || "DEALER"), name: String(body.name || "").trim(),
      source_type: String(body.sourceType || "XLSX"), sheet_name: String(body.sheetName || "Data"),
      header_row: num(body.headerRow, 1), mapping: parseJson(body.mapping, {}),
      key_fields: parseJson(body.keyFields, []), mode: String(body.mode || "UPSERT"),
      active: body.active === undefined ? true : bool(body.active, true),
      created_by: String(user.get("id") || "")
    });
    return c.json(200, { success: true, mapping: rec });
  }

  if (action === "geocode") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const result = geocodeAddress(body.address, body.city, body.state, body.pincode);
    if (!result.success) return c.json(422, result);
    if (body.locationId) {
      const loc = findOne("dealer_locations", "id = {:i}", { i: String(body.locationId) });
      if (!loc) return c.json(404, { success: false, code: "NOT_FOUND", message: "Location not found." });
      const dealer = findOne("dealers", "id = {:d} && company_id = {:c}", { d: String(loc.get("dealer_id") || ""), c: companyId });
      if (!dealer) return c.json(404, { success: false, code: "NOT_FOUND", message: "Dealer not found." });
      const patch = {
        latitude: result.latitude, longitude: result.longitude,
        formatted_address: result.formattedAddress, place_id: result.placeId,
        geocode_status: result.confidence >= 0.75 ? "OK" : "APPROXIMATE",
        geocode_source: result.source, geocoded_at: new Date().toISOString(),
        address_hash: hashText([body.address, body.city, body.state, body.pincode].filter(Boolean).join(", ").toLowerCase().replace(/\s+/g, " "))
      };
      Object.keys(patch).forEach((k) => loc.set(k, patch[k]));
      const searchPayload = {
        location_code: String(loc.get("location_code") || ""), name: String(loc.get("name") || ""),
        address: String(loc.get("address") || ""), city: String(loc.get("city") || ""),
        state: String(loc.get("state") || ""), pincode: String(loc.get("pincode") || ""),
        phone: String(loc.get("phone") || ""), custom_fields: parseJson(loc.get("custom_fields"), {})
      };
      loc.set("search_text", buildSearchText("DEALER_LOCATION", searchPayload));
      $app.dao().saveRecord(loc);
      return c.json(200, Object.assign({ success: true, location: loc }, result));
    }
    return c.json(200, result);
  }

  if (action === "geocode-pending") {
    if (!canWrite) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });
    const limit = Math.min(Number(body.limit || 10), 20);
    const all = $app.dao().findRecordsByFilter("dealer_locations", "geocode_status = 'PENDING'", "created", 2000, 0, {}) || [];
    let ok = 0, failed = 0;
    const results = [];
    for (const loc of all) {
      if (ok + failed >= limit) break;
      const dealer = findOne("dealers", "id = {:d} && company_id = {:c}", { d: String(loc.get("dealer_id") || ""), c: companyId });
      if (!dealer) continue;
      const result = geocodeAddress(loc.get("address"), loc.get("city"), loc.get("state"), loc.get("pincode"));
      if (!result.success) {
        failed++;
        loc.set("geocode_status", "FAILED");
        results.push({ id: loc.get("id"), status: "FAILED", message: result.message });
      } else {
        ok++;
        loc.set("latitude", result.latitude);
        loc.set("longitude", result.longitude);
        loc.set("formatted_address", result.formattedAddress);
        loc.set("place_id", result.placeId);
        loc.set("geocode_status", result.confidence >= 0.75 ? "OK" : "APPROXIMATE");
        loc.set("geocode_source", result.source);
        loc.set("geocoded_at", new Date().toISOString());
        loc.set("address_hash", hashText([loc.get("address"), loc.get("city"), loc.get("state"), loc.get("pincode")].filter(Boolean).join(", ").toLowerCase().replace(/\s+/g, " ")));
        results.push({ id: loc.get("id"), status: "OK" });
      }
      $app.dao().saveRecord(loc);
    }
    return c.json(200, { success: true, ok: ok, failed: failed, results: results });
  }

  return c.json(404, { success: false, code: "NOT_FOUND", message: "Unknown masters action." });
});

routerAdd("POST", "/api/fieldops/master-import/:action", (c) => {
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
  if (!user) return c.json(401, { success: false, code: "SESSION_INVALID", message: "Sign in again." });
  const companyId = String(user.get("company_id") || "");
  const rank = { Technician: 1, Supervisor: 2, Moderator: 3, Administrator: 4, Platform: 99 }[String(user.get("role") || "")] || 0;
  if (rank < 4) return c.json(403, { success: false, code: "FORBIDDEN", message: "Administrator role required." });

  const parseJson = (v, fallback) => {
    if (v && typeof v === "object") return v;
    try { return JSON.parse(String(v || "")); } catch (err) { return fallback; }
  };
  const bool = (v, fallback) => {
    if (v === undefined || v === null || v === "") return !!fallback;
    if (typeof v === "boolean") return v;
    const s = String(v).trim().toLowerCase();
    if (["1", "true", "yes", "y"].indexOf(s) >= 0) return true;
    if (["0", "false", "no", "n"].indexOf(s) >= 0) return false;
    return !!fallback;
  };
  const num = (v, fallback) => {
    if (v === undefined || v === null || String(v).trim() === "") return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const isoDate = (v) => {
    const s = String(v || "").trim();
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const d = new Date(s);
    return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  };
  const normalizeVin = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const normalizePlate = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const escCsv = (v) => {
    const s = String(v == null ? "" : v);
    if (s.indexOf(",") >= 0 || s.indexOf('"') >= 0 || s.indexOf("\n") >= 0) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const findOne = (collection, filter, params) => {
    const rows = $app.dao().findRecordsByFilter(collection, filter, "", 1, 0, params || {}) || [];
    return rows.length ? rows[0] : null;
  };
  const saveRecord = (collectionName, id, data) => {
    const col = $app.dao().findCollectionByNameOrId(collectionName);
    let rec = null;
    if (id) { try { rec = $app.dao().findRecordById(collectionName, String(id)); } catch (err) { rec = null; } }
    if (!rec) rec = new Record(col);
    Object.keys(data || {}).forEach((k) => { if (k !== "id") rec.set(k, data[k] === undefined ? null : data[k]); });
    $app.dao().saveRecord(rec);
    return rec;
  };
  const customDefs = (entity) => $app.dao().findRecordsByFilter(
    "master_field_defs", "company_id = {:c} && entity = {:e} && active = true", "", 500, 0,
    { c: companyId, e: entity }
  ) || [];
  const buildSearchText = (entity, payload) => {
    const keys = entity === "DEALER"
      ? ["dealer_code", "name", "legal_name", "phone", "email", "city", "state", "pincode", "contact_name"]
      : entity === "DEALER_LOCATION"
        ? ["location_code", "name", "address", "city", "state", "pincode", "phone"]
        : ["plate_no", "vin", "serial_no", "make", "model", "status", "warranty_notes"];
    const bits = [];
    for (const k of keys) if (payload[k] !== undefined && payload[k] !== null) bits.push(String(payload[k]));
    const cf = parseJson(payload.custom_fields, {}) || {};
    for (const k of Object.keys(cf)) bits.push(String(cf[k]));
    return bits.join(" ").toLowerCase();
  };
  const validateCf = (entity, customFields, errors) => {
    const cf = parseJson(customFields, {}) || {};
    for (const def of customDefs(entity)) {
      const key = String(def.get("field_key") || "");
      const value = cf[key];
      if (Boolean(def.get("required")) && (value === undefined || value === null || String(value).trim() === "")) errors.push("CF_REQUIRED:" + key);
      if (value === undefined || value === null || String(value).trim() === "") continue;
      const type = String(def.get("data_type") || "TEXT");
      if (type === "NUMBER" && !Number.isFinite(Number(value))) errors.push("CF_NUMBER:" + key);
      if (type === "DATE" && !isoDate(value)) errors.push("CF_DATE:" + key);
      if (type === "SELECT" && (parseJson(def.get("options"), []) || []).map(String).indexOf(String(value)) < 0) errors.push("CF_OPTION:" + key);
    }
    return cf;
  };
  const normalizeRow = (raw, mapping) => {
    const out = {};
    Object.keys(mapping || {}).forEach((target) => { out[target] = raw[mapping[target]]; });
    Object.keys(raw || {}).forEach((k) => { if (out[k] === undefined) out[k] = raw[k]; });
    const cf = {};
    Object.keys(out).forEach((k) => {
      if (k.indexOf("cf_") === 0) { cf[k.slice(3)] = out[k]; delete out[k]; }
    });
    const inline = parseJson(out.custom_fields, null);
    out.custom_fields = inline && typeof inline === "object" ? inline : cf;
    return out;
  };
  const findHub = (v) => {
    const s = String(v || "").trim();
    return s ? findOne("service_hubs", "company_id = {:c} && (hub_code = {:v} || name = {:v})", { c: companyId, v: s }) : null;
  };
  const findRegion = (v) => {
    const s = String(v || "").trim();
    return s ? findOne("regions", "company_id = {:c} && (region_code = {:v} || name = {:v})", { c: companyId, v: s }) : null;
  };
  const findDealer = (v) => {
    const s = String(v || "").trim();
    return s ? findOne("dealers", "company_id = {:c} && (dealer_code = {:v} || name = {:v})", { c: companyId, v: s }) : null;
  };
  const findLocation = (dealerId, v) => {
    const s = String(v || "").trim();
    return s ? findOne("dealer_locations", "dealer_id = {:d} && (location_code = {:v} || name = {:v})", { d: dealerId, v: s }) : null;
  };

  const validateRows = (entity, rows, mode) => {
    const accepted = [];
    const rejected = [];
    const seenDealer = {};
    const seenLocation = {};
    const seenVin = {};
    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i] || {};
      const row = normalizeRow(raw, body.mapping || {});
      const errors = [];
      let payload = null;
      let key = "";
      if (entity === "DEALER") {
        const code = String(row.dealer_code || "").trim();
        const name = String(row.name || "").trim();
        if (!code) errors.push("DEALER_CODE_REQUIRED");
        if (!name) errors.push("NAME_REQUIRED");
        if (!bool(row.is_b2b) && !bool(row.is_b2c)) errors.push("CATEGORY_REQUIRED");
        if (seenDealer[code]) errors.push("DUPLICATE_IN_FILE");
        seenDealer[code] = true;
        const existing = findDealer(code);
        if (mode === "CREATE_ONLY" && existing) errors.push("ALREADY_EXISTS");
        if (mode === "UPDATE_ONLY" && !existing) errors.push("NOT_FOUND");
        const cfErrors = [];
        const cf = validateCf("DEALER", row.custom_fields, cfErrors);
        for (const e of cfErrors) errors.push(e);
        const hub = findHub(row.hub_code || row.hub_id);
        const region = findRegion(row.region_code || row.region_id);
        key = code;
        payload = {
          id: existing ? existing.get("id") : "",
          dealer_code: code, name: name, legal_name: String(row.legal_name || ""),
          dealer_type: String(row.dealer_type || "AUTHORIZED"), is_b2b: bool(row.is_b2b), is_b2c: bool(row.is_b2c),
          contact_name: String(row.contact_name || ""), phone: String(row.phone || ""), email: String(row.email || ""),
          gstin: String(row.gstin || ""), pan: String(row.pan || ""), address: String(row.address || ""),
          city: String(row.city || ""), state: String(row.state || ""), pincode: String(row.pincode || ""),
          region_id: region ? String(region.get("id")) : "", hub_id: hub ? String(hub.get("id")) : "",
          sales_area: String(row.sales_area || ""), credit_limit: num(row.credit_limit, 0), credit_days: num(row.credit_days, 0),
          external_ref: String(row.external_ref || ""), notes: String(row.notes || ""), custom_fields: cf,
          active: row.active === undefined ? true : bool(row.active, true)
        };
        payload.search_text = buildSearchText("DEALER", payload);
      } else if (entity === "DEALER_LOCATION") {
        const dealer = findDealer(row.dealer_code);
        const code = String(row.location_code || "").trim();
        if (!dealer) errors.push("DEALER_NOT_FOUND");
        if (!code) errors.push("LOCATION_CODE_REQUIRED");
        const lat = num(row.latitude, null);
        const lng = num(row.longitude, null);
        const address = String(row.address || "").trim();
        if (!address && (lat === null || lng === null)) errors.push("ADDRESS_OR_COORDS_REQUIRED");
        if (lat !== null && (lat < -90 || lat > 90)) errors.push("LATITUDE_INVALID");
        if (lng !== null && (lng < -180 || lng > 180)) errors.push("LONGITUDE_INVALID");
        const dupKey = String(dealer ? dealer.get("id") : "") + "|" + code;
        if (seenLocation[dupKey]) errors.push("DUPLICATE_IN_FILE");
        seenLocation[dupKey] = true;
        const existing = dealer && code ? findLocation(String(dealer.get("id")), code) : null;
        if (mode === "CREATE_ONLY" && existing) errors.push("ALREADY_EXISTS");
        if (mode === "UPDATE_ONLY" && !existing) errors.push("NOT_FOUND");
        const cfErrors = [];
        const cf = validateCf("DEALER_LOCATION", row.custom_fields, cfErrors);
        for (const e of cfErrors) errors.push(e);
        key = (row.dealer_code || "") + "/" + code;
        payload = {
          id: existing ? existing.get("id") : "", dealer_id: dealer ? String(dealer.get("id")) : "",
          location_code: code, name: String(row.name || ""), location_type: String(row.location_type || "OTHER"),
          is_primary: bool(row.is_primary), address: address, city: String(row.city || ""),
          state: String(row.state || ""), pincode: String(row.pincode || ""),
          contact_name: String(row.contact_name || ""), phone: String(row.phone || ""),
          latitude: lat === null ? 0 : lat, longitude: lng === null ? 0 : lng,
          geocode_status: lat !== null && lng !== null ? "MANUAL" : (address ? "PENDING" : "FAILED"),
          geocode_source: lat !== null && lng !== null ? "MANUAL" : "",
          pin_verified: lat !== null && lng !== null, external_ref: String(row.external_ref || ""),
          custom_fields: cf, active: row.active === undefined ? true : bool(row.active, true)
        };
        payload.search_text = buildSearchText("DEALER_LOCATION", payload);
      } else if (entity === "VEHICLE") {
        const vin = normalizeVin(row.vin);
        const plate = normalizePlate(row.plate_no || row.plateNo);
        if (!plate) errors.push("PLATE_REQUIRED");
        if (!vin) errors.push("VIN_REQUIRED");
        if (seenVin[vin]) errors.push("DUPLICATE_IN_FILE");
        seenVin[vin] = true;
        const existing = vin ? findOne("vehicles", "company_id = {:c} && vin = {:v}", { c: companyId, v: vin }) : null;
        if (mode === "CREATE_ONLY" && existing) errors.push("ALREADY_EXISTS");
        if (mode === "UPDATE_ONLY" && !existing) errors.push("NOT_FOUND");
        const dealer = findDealer(row.dealer_code);
        const loc = dealer ? findLocation(String(dealer.get("id")), row.dealer_location_code) : null;
        const hub = findHub(row.hub_code || row.hub_id);
        const years = [num(row.battery_warranty_years, 0), num(row.motor_warranty_years, 0), num(row.charger_warranty_years, 0), num(row.controller_warranty_years, 0)];
        const saleDate = isoDate(row.sale_date);
        if (years.some((n) => n > 0) && !saleDate) errors.push("SALE_DATE_REQUIRED");
        const cfErrors = [];
        const cf = validateCf("VEHICLE", row.custom_fields, cfErrors);
        for (const e of cfErrors) errors.push(e);
        key = vin || plate;
        payload = {
          id: existing ? existing.get("id") : "", plate_no: plate, plate_raw: plate, vin: vin,
          make: String(row.make || ""), model: String(row.model || ""),
          dealer_id: dealer ? String(dealer.get("id")) : "", dealer_location_id: loc ? String(loc.get("id")) : "",
          sales_channel: String(row.sales_channel || ""), serial_no: String(row.serial_no || ""),
          hub_id: hub ? String(hub.get("id")) : "", assigned_user_id: String(row.assigned_user_id || ""),
          status: String(row.status || "Active"), sale_date: saleDate,
          warranty_start_date: isoDate(row.warranty_start_date || row.sale_date),
          current_odo_km: num(row.current_odo_km, 0),
          warranty_start_odo_km: num(row.warranty_start_odo_km, num(row.current_odo_km, 0)),
          warranty_odo_limit_km: num(row.warranty_odo_limit_km, 0),
          battery_warranty_years: years[0], motor_warranty_years: years[1],
          charger_warranty_years: years[2], controller_warranty_years: years[3],
          warranty_notes: String(row.warranty_notes || ""), external_ref: String(row.external_ref || ""),
          custom_fields: cf, active: row.active === undefined ? true : bool(row.active, true)
        };
        payload.search_text = buildSearchText("VEHICLE", payload);
      } else {
        errors.push("BAD_ENTITY");
      }
      if (errors.length) {
        rejected.push({ line: i + 1, key: key, code: errors[0], message: errors.join("; "), raw: raw });
      } else {
        accepted.push({ line: i + 1, key: key, payload: payload });
      }
    }
    return { accepted: accepted, rejected: rejected };
  };

  const writePayload = (entity, payload) => {
    const colName = entity === "DEALER" ? "dealers" : entity === "DEALER_LOCATION" ? "dealer_locations" : "vehicles";
    let rec = null;
    if (payload.id) { try { rec = $app.dao().findRecordById(colName, String(payload.id)); } catch (err) { rec = null; } }
    if (!rec) rec = new Record($app.dao().findCollectionByNameOrId(colName));
    Object.keys(payload).forEach((k) => { if (k !== "id") rec.set(k, payload[k] === undefined ? null : payload[k]); });
    if (entity !== "VEHICLE") rec.set("company_id", companyId); else rec.set("company_id", companyId);
    $app.dao().saveRecord(rec);
    return rec;
  };
  const kindOf = (entity) => "MASTER_" + entity;
  const updateBatch = (id, data) => { try { const b = $app.dao().findRecordById("import_batches", String(id)); Object.keys(data).forEach((k) => b.set(k, data[k])); $app.dao().saveRecord(b); } catch (err) { /* best effort */ } };
  const saveRows = (batchId, result) => {
    const col = $app.dao().findCollectionByNameOrId("legacy_import_rows");
    const all = result.accepted.map((r) => Object.assign({ status: "ACCEPTED" }, r)).concat(result.rejected.map((r) => Object.assign({ status: "REJECTED" }, r)));
    all.sort((a, b) => a.line - b.line);
    for (const row of all) {
      const rec = new Record(col);
      rec.set("batch_id", String(batchId));
      rec.set("line_no", row.line);
      rec.set("line_uid", String(row.key || ""));
      rec.set("status", row.status);
      rec.set("error_code", row.status === "REJECTED" ? String(row.code || "") : "");
      rec.set("message", row.status === "REJECTED" ? String(row.message || "") : "");
      rec.set("payload_json", JSON.stringify({ key: row.key, payload: row.payload || null, raw: row.raw || null }));
      $app.dao().saveRecord(rec);
    }
  };

  if (action === "template") {
    const entity = String(body.entity || "DEALER");
    const templates = {
      DEALER: "dealer_code,name,legal_name,is_b2b,is_b2c,dealer_type,contact_name,phone,email,address,city,state,pincode,region_code,hub_code,external_ref,active",
      DEALER_LOCATION: "dealer_code,location_code,name,location_type,is_primary,address,city,state,pincode,contact_name,phone,latitude,longitude,active",
      VEHICLE: "plate_no,vin,serial_no,dealer_code,dealer_location_code,sales_channel,make,model,hub_code,sale_date,current_odo_km,warranty_odo_limit_km,battery_warranty_years,motor_warranty_years,charger_warranty_years,controller_warranty_years,warranty_notes,active"
    };
    if (!templates[entity]) return c.json(400, { success: false, code: "BAD_ENTITY", message: "Unknown entity." });
    return c.json(200, { success: true, entity: entity, header: templates[entity], filename: entity.toLowerCase() + "-template.csv" });
  }

  if (action === "validate") {
    const entity = String(body.entity || "DEALER");
    const rows = body.rows || [];
    if (!Array.isArray(rows) || rows.length === 0) return c.json(400, { success: false, code: "EMPTY_ROWS", message: "No rows to validate." });
    if (rows.length > 5000) return c.json(400, { success: false, code: "TOO_MANY_ROWS", message: "Maximum 5000 rows per import." });
    const result = validateRows(entity, rows, String(body.mode || "UPSERT"));
    const batch = new Record($app.dao().findCollectionByNameOrId("import_batches"));
    batch.set("company_id", companyId);
    batch.set("kind", kindOf(entity));
    batch.set("file_name", String(body.fileName || entity.toLowerCase() + "-import"));
    batch.set("uploaded_by", String(user.get("id") || ""));
    batch.set("filters", JSON.stringify({ mode: String(body.mode || "UPSERT"), mapping: parseJson(body.mapping, {}), profileId: String(body.profileId || "") }));
    batch.set("dry_run", true);
    batch.set("row_count", rows.length);
    batch.set("accepted", result.accepted.length);
    batch.set("rejected", result.rejected.length);
    batch.set("status", "VALIDATED");
    batch.set("created", new Date().toISOString());
    $app.dao().saveRecord(batch);
    saveRows(batch.get("id"), result);
    return c.json(200, {
      success: true, dry_run: true, batchId: batch.get("id"),
      accepted: result.accepted.length, rejected: result.rejected.length,
      rows: result.rejected.map((r) => ({ line: r.line, key: r.key, code: r.code, message: r.message }))
    });
  }

  if (action === "apply") {
    const batchId = String(body.batchId || "");
    if (!batchId) return c.json(400, { success: false, code: "MISSING_BATCH", message: "batchId required." });
    const batch = findOne("import_batches", "id = {:i} && company_id = {:c}", { i: batchId, c: companyId });
    if (!batch) return c.json(404, { success: false, code: "NOT_FOUND", message: "Import batch not found." });
    const entity = String(batch.get("kind") || "").replace("MASTER_", "");
    if (["DEALER", "DEALER_LOCATION", "VEHICLE"].indexOf(entity) < 0) return c.json(400, { success: false, code: "BAD_BATCH", message: "Unsupported import batch." });
    const rows = $app.dao().findRecordsByFilter("legacy_import_rows", "batch_id = {:b}", "line_no", 10000, 0, { b: batchId }) || [];
    const rejected = [];
    let applied = 0;
    for (const r of rows) {
      if (String(r.get("status") || "") !== "ACCEPTED") {
        rejected.push({ line: r.get("line_no"), code: r.get("error_code"), message: r.get("message") });
        continue;
      }
      try {
        const data = parseJson(r.get("payload_json"), {});
        const rec = writePayload(entity, data.payload || {});
        if (entity === "VEHICLE") {
          const vin = normalizeVin(rec.get("vin"));
          if (vin) {
            const existingReg = findOne("vehicle_registry", "vin = {:v}", { v: vin });
            const reg = existingReg || new Record($app.dao().findCollectionByNameOrId("vehicle_registry"));
            reg.set("company_id", companyId);
            reg.set("vin", vin);
            reg.set("plate_no", normalizePlate(rec.get("plate_no")));
            reg.set("model", String(rec.get("model") || ""));
            reg.set("hub_id", String(rec.get("hub_id") || ""));
            reg.set("active", rec.get("active") !== false);
            $app.dao().saveRecord(reg);
          }
        }
        applied++;
      } catch (err) {
        rejected.push({ line: r.get("line_no"), code: "APPLY_FAILED", message: String(err && err.message ? err.message : err) });
      }
    }
    if (rejected.length && body.allowPartial !== true) {
      updateBatch(batchId, { status: "FAILED", dry_run: false, accepted: applied, rejected: rejected.length });
      return c.json(409, { success: false, code: "VALIDATION_FAILED", message: "Import has rejected rows. Fix and re-validate before applying.", batchId: batchId, rows: rejected });
    }
    const status = rejected.length ? "PARTIAL" : "APPLIED";
    updateBatch(batchId, { status: status, dry_run: false, accepted: applied, rejected: rejected.length });
    return c.json(200, { success: true, applied: applied, rejected: rejected.length, status: status });
  }

  if (action === "batches") {
    const rows = $app.dao().findRecordsByFilter("import_batches", "company_id = {:c}", "-created", 200, 0, { c: companyId }) || [];
    const batches = [];
    for (const b of rows) {
      const kind = String(b.get("kind") || "");
      if (kind.indexOf("MASTER_") !== 0) continue;
      batches.push({
        id: b.get("id"), file_name: b.get("file_name"), kind: kind,
        row_count: Number(b.get("row_count") || 0), accepted: Number(b.get("accepted") || 0),
        rejected: Number(b.get("rejected") || 0), status: String(b.get("status") || ""),
        dry_run: Boolean(b.get("dry_run")), created: b.get("created")
      });
    }
    return c.json(200, { success: true, batches: batches });
  }

  if (action === "report") {
    const batchId = String(body.batchId || "");
    if (!batchId) return c.json(400, { success: false, code: "MISSING_BATCH", message: "batchId required." });
    const batch = findOne("import_batches", "id = {:i} && company_id = {:c}", { i: batchId, c: companyId });
    if (!batch) return c.json(404, { success: false, code: "NOT_FOUND", message: "Import batch not found." });
    const rows = $app.dao().findRecordsByFilter("legacy_import_rows", "batch_id = {:b}", "line_no", 10000, 0, { b: batchId }) || [];
    const lines = ["line_no,line_uid,status,error_code,message,payload_json"];
    for (const r of rows) {
      lines.push([
        String(r.get("line_no") || ""), escCsv(r.get("line_uid")), escCsv(r.get("status")),
        escCsv(r.get("error_code")), escCsv(r.get("message")), escCsv(r.get("payload_json"))
      ].join(","));
    }
    return c.json(200, { success: true, csv: lines.join("\n"), filename: "import-report-" + batchId + ".csv" });
  }

  return c.json(404, { success: false, code: "NOT_FOUND", message: "Unknown master-import action." });
});

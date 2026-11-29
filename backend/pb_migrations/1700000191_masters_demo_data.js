migrate((db) => {
  const dao = new Dao(db);
  const findOne = (collection, filter, params) => {
    try {
      const rows = dao.findRecordsByFilter(collection, filter, "", 1, 0, params || {});
      return rows.length ? rows[0] : null;
    } catch (err) { return null; }
  };
  const upsert = (collection, filter, params, values) => {
    let rec = findOne(collection, filter, params);
    if (!rec) rec = new Record(dao.findCollectionByNameOrId(collection));
    Object.keys(values).forEach((key) => rec.set(key, values[key]));
    dao.saveRecord(rec);
    return rec;
  };
  const iso = (date) => new Date(date + "T00:00:00Z").toISOString();
  const search = (parts) => parts.filter(Boolean).join(" ").toLowerCase();

  const companies = dao.findRecordsByFilter("companies", "id != ''", "", 1, 0, {}) || [];
  if (!companies.length) return;
  const companyId = String(companies[0].get("id") || "");
  if (!companyId) return;

  const hubs = dao.findRecordsByFilter("service_hubs", "company_id = {:c}", "", 10, 0, { c: companyId }) || [];
  const hubId = hubs.length ? String(hubs[0].get("id") || "") : "";

  const extraOptions = [
    ["DEVICE_PROVIDER", ["Demo Telematics", "Bosch", "Continental"]],
    ["STATE", ["Maharashtra", "Delhi", "Karnataka"]]
  ];
  extraOptions.forEach((entry) => {
    const listKey = entry[0];
    entry[1].forEach((value, index) => {
      upsert("master_options",
        "company_id = {:c} && list_key = {:k} && value = {:v}",
        { c: companyId, k: listKey, v: value },
        {
          company_id: companyId, list_key: listKey, value: value, label: value,
          sort: (index + 1) * 10, active: true, is_system: false
        });
    });
  });

  const dealerSeeds = [
    {
      code: "DEMO-B2B-001", name: "Demo B2B Dealer", legalName: "Demo B2B Dealer Pvt Ltd",
      b2b: true, b2c: false, contact: "Rohan Mehta", phone: "9820000001",
      email: "b2b.demo@example.com", address: "12 Demo Industrial Estate", city: "Mumbai",
      state: "Maharashtra", pincode: "400001", gstin: "27AABCU9603R1ZM", pan: "AABCU9603R",
      custom: { region_head: "Demo West Head", service_capacity: 4 }
    },
    {
      code: "DEMO-B2C-001", name: "Demo B2C Dealer", legalName: "Demo B2C Retail",
      b2b: false, b2c: true, contact: "Anita Sharma", phone: "9820000002",
      email: "b2c.demo@example.com", address: "8 Demo Showroom Road", city: "New Delhi",
      state: "Delhi", pincode: "110001", gstin: "07AABCU9603R1ZP", pan: "AABCU9603R",
      custom: { region_head: "Demo North Head", service_capacity: 2 }
    },
    {
      code: "DEMO-BOTH-001", name: "Demo B2B+B2C Dealer", legalName: "Demo Both Motors LLP",
      b2b: true, b2c: true, contact: "Karthik Rao", phone: "9820000003",
      email: "both.demo@example.com", address: "21 Demo Auto Park", city: "Bengaluru",
      state: "Karnataka", pincode: "560001", gstin: "29AABCU9603R1ZQ", pan: "AABCU9603R",
      custom: { region_head: "Demo South Head", service_capacity: 6 }
    }
  ];

  const dealerIds = {};
  dealerSeeds.forEach((seed) => {
    const rec = upsert("dealers",
      "company_id = {:c} && dealer_code = {:v}",
      { c: companyId, v: seed.code },
      {
        company_id: companyId, dealer_code: seed.code, name: seed.name,
        type: "AUTHORIZED", dealer_type: "AUTHORIZED", legal_name: seed.legalName,
        is_b2b: seed.b2b, is_b2c: seed.b2c, contact_name: seed.contact,
        contact: seed.contact, phone: seed.phone, email: seed.email,
        address: seed.address, city: seed.city, state: seed.state, pincode: seed.pincode,
        gstin: seed.gstin, pan: seed.pan, hub_id: hubId, active: true,
        external_ref: "SEED-" + seed.code, notes: "DEMO master-data verification dealer.",
        custom_fields: seed.custom,
        search_text: search([seed.code, seed.name, seed.legalName, seed.contact, seed.city, seed.state, seed.phone])
      });
    dealerIds[seed.code] = String(rec.get("id") || "");
  });

  const locationSeeds = [
    { dealer: "DEMO-B2B-001", code: "DEMO-LOC-B2B-P", name: "Demo B2B Primary", type: "SALES", primary: true, address: "12 Demo Industrial Estate, Mumbai", city: "Mumbai", state: "Maharashtra", pincode: "400001", lat: 19.076, lng: 72.8777, custom: { bay_count: 4 } },
    { dealer: "DEMO-B2B-001", code: "DEMO-LOC-B2B-B", name: "Demo B2B Service Branch", type: "SERVICE", primary: false, address: "5 Demo Service Lane, Pune", city: "Pune", state: "Maharashtra", pincode: "411001", lat: 18.5204, lng: 73.8567, custom: { bay_count: 2 } },
    { dealer: "DEMO-B2C-001", code: "DEMO-LOC-B2C-P", name: "Demo B2C Showroom", type: "SALES", primary: true, address: "8 Demo Showroom Road, New Delhi", city: "New Delhi", state: "Delhi", pincode: "110001", lat: 28.6139, lng: 77.209, custom: { bay_count: 2 } },
    { dealer: "DEMO-BOTH-001", code: "DEMO-LOC-BOTH-P", name: "Demo Both Operations Hub", type: "OPERATIONS", primary: true, address: "21 Demo Auto Park, Bengaluru", city: "Bengaluru", state: "Karnataka", pincode: "560001", lat: 12.9716, lng: 77.5946, custom: { bay_count: 6 } }
  ];

  const locationIds = {};
  locationSeeds.forEach((seed) => {
    const dealerId = dealerIds[seed.dealer] || "";
    const rec = upsert("dealer_locations",
      "dealer_id = {:d} && location_code = {:v}",
      { d: dealerId, v: seed.code },
      {
        dealer_id: dealerId, location_code: seed.code, name: seed.name,
        location_type: seed.type, is_primary: seed.primary, address: seed.address,
        city: seed.city, state: seed.state, pincode: seed.pincode,
        hub_id: hubId, latitude: seed.lat, longitude: seed.lng, active: true,
        geocode_status: "MANUAL", geocode_source: "MANUAL",
        formatted_address: seed.address, geocoded_at: iso("2026-11-29"),
        address_hash: "demo-" + seed.code.toLowerCase(), pin_verified: true,
        external_ref: "SEED-" + seed.code,
        custom_fields: seed.custom,
        search_text: search([seed.code, seed.name, seed.address, seed.city, seed.state, seed.pincode])
      });
    locationIds[seed.code] = String(rec.get("id") || "");
  });

  const vehicleSeeds = [
    {
      plate: "DEMO-EV-001", vin: "MASTERDEMOVIN000001", serial: "DEMOSER000001",
      dealer: "DEMO-B2B-001", location: "DEMO-LOC-B2B-P", make: "Tata", model: "Nexon EV",
      channel: "B2B", sale: "2026-01-15", odo: 12000, limit: 100000,
      battery: 8, motor: 8, charger: 3, controller: 5
    },
    {
      plate: "DEMO-EV-002", vin: "MASTERDEMOVIN000002", serial: "DEMOSER000002",
      dealer: "DEMO-B2C-001", location: "DEMO-LOC-B2C-P", make: "Mahindra", model: "BE 6",
      channel: "B2C", sale: "2026-02-10", odo: 6400, limit: 120000,
      battery: 8, motor: 8, charger: 3, controller: 6
    },
    {
      plate: "DEMO-EV-003", vin: "MASTERDEMOVIN000003", serial: "DEMOSER000003",
      dealer: "DEMO-BOTH-001", location: "DEMO-LOC-BOTH-P", make: "BYD", model: "eMax 7",
      channel: "B2B", sale: "2026-03-05", odo: 18900, limit: 150000,
      battery: 8, motor: 8, charger: 3, controller: 6
    }
  ];

  vehicleSeeds.forEach((seed) => {
    const dealerId = dealerIds[seed.dealer] || "";
    const locationId = locationIds[seed.location] || "";
    upsert("vehicles", "vin = {:v}", { v: seed.vin }, {
      company_id: companyId, plate_no: seed.plate, plate_raw: seed.plate,
      vin: seed.vin, serial_no: seed.serial, make: seed.make, model: seed.model,
      dealer_id: dealerId, dealer_location_id: locationId, sales_channel: seed.channel,
      hub_id: hubId, status: "Active", active: true,
      sale_date: iso(seed.sale), warranty_start_date: iso(seed.sale),
      current_odo_km: seed.odo, warranty_start_odo_km: seed.odo,
      warranty_odo_limit_km: seed.limit,
      battery_warranty_years: seed.battery, motor_warranty_years: seed.motor,
      charger_warranty_years: seed.charger, controller_warranty_years: seed.controller,
      warranty_notes: "DEMO warranty verification record.",
      external_ref: "SEED-" + seed.vin,
      custom_fields: { battery_chem: "LFP" },
      search_text: search([seed.plate, seed.vin, seed.serial, seed.make, seed.model, seed.channel])
    });

    upsert("vehicle_registry", "vin = {:v}", { v: seed.vin }, {
      company_id: companyId, vin: seed.vin, plate_no: seed.plate,
      model: seed.model, hub_id: hubId, active: true
    });
  });

  const deviceSeeds = [
    { vehicle: "MASTERDEMOVIN000001", device: "IOT-DEMO-001", serial: "IOTSER000001", imei: "900000000000001", sim: "900100000000001", provider: "Demo Telematics" },
    { vehicle: "MASTERDEMOVIN000002", device: "IOT-DEMO-002", serial: "IOTSER000002", imei: "900000000000002", sim: "900100000000002", provider: "Demo Telematics" },
    { vehicle: "MASTERDEMOVIN000003", device: "IOT-DEMO-003", serial: "IOTSER000003", imei: "900000000000003", sim: "900100000000003", provider: "Demo Telematics" }
  ];

  deviceSeeds.forEach((seed) => {
    const vehicle = findOne("vehicles", "vin = {:v}", { v: seed.vehicle });
    if (!vehicle) return;
    upsert("vehicle_devices", "company_id = {:c} && device_id = {:v}",
      { c: companyId, v: seed.device },
      {
        company_id: companyId, vehicle_id: String(vehicle.get("id") || ""),
        device_type: "IOT", device_id: seed.device, serial_no: seed.serial,
        imei: seed.imei, sim_no: seed.sim, provider: seed.provider,
        installed_at: iso("2026-03-10"), active: true,
        notes: "DEMO IoT device verification record."
      });
  });

  return;
}, (db) => {});

import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { call } from '../api.js';
import { Btn, Card, Empty, Field, Modal, PageHeader, Spinner, Table, Tabs, useAsync, useToast } from '../components.jsx';
import { DealerDrilldownModal } from '../components/DealerDrilldownModal.jsx';

const ENTITIES = ['DEALER', 'DEALER_LOCATION', 'VEHICLE', 'CAPA', 'REPAIR', 'REPAIR_ASSET', 'REPAIR_MOVEMENT', 'CUSTODY'];
const OPTION_LISTS = ['DEALER_TYPE', 'LOCATION_TYPE', 'SALES_CHANNEL', 'DEVICE_TYPE', 'DEVICE_PROVIDER', 'STATE'];

function asBool(value) {
  return value === true || value === 'true' || value === 1 || value === '1' || value === 'yes';
}

function asJson(value, fallback) {
  if (value && typeof value === 'object') return value;
  if (!value) return fallback;
  try { return JSON.parse(String(value)); } catch (_) { return fallback; }
}

function category(row) {
  const b2b = asBool(row && row.is_b2b);
  const b2c = asBool(row && row.is_b2c);
  if (b2b && b2c) return 'BOTH';
  if (b2b) return 'B2B';
  if (b2c) return 'B2C';
  return '—';
}

function categoryColor(row) {
  const c = category(row);
  if (c === 'B2B') return '#2563eb';
  if (c === 'B2C') return '#16a34a';
  if (c === 'BOTH') return '#7c3aed';
  return '#6b7280';
}

function activeBadge(active) {
  return active === false
    ? <span className="badge warn">INACTIVE</span>
    : <span className="badge ok">ACTIVE</span>;
}

function downloadCsv(csv, filename) {
  const blob = new Blob([csv || ''], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'report.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function Masters() {
  const toast = useToast();
  const [tab, setTab] = useState('dealers');
  const [draft, setDraft] = useState(null);
  const org = useAsync(() => call('mastersList', {}), []);
  const dealers = useAsync(() => call('masterDealerList', {}), []);
  const locations = useAsync(() => call('masterLocationList', {}), []);
  const vehicles = useAsync(() => call('masterVehicleList', {}), []);
  const devices = useAsync(() => call('masterDeviceList', {}), []);
  const canEdit = org.data && org.data.canEdit !== false;
  const orgData = org.data || {};

  function reloadAll() {
    dealers.reload();
    locations.reload();
    vehicles.reload();
    devices.reload();
  }

  async function archive(kind, id) {
    try {
      const action = kind === 'dealer' ? 'masterDealerArchive'
        : kind === 'vehicle' ? 'masterVehicleArchive' : 'masterDeviceArchive';
      await call(action, { id });
      toast.push('Record archived.', 'ok');
      reloadAll();
    } catch (err) {
      toast.push(err.message || 'Archive failed.', 'bad');
    }
  }

  const tabs = [
    { id: 'dealers', label: 'Dealers', count: (dealers.data && dealers.data.dealers || []).length },
    { id: 'locations', label: 'Locations', count: (locations.data && locations.data.locations || []).length },
    { id: 'map', label: 'Dealer map' },
    { id: 'vehicles', label: 'Vehicles', count: (vehicles.data && vehicles.data.vehicles || []).length },
    { id: 'devices', label: 'IoT devices', count: (devices.data && devices.data.devices || []).length },
    { id: 'config', label: 'Columns & options' },
    { id: 'import', label: 'XLSX import' },
    { id: 'org', label: 'Region / hub' }
  ];

  const busy = org.loading || dealers.loading || locations.loading || vehicles.loading || devices.loading;
  const error = org.error || dealers.error || locations.error || vehicles.error || devices.error;

  return (
    <>
      <PageHeader title="Masters"
        subtitle="Dealers, dealer locations, vehicles, IoT devices, custom columns and bulk XLSX imports."
        actions={canEdit ? <span className="badge primary">Administrator edit enabled</span> : <span className="badge warn">Read-only</span>} />
      {busy ? <Spinner label="Loading masters…" /> : null}
      {error ? <div className="hint-banner">{error.message}</div> : null}
      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      {tab === 'dealers' ? <DealersPanel
        rows={(dealers.data && dealers.data.dealers) || []}
        canEdit={canEdit}
        onAdd={() => setDraft({ kind: 'dealer' })}
        onEdit={(row) => setDraft({ kind: 'dealer', row })}
        onArchive={(row) => archive('dealer', row.id)}
      /> : null}
      {tab === 'locations' ? <LocationsPanel
        rows={(locations.data && locations.data.locations) || []}
        dealers={(dealers.data && dealers.data.dealers) || []}
        canEdit={canEdit}
        onAdd={() => setDraft({ kind: 'location' })}
        onEdit={(row) => setDraft({ kind: 'location', row })}
        onArchive={(row) => archive('dealer', row.id)}
      /> : null}
      {tab === 'map' ? <DealerMap /> : null}
      {tab === 'vehicles' ? <VehiclesPanel
        rows={(vehicles.data && vehicles.data.vehicles) || []}
        dealers={(dealers.data && dealers.data.dealers) || []}
        locations={(locations.data && locations.data.locations) || []}
        canEdit={canEdit}
        onAdd={() => setDraft({ kind: 'vehicle' })}
        onEdit={(row) => setDraft({ kind: 'vehicle', row })}
        onArchive={(row) => archive('vehicle', row.id)}
      /> : null}
      {tab === 'devices' ? <DevicesPanel
        rows={(devices.data && devices.data.devices) || []}
        vehicles={(vehicles.data && vehicles.data.vehicles) || []}
        canEdit={canEdit}
        onAdd={() => setDraft({ kind: 'device' })}
        onEdit={(row) => setDraft({ kind: 'device', row })}
        onArchive={(row) => archive('device', row.id)}
      /> : null}
      {tab === 'config' ? <ConfigPanel canEdit={canEdit} /> : null}
      {tab === 'import' ? <ImportPanel canEdit={canEdit} onChange={reloadAll} /> : null}
      {tab === 'org' ? <OrgPanel org={orgData} canEdit={canEdit} onChange={() => { org.reload(); reloadAll(); }} /> : null}

      {draft && draft.kind === 'dealer' ? <DealerModal draft={draft} org={orgData} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); reloadAll(); }} /> : null}
      {draft && draft.kind === 'location' ? <LocationModal draft={draft} dealers={(dealers.data && dealers.data.dealers) || []} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); reloadAll(); }} /> : null}
      {draft && draft.kind === 'vehicle' ? <VehicleModal draft={draft} dealers={(dealers.data && dealers.data.dealers) || []} locations={(locations.data && locations.data.locations) || []} org={orgData} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); reloadAll(); }} /> : null}
      {draft && draft.kind === 'device' ? <DeviceModal draft={draft} vehicles={(vehicles.data && vehicles.data.vehicles) || []} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); reloadAll(); }} /> : null}
    </>
  );
}

function DealersPanel({ rows, canEdit, onAdd, onEdit, onArchive }) {
  const [query, setQuery] = useState('');
  const [drill, setDrill] = useState(null);
  const filtered = rows.filter((d) => {
    const q = query.trim().toLowerCase();
    return !q || [d.dealer_code, d.name, d.legal_name, d.state, d.city, d.phone, d.search_text]
      .some((v) => String(v || '').toLowerCase().includes(q));
  });
  return (
    <Card title="Dealers" subtitle="B2B and B2C flags are independent; at least one is required."
      actions={<div className="row"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dealers…" />{canEdit ? <Btn size="sm" onClick={onAdd}>Add dealer</Btn> : null}</div>}>
      <Table rowKey={(r) => r.id} empty="No dealers yet."
        columns={[
          { key: 'dealer_code', label: 'Code', render: (r) => <span className="mono">{r.dealer_code || '—'}</span> },
          { key: 'name', label: 'Dealer', render: (r) => <><strong>{r.name || '—'}</strong><div className="muted small">{r.legal_name || ''}</div></> },
          { key: 'category', label: 'Category', render: (r) => <span className={`badge ${category(r) === 'BOTH' ? 'primary' : category(r) === 'B2B' ? '' : 'ok'}`}>{category(r)}</span> },
          { key: 'contact', label: 'Contact', render: (r) => <>{r.contact_name || '—'}<div className="muted small">{r.phone || ''}</div></> },
          { key: 'location', label: 'Location', render: (r) => <>{r.city || '—'}<div className="muted small">{r.state || ''} {r.pincode || ''}</div></> },
          { key: 'active', label: 'Status', render: (r) => activeBadge(r.active !== false) },
          { key: 'actions', label: '', render: (r) => <div className="row"><Btn size="sm" variant="ghost" onClick={() => setDrill(r)}>Transactions</Btn>{canEdit ? <Btn size="sm" variant="ghost" onClick={() => onEdit(r)}>Edit</Btn> : null}{canEdit ? <Btn size="sm" variant="ghost" onClick={() => onArchive(r)}>Archive</Btn> : null}</div> }
        ]}
        rows={filtered} />
      {drill ? <DealerDrilldownModal dealer={drill} onClose={() => setDrill(null)} onViewCapa={() => { window.location.hash = '#capa'; setDrill(null); }} /> : null}
    </Card>
  );
}

function DealerModal({ draft, org, onClose, onSaved }) {
  const toast = useToast();
  const r = draft.row || {};
  const [form, setForm] = useState({
    dealerCode: r.dealer_code || '', name: r.name || '', legalName: r.legal_name || '',
    dealerType: r.dealer_type || 'AUTHORIZED', isB2B: asBool(r.is_b2b), isB2C: asBool(r.is_b2c),
    contactName: r.contact_name || '', phone: r.phone || '', email: r.email || '',
    address: r.address || '', city: r.city || '', state: r.state || '', pincode: r.pincode || '',
    gstin: r.gstin || '', pan: r.pan || '', region: r.region_id || '', hubId: r.hub_id || '',
    salesArea: r.sales_area || '', creditLimit: r.credit_limit || 0, creditDays: r.credit_days || 0,
    externalRef: r.external_ref || '', notes: r.notes || '',
    customFields: JSON.stringify(asJson(r.custom_fields, {}), null, 2), active: r.active !== false
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setCheck = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }));

  async function save() {
    if (!form.dealerCode.trim() || !form.name.trim()) { setMsg('Dealer code and name are required.'); return; }
    if (!form.isB2B && !form.isB2C) { setMsg('Select B2B, B2C or both.'); return; }
    setBusy(true); setMsg('');
    try {
      await call('masterDealerUpsert', {
        id: r.id || undefined, dealerCode: form.dealerCode.trim(), name: form.name.trim(),
        legalName: form.legalName, dealerType: form.dealerType, isB2B: form.isB2B, isB2C: form.isB2C,
        contactName: form.contactName, phone: form.phone, email: form.email,
        address: form.address, city: form.city, state: form.state, pincode: form.pincode,
        gstin: form.gstin, pan: form.pan, regionCode: form.region, hubId: form.hubId,
        salesArea: form.salesArea, creditLimit: form.creditLimit, creditDays: form.creditDays,
        externalRef: form.externalRef, notes: form.notes,
        customFields: JSON.stringify(asJson(form.customFields, {})), active: form.active
      });
      toast.push('Dealer saved.', 'ok');
      onSaved();
    } catch (err) {
      setMsg(err.message || 'Save failed.');
      setBusy(false);
    }
  }

  return (
    <Modal open wide title={r.id ? 'Edit dealer' : 'New dealer'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn></>}>
      <div className="form-grid">
        <Field label="Dealer code *"><input value={form.dealerCode} onChange={set('dealerCode')} /></Field>
        <Field label="Dealer name *"><input value={form.name} onChange={set('name')} /></Field>
        <Field label="Legal name"><input value={form.legalName} onChange={set('legalName')} /></Field>
        <Field label="Dealer type"><input value={form.dealerType} onChange={set('dealerType')} /></Field>
        <Field label="Region"><select value={form.region} onChange={set('region')}><option value="">— none —</option>{(org.regions || []).map((x) => <option key={x.id || x.name} value={x.name}>{x.name}</option>)}</select></Field>
        <Field label="Hub"><select value={form.hubId} onChange={set('hubId')}><option value="">— none —</option>{(org.hubs || []).map((x) => <option key={x.id || x.hubId} value={x.hubId || x.id}>{x.name}</option>)}</select></Field>
        <Field label="Contact"><input value={form.contactName} onChange={set('contactName')} /></Field>
        <Field label="Phone"><input value={form.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><input value={form.email} onChange={set('email')} /></Field>
        <Field label="Sales area"><input value={form.salesArea} onChange={set('salesArea')} /></Field>
        <Field label="Address"><input value={form.address} onChange={set('address')} /></Field>
        <Field label="City"><input value={form.city} onChange={set('city')} /></Field>
        <Field label="State"><input value={form.state} onChange={set('state')} /></Field>
        <Field label="PIN code"><input value={form.pincode} onChange={set('pincode')} /></Field>
        <Field label="GSTIN"><input value={form.gstin} onChange={set('gstin')} /></Field>
        <Field label="PAN"><input value={form.pan} onChange={set('pan')} /></Field>
        <Field label="Credit limit"><input type="number" value={form.creditLimit} onChange={set('creditLimit')} /></Field>
        <Field label="Credit days"><input type="number" value={form.creditDays} onChange={set('creditDays')} /></Field>
        <Field label="External ref"><input value={form.externalRef} onChange={set('externalRef')} /></Field>
      </div>
      <div className="row" style={{ marginTop: 10, gap: 18 }}>
        <label><input type="checkbox" checked={form.isB2B} onChange={setCheck('isB2B')} style={{ width: 'auto', marginRight: 6 }} /> B2B</label>
        <label><input type="checkbox" checked={form.isB2C} onChange={setCheck('isB2C')} style={{ width: 'auto', marginRight: 6 }} /> B2C</label>
        <label><input type="checkbox" checked={form.active} onChange={setCheck('active')} style={{ width: 'auto', marginRight: 6 }} /> Active</label>
      </div>
      <div style={{ marginTop: 10 }}>
        <Field label="Notes"><textarea value={form.notes} onChange={set('notes')} rows={2} /></Field>
        <Field label="Custom fields (JSON)" hint="Keys must match active column definitions for DEALER">
          <textarea value={form.customFields} onChange={set('customFields')} rows={4} />
        </Field>
      </div>
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

function LocationsPanel({ rows, dealers, canEdit, onAdd, onEdit, onArchive }) {
  const [query, setQuery] = useState('');
  const filtered = rows.filter((r) => {
    const q = query.trim().toLowerCase();
    return !q || [r.dealer_name, r.dealer_code, r.name, r.location_code, r.city, r.state, r.address]
      .some((v) => String(v || '').toLowerCase().includes(q));
  });
  return (
    <Card title="Dealer locations" subtitle="Primary sites and branch/operation addresses. Multiple addresses per dealer are supported."
      actions={<div className="row"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search locations…" />{canEdit ? <Btn size="sm" onClick={onAdd}>Add location</Btn> : null}</div>}>
      <Table rowKey={(r) => r.id} empty="No dealer locations yet."
        columns={[
          { key: 'dealer', label: 'Dealer', render: (r) => <>{r.dealer_name || '—'}<div className="muted small mono">{r.dealer_code || ''}</div></> },
          { key: 'location', label: 'Location', render: (r) => <>{r.name || '—'}<div className="muted small mono">{r.location_code || ''}</div></> },
          { key: 'type', label: 'Type', render: (r) => <span className="badge primary">{r.location_type || 'OTHER'}</span> },
          { key: 'primary', label: 'Primary', render: (r) => asBool(r.is_primary) ? <span className="badge ok">YES</span> : '—' },
          { key: 'address', label: 'Address', render: (r) => <>{r.address || '—'}<div className="muted small">{[r.city, r.state, r.pincode].filter(Boolean).join(', ')}</div></> },
          { key: 'coords', label: 'Coordinates', render: (r) => r.latitude && r.longitude ? <span className="mono small">{Number(r.latitude).toFixed(4)}, {Number(r.longitude).toFixed(4)}</span> : <span className="badge warn">NOT GEOCODED</span> },
          { key: 'actions', label: '', render: (r) => canEdit ? <div className="row"><Btn size="sm" variant="ghost" onClick={() => onEdit(r)}>Edit</Btn><Btn size="sm" variant="ghost" onClick={() => onArchive(r)}>Archive</Btn></div> : '—' }
        ]}
        rows={filtered} />
      {!dealers.length ? <div className="hint-banner">Add a dealer before creating locations.</div> : null}
    </Card>
  );
}

function LocationModal({ draft, dealers, onClose, onSaved }) {
  const toast = useToast();
  const r = draft.row || {};
  const [form, setForm] = useState({
    dealerCode: r.dealer_code || '', locationCode: r.location_code || '', name: r.name || '',
    locationType: r.location_type || 'PRIMARY', isPrimary: asBool(r.is_primary),
    address: r.address || '', city: r.city || '', state: r.state || '', pincode: r.pincode || '',
    contactName: r.contact_name || '', phone: r.phone || '',
    latitude: r.latitude || '', longitude: r.longitude || '',
    customFields: JSON.stringify(asJson(r.custom_fields, {}), null, 2), active: r.active !== false
  });
  const [busy, setBusy] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setCheck = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }));

  async function geocode() {
    setGeocoding(true); setMsg('');
    try {
      const res = await call('masterGeocode', { address: form.address, city: form.city, state: form.state, pincode: form.pincode, locationId: r.id || '' });
      if (res.lat && res.lng) {
        setForm((f) => ({ ...f, latitude: res.lat, longitude: res.lng }));
        toast.push(`Geocoded via ${res.source || 'provider'}.`, 'ok');
      } else setMsg('No coordinates found for this address.');
    } catch (err) {
      setMsg(err.message || 'Geocoding failed.');
    } finally { setGeocoding(false); }
  }

  async function save() {
    if (!form.dealerCode || !form.name.trim()) { setMsg('Dealer and location name are required.'); return; }
    setBusy(true); setMsg('');
    try {
      await call('masterLocationUpsert', {
        id: r.id || undefined, dealerCode: form.dealerCode, locationCode: form.locationCode,
        name: form.name.trim(), locationType: form.locationType, isPrimary: form.isPrimary,
        address: form.address, city: form.city, state: form.state, pincode: form.pincode,
        contactName: form.contactName, phone: form.phone,
        latitude: form.latitude, longitude: form.longitude,
        customFields: JSON.stringify(asJson(form.customFields, {})), active: form.active
      });
      toast.push('Location saved.', 'ok');
      onSaved();
    } catch (err) {
      setMsg(err.message || 'Save failed.');
      setBusy(false);
    }
  }

  return (
    <Modal open wide title={r.id ? 'Edit dealer location' : 'New dealer location'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn></>}>
      <div className="form-grid">
        <Field label="Dealer *"><select value={form.dealerCode} onChange={set('dealerCode')}><option value="">— dealer —</option>{dealers.map((d) => <option key={d.id} value={d.dealer_code}>{d.name} ({d.dealer_code})</option>)}</select></Field>
        <Field label="Location code"><input value={form.locationCode} onChange={set('locationCode')} placeholder="Auto-generated if blank" /></Field>
        <Field label="Location name *"><input value={form.name} onChange={set('name')} /></Field>
        <Field label="Location type"><input value={form.locationType} onChange={set('locationType')} placeholder="PRIMARY / BRANCH / OPERATIONS" /></Field>
        <Field label="Address"><input value={form.address} onChange={set('address')} /></Field>
        <Field label="City"><input value={form.city} onChange={set('city')} /></Field>
        <Field label="State"><input value={form.state} onChange={set('state')} /></Field>
        <Field label="PIN code"><input value={form.pincode} onChange={set('pincode')} /></Field>
        <Field label="Contact"><input value={form.contactName} onChange={set('contactName')} /></Field>
        <Field label="Phone"><input value={form.phone} onChange={set('phone')} /></Field>
        <Field label="Latitude"><input value={form.latitude} onChange={set('latitude')} /></Field>
        <Field label="Longitude"><input value={form.longitude} onChange={set('longitude')} /></Field>
        <Field label="Custom fields (JSON)"><textarea value={form.customFields} onChange={set('customFields')} rows={3} /></Field>
      </div>
      <div className="row" style={{ marginTop: 10, gap: 18 }}>
        <label><input type="checkbox" checked={form.isPrimary} onChange={setCheck('isPrimary')} style={{ width: 'auto', marginRight: 6 }} /> Primary location</label>
        <label><input type="checkbox" checked={form.active} onChange={setCheck('active')} style={{ width: 'auto', marginRight: 6 }} /> Active</label>
        <Btn variant="ghost" onClick={geocode} disabled={geocoding}>{geocoding ? 'Locating…' : 'Geocode address'}</Btn>
      </div>
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

function DealersForMap({ rows }) {
  const byId = {};
  rows.forEach((d) => { byId[d.id] = d; });
  return byId;
}

function dealerIcon(dealer, primary) {
  const color = categoryColor(dealer);
  const symbol = primary ? '★' : '●';
  const size = primary ? 26 : 16;
  return L.divIcon({
    className: '',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:${primary ? '9px' : '50%'};background:${color};color:#fff;font:${primary ? 15 : 12}px/1 Arial;border:2px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,.45)">${symbol}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

function DealerMap() {
  const holder = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const [state, setState] = useState('');
  const dealers = useAsync(() => call('masterDealerList', {}), []);
  const locations = useAsync(() => call('masterLocationList', {}), []);
  const dealerRows = (dealers.data && dealers.data.dealers) || [];
  const stateOptions = useMemo(() => Array.from(new Set(((locations.data && locations.data.locations) || [])
    .map((l) => l.state).filter(Boolean))).sort(), [locations.data]);
  const locationRows = ((locations.data && locations.data.locations) || []).filter((l) => !state || l.state === state);
  const byId = DealersForMap({ rows: dealerRows });

  useEffect(() => {
    if (!holder.current || mapRef.current) return undefined;
    const map = L.map(holder.current, { zoomControl: true, attributionControl: true }).setView([20.5937, 78.9629], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    const bounds = [];
    locationRows.forEach((loc) => {
      const lat = Number(loc.latitude), lng = Number(loc.longitude);
      if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return;
      const dealer = byId[loc.dealer_id] || {};
      const primary = asBool(loc.is_primary) || String(loc.location_type || '').toUpperCase() === 'PRIMARY';
      L.marker([lat, lng], { icon: dealerIcon(dealer, primary) }).addTo(layer).bindPopup(
        `<strong>${dealer.name || loc.dealer_name || 'Dealer'}</strong><br>` +
        `${loc.name || 'Location'} · ${loc.location_type || 'SITE'}<br>` +
        `${category(dealer)} · ${primary ? 'PRIMARY' : 'BRANCH'}<br>` +
        `${[loc.address, loc.city, loc.state, loc.pincode].filter(Boolean).join(', ')}`
      );
      bounds.push([lat, lng]);
    });
    if (bounds.length && mapRef.current) mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  }, [locations.data, dealers.data, state]);

  return (
    <Card title="Dealer map" subtitle="Colour = dealer category (B2B blue, B2C green, BOTH purple, inactive grey). Shape = site type (★ primary, ● branch)."
      actions={<div className="row"><select value={state} onChange={(e) => setState(e.target.value)}><option value="">All states</option>{stateOptions.map((s) => <option key={s} value={s}>{s}</option>)}</select><span className="muted small">{locationRows.length} location(s)</span></div>}>
      {dealers.loading || locations.loading ? <Spinner label="Loading dealer map…" /> : null}
      <div ref={holder} style={{ height: 520, borderRadius: 12, border: '1px solid var(--line)' }} />
      <div className="row" style={{ marginTop: 10, gap: 16 }}>
        <span className="muted small">Legend:</span>
        <span className="small"><span style={{ color: '#2563eb' }}>★ ●</span> B2B</span>
        <span className="small"><span style={{ color: '#16a34a' }}>★ ●</span> B2C</span>
        <span className="small"><span style={{ color: '#7c3aed' }}>★ ●</span> BOTH</span>
        <span className="small"><span style={{ color: '#6b7280' }}>★ ●</span> INACTIVE</span>
      </div>
    </Card>
  );
}

function VehiclesPanel({ rows, dealers, locations, canEdit, onAdd, onEdit, onArchive }) {
  const [query, setQuery] = useState('');
  const filtered = rows.filter((v) => {
    const q = query.trim().toLowerCase();
    return !q || [v.plate_no, v.vin, v.make, v.model, v.serial_no, v.dealer_name, v.search_text]
      .some((x) => String(x || '').toLowerCase().includes(q));
  });
  return (
    <Card title="Vehicle master" subtitle="VIN is unique across the company; sale date is required when warranty years are set."
      actions={<div className="row"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search plate / VIN / dealer…" />{canEdit ? <Btn size="sm" onClick={onAdd}>Add vehicle</Btn> : null}</div>}>
      <Table rowKey={(r) => r.id} empty="No vehicles yet."
        columns={[
          { key: 'plate_no', label: 'Plate', render: (r) => <span className="mono">{r.plate_no || '—'}</span> },
          { key: 'vin', label: 'VIN', render: (r) => <span className="mono small">{r.vin || '—'}</span> },
          { key: 'model', label: 'Vehicle', render: (r) => <><strong>{[r.make, r.model].filter(Boolean).join(' ') || '—'}</strong><div className="muted small">S/N {r.serial_no || '—'}</div></> },
          { key: 'dealer', label: 'Dealer', render: (r) => r.dealer_name || '—' },
          { key: 'sale', label: 'Sale', render: (r) => <>{r.sale_date || '—'}<div className="muted small">{r.sales_channel || ''}</div></> },
          { key: 'warranty', label: 'Warranty', render: (r) => <div className="small">{r.warranty_odo_limit_km ? `${Number(r.warranty_odo_limit_km).toLocaleString()} km` : '—'}<div className="muted small">B {r.battery_warranty_years || 0} · M {r.motor_warranty_years || 0} · C {r.charger_warranty_years || 0} · Ctrl {r.controller_warranty_years || 0}</div></div> },
          { key: 'active', label: 'Status', render: (r) => activeBadge(r.active !== false) },
          { key: 'actions', label: '', render: (r) => canEdit ? <div className="row"><Btn size="sm" variant="ghost" onClick={() => onEdit(r)}>Edit</Btn><Btn size="sm" variant="ghost" onClick={() => onArchive(r)}>Archive</Btn></div> : '—' }
        ]}
        rows={filtered} />
      {!dealers.length ? <div className="hint-banner">Dealers should be created before assigning vehicles.</div> : null}
    </Card>
  );
}

function VehicleModal({ draft, dealers, locations, org, onClose, onSaved }) {
  const toast = useToast();
  const r = draft.row || {};
  const [form, setForm] = useState({
    plateNo: r.plate_no || '', vin: r.vin || '', serialNo: r.serial_no || '',
    dealerCode: r.dealer_id ? (dealers.find((d) => d.id === r.dealer_id) || {}).dealer_code || '' : '',
    dealerLocationCode: r.dealer_location_id ? (locations.find((l) => l.id === r.dealer_location_id) || {}).location_code || '' : '',
    make: r.make || '', model: r.model || '', salesChannel: r.sales_channel || '',
    hubId: r.hub_id || '', saleDate: r.sale_date || '', currentOdoKm: r.current_odo_km || 0,
    warrantyOdoLimitKm: r.warranty_odo_limit_km || 0,
    batteryWarrantyYears: r.battery_warranty_years || 0, motorWarrantyYears: r.motor_warranty_years || 0,
    chargerWarrantyYears: r.charger_warranty_years || 0, controllerWarrantyYears: r.controller_warranty_years || 0,
    warrantyNotes: r.warranty_notes || '', status: r.status || 'Active',
    customFields: JSON.stringify(asJson(r.custom_fields, {}), null, 2), active: r.active !== false
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setCheck = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }));

  async function save() {
    if (!form.plateNo.trim() || !form.vin.trim()) { setMsg('Plate number and VIN are required.'); return; }
    const years = [form.batteryWarrantyYears, form.motorWarrantyYears, form.chargerWarrantyYears, form.controllerWarrantyYears].map(Number);
    if (years.some((n) => n > 0) && !form.saleDate) { setMsg('Sale date is required when warranty years are set.'); return; }
    setBusy(true); setMsg('');
    try {
      await call('masterVehicleUpsert', {
        id: r.id || undefined, plateNo: form.plateNo.trim(), vin: form.vin.trim(),
        dealerCode: form.dealerCode, dealerLocationCode: form.dealerLocationCode,
        make: form.make, model: form.model, salesChannel: form.salesChannel, hubId: form.hubId,
        serialNo: form.serialNo, saleDate: form.saleDate, currentOdoKm: form.currentOdoKm,
        warrantyOdoLimitKm: form.warrantyOdoLimitKm,
        batteryWarrantyYears: form.batteryWarrantyYears, motorWarrantyYears: form.motorWarrantyYears,
        chargerWarrantyYears: form.chargerWarrantyYears, controllerWarrantyYears: form.controllerWarrantyYears,
        warrantyNotes: form.warrantyNotes, status: form.status,
        customFields: JSON.stringify(asJson(form.customFields, {})), active: form.active
      });
      toast.push('Vehicle saved.', 'ok');
      onSaved();
    } catch (err) {
      setMsg(err.message || 'Save failed.');
      setBusy(false);
    }
  }

  return (
    <Modal open wide title={r.id ? 'Edit vehicle' : 'New vehicle'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn></>}>
      <div className="form-grid">
        <Field label="Plate number *"><input value={form.plateNo} onChange={set('plateNo')} /></Field>
        <Field label="VIN *"><input value={form.vin} onChange={set('vin')} /></Field>
        <Field label="Serial number"><input value={form.serialNo} onChange={set('serialNo')} /></Field>
        <Field label="Dealer"><select value={form.dealerCode} onChange={set('dealerCode')}><option value="">— none —</option>{dealers.map((d) => <option key={d.id} value={d.dealer_code}>{d.name} ({d.dealer_code})</option>)}</select></Field>
        <Field label="Dealer location"><select value={form.dealerLocationCode} onChange={set('dealerLocationCode')}><option value="">— none —</option>{locations.filter((l) => !form.dealerCode || l.dealer_code === form.dealerCode).map((l) => <option key={l.id} value={l.location_code}>{l.name} ({l.location_code})</option>)}</select></Field>
        <Field label="Hub"><select value={form.hubId} onChange={set('hubId')}><option value="">— none —</option>{(org.hubs || []).map((h) => <option key={h.id || h.hubId} value={h.hubId || h.id}>{h.name}</option>)}</select></Field>
        <Field label="Make"><input value={form.make} onChange={set('make')} /></Field>
        <Field label="Model"><input value={form.model} onChange={set('model')} /></Field>
        <Field label="Sales channel"><input value={form.salesChannel} onChange={set('salesChannel')} placeholder="B2B / B2C / DIRECT" /></Field>
        <Field label="Sale date"><input type="date" value={String(form.saleDate || '').slice(0, 10)} onChange={set('saleDate')} /></Field>
        <Field label="Current odo (km)"><input type="number" value={form.currentOdoKm} onChange={set('currentOdoKm')} /></Field>
        <Field label="Warranty odo limit (km)"><input type="number" value={form.warrantyOdoLimitKm} onChange={set('warrantyOdoLimitKm')} /></Field>
        <Field label="Battery warranty (years)"><input type="number" value={form.batteryWarrantyYears} onChange={set('batteryWarrantyYears')} /></Field>
        <Field label="Motor warranty (years)"><input type="number" value={form.motorWarrantyYears} onChange={set('motorWarrantyYears')} /></Field>
        <Field label="Charger warranty (years)"><input type="number" value={form.chargerWarrantyYears} onChange={set('chargerWarrantyYears')} /></Field>
        <Field label="Controller warranty (years)"><input type="number" value={form.controllerWarrantyYears} onChange={set('controllerWarrantyYears')} /></Field>
        <Field label="Status"><select value={form.status} onChange={set('status')}><option>Active</option><option>Inactive</option><option>In transit</option><option>Sold</option><option>Archived</option></select></Field>
      </div>
      <div style={{ marginTop: 10 }}>
        <Field label="Warranty notes"><textarea value={form.warrantyNotes} onChange={set('warrantyNotes')} rows={2} /></Field>
        <Field label="Custom fields (JSON)"><textarea value={form.customFields} onChange={set('customFields')} rows={3} /></Field>
        <label><input type="checkbox" checked={form.active} onChange={setCheck('active')} style={{ width: 'auto', marginRight: 6 }} /> Active</label>
      </div>
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

function DevicesPanel({ rows, vehicles, canEdit, onAdd, onEdit, onArchive }) {
  return (
    <Card title="IoT devices" subtitle="Assigned devices, SIMs and vendor identifiers linked to vehicles."
      actions={canEdit ? <Btn size="sm" onClick={onAdd}>Add device</Btn> : null}>
      <Table rowKey={(r) => r.id} empty="No devices yet."
        columns={[
          { key: 'vehicle', label: 'Vehicle', render: (r) => { const v = vehicles.find((x) => x.id === r.vehicle_id) || {}; return <><strong>{v.plate_no || r.vehicle_id || '—'}</strong><div className="muted small mono">{v.vin || ''}</div></>; } },
          { key: 'device_id', label: 'Device ID', render: (r) => <span className="mono">{r.device_id || '—'}</span> },
          { key: 'imei', label: 'IMEI', render: (r) => <span className="mono small">{r.imei || '—'}</span> },
          { key: 'sim', label: 'SIM', render: (r) => r.sim_no || '—' },
          { key: 'provider', label: 'Provider', render: (r) => r.provider || '—' },
          { key: 'installed', label: 'Installed', render: (r) => String(r.installed_at || '').slice(0, 10) || '—' },
          { key: 'active', label: 'Status', render: (r) => activeBadge(r.active !== false) },
          { key: 'actions', label: '', render: (r) => canEdit ? <div className="row"><Btn size="sm" variant="ghost" onClick={() => onEdit(r)}>Edit</Btn><Btn size="sm" variant="ghost" onClick={() => onArchive(r)}>Archive</Btn></div> : '—' }
        ]}
        rows={rows} />
      {!vehicles.length ? <div className="hint-banner">Add a vehicle before assigning an IoT device.</div> : null}
    </Card>
  );
}

function DeviceModal({ draft, vehicles, onClose, onSaved }) {
  const toast = useToast();
  const r = draft.row || {};
  const [form, setForm] = useState({
    vehicleId: r.vehicle_id || '', deviceType: r.device_type || 'IOT', deviceId: r.device_id || '',
    serialNo: r.serial_no || '', imei: r.imei || '', simNo: r.sim_no || '', provider: r.provider || '',
    installedAt: String(r.installed_at || '').slice(0, 10), removedAt: String(r.removed_at || '').slice(0, 10),
    notes: r.notes || '', active: r.active !== false
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setCheck = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }));

  async function save() {
    if (!form.vehicleId || !form.deviceId.trim()) { setMsg('Vehicle and device ID are required.'); return; }
    setBusy(true); setMsg('');
    try {
      await call('masterDeviceUpsert', {
        id: r.id || undefined, vehicleId: form.vehicleId, deviceType: form.deviceType,
        deviceId: form.deviceId.trim(), serialNo: form.serialNo, imei: form.imei,
        simNo: form.simNo, provider: form.provider, installedAt: form.installedAt,
        removedAt: form.removedAt, notes: form.notes, active: form.active
      });
      toast.push('Device saved.', 'ok');
      onSaved();
    } catch (err) {
      setMsg(err.message || 'Save failed.');
      setBusy(false);
    }
  }

  return (
    <Modal open title={r.id ? 'Edit IoT device' : 'New IoT device'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn></>}>
      <div className="form-grid">
        <Field label="Vehicle *"><select value={form.vehicleId} onChange={set('vehicleId')}><option value="">— vehicle —</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate_no} · {v.vin}</option>)}</select></Field>
        <Field label="Device type"><input value={form.deviceType} onChange={set('deviceType')} /></Field>
        <Field label="Device ID *"><input value={form.deviceId} onChange={set('deviceId')} /></Field>
        <Field label="Serial number"><input value={form.serialNo} onChange={set('serialNo')} /></Field>
        <Field label="IMEI"><input value={form.imei} onChange={set('imei')} /></Field>
        <Field label="SIM number"><input value={form.simNo} onChange={set('simNo')} /></Field>
        <Field label="Provider"><input value={form.provider} onChange={set('provider')} /></Field>
        <Field label="Installed"><input type="date" value={form.installedAt} onChange={set('installedAt')} /></Field>
        <Field label="Removed"><input type="date" value={form.removedAt} onChange={set('removedAt')} /></Field>
        <Field label="Notes"><input value={form.notes} onChange={set('notes')} /></Field>
      </div>
      <label style={{ marginTop: 10 }}><input type="checkbox" checked={form.active} onChange={setCheck('active')} style={{ width: 'auto', marginRight: 6 }} /> Active</label>
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

function ConfigPanel({ canEdit }) {
  const [entity, setEntity] = useState('DEALER');
  const [fieldDraft, setFieldDraft] = useState(null);
  const [listKey, setListKey] = useState('DEALER_TYPE');
  const [optionDraft, setOptionDraft] = useState(null);
  const fields = useAsync(() => call('masterFieldsList', { entity }), [entity]);
  const options = useAsync(() => call('masterOptionsList', { listKey }), [listKey]);

  return (
    <>
      <Card title="Custom columns" subtitle="Global column definitions for masters and workflow records. Values are stored in each record's custom_fields JSON."
        actions={<div className="row"><select value={entity} onChange={(e) => setEntity(e.target.value)}>{ENTITIES.map((x) => <option key={x} value={x}>{x}</option>)}</select>{canEdit ? <Btn size="sm" onClick={() => setFieldDraft({ entity })}>Add column</Btn> : null}</div>}>
        {fields.loading ? <Spinner label="Loading columns…" /> : null}
        <Table rowKey={(r) => r.id} empty={`No custom columns for ${entity}.`}
          columns={[
            { key: 'field_key', label: 'Key', render: (r) => <span className="mono">{r.field_key || '—'}</span> },
            { key: 'label', label: 'Label', render: (r) => r.label || '—' },
            { key: 'data_type', label: 'Type', render: (r) => <span className="badge primary">{r.data_type || 'TEXT'}</span> },
            { key: 'required', label: 'Required', render: (r) => asBool(r.required) ? <span className="badge bad">YES</span> : '—' },
            { key: 'options', label: 'Options', render: (r) => <span className="small">{Array.isArray(asJson(r.options, [])) ? asJson(r.options, []).join(', ') : String(r.options || '')}</span> },
            { key: 'active', label: 'Status', render: (r) => activeBadge(r.active !== false) },
            { key: 'actions', label: '', render: (r) => canEdit ? <div className="row"><Btn size="sm" variant="ghost" onClick={() => setFieldDraft({ entity, row: r })}>Edit</Btn><Btn size="sm" variant="ghost" onClick={() => call('masterFieldsArchive', { id: r.id }).then(() => fields.reload())}>Archive</Btn></div> : '—' }
          ]}
          rows={(fields.data && fields.data.fields) || []} />
      </Card>

      <Card title="Option lists" subtitle="Values used by dealer, location, vehicle and device dropdowns."
        actions={<div className="row"><select value={listKey} onChange={(e) => setListKey(e.target.value)}>{OPTION_LISTS.map((x) => <option key={x} value={x}>{x}</option>)}</select>{canEdit ? <Btn size="sm" onClick={() => setOptionDraft({ listKey })}>Add option</Btn> : null}</div>}>
        {options.loading ? <Spinner label="Loading options…" /> : null}
        <Table rowKey={(r) => r.id} empty={`No options in ${listKey}.`}
          columns={[
            { key: 'value', label: 'Value', render: (r) => <span className="mono">{r.value || '—'}</span> },
            { key: 'label', label: 'Label', render: (r) => r.label || '—' },
            { key: 'sort', label: 'Sort', render: (r) => r.sort ?? '—' },
            { key: 'active', label: 'Status', render: (r) => activeBadge(r.active !== false) },
            { key: 'actions', label: '', render: (r) => canEdit ? <div className="row"><Btn size="sm" variant="ghost" onClick={() => setOptionDraft({ listKey, row: r })}>Edit</Btn><Btn size="sm" variant="ghost" onClick={() => call('masterOptionsArchive', { id: r.id }).then(() => options.reload())}>Archive</Btn></div> : '—' }
          ]}
          rows={(options.data && options.data.options) || []} />
      </Card>

      {fieldDraft ? <FieldModal draft={fieldDraft} onClose={() => setFieldDraft(null)} onSaved={() => { setFieldDraft(null); fields.reload(); }} /> : null}
      {optionDraft ? <OptionModal draft={optionDraft} onClose={() => setOptionDraft(null)} onSaved={() => { setOptionDraft(null); options.reload(); }} /> : null}
    </>
  );
}

function FieldModal({ draft, onClose, onSaved }) {
  const toast = useToast();
  const r = draft.row || {};
  const [form, setForm] = useState({
    entity: draft.entity, fieldKey: r.field_key || '', label: r.label || '',
    dataType: r.data_type || 'TEXT', options: Array.isArray(asJson(r.options, [])) ? asJson(r.options, []).join(', ') : '',
    required: asBool(r.required), uniqueField: asBool(r.unique), defaultValue: r.default_value || '',
    showInList: asBool(r.show_in_list), searchable: asBool(r.searchable), sortOrder: r.sort_order || 100,
    helpText: r.help_text || '', active: r.active !== false
  });
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setCheck = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }));

  async function save() {
    if (!form.fieldKey.trim() || !form.label.trim()) { setMsg('Field key and label are required.'); return; }
    try {
      await call('masterFieldsUpsert', {
        id: r.id || undefined, entity: form.entity, fieldKey: form.fieldKey.trim(), label: form.label.trim(),
        dataType: form.dataType, options: JSON.stringify(form.options.split(',').map((x) => x.trim()).filter(Boolean)),
        required: form.required, uniqueField: form.uniqueField, defaultValue: form.defaultValue,
        showInList: form.showInList, searchable: form.searchable, sortOrder: form.sortOrder,
        helpText: form.helpText, active: form.active
      });
      toast.push('Column saved.', 'ok');
      onSaved();
    } catch (err) { setMsg(err.message || 'Save failed.'); }
  }

  return (
    <Modal open title={r.id ? 'Edit custom column' : 'New custom column'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></>}>
      <div className="form-grid">
        <Field label="Entity"><select value={form.entity} onChange={set('entity')}>{ENTITIES.map((x) => <option key={x} value={x}>{x}</option>)}</select></Field>
        <Field label="Field key *"><input value={form.fieldKey} onChange={set('fieldKey')} placeholder="dealer_region_head" /></Field>
        <Field label="Label *"><input value={form.label} onChange={set('label')} /></Field>
        <Field label="Data type"><select value={form.dataType} onChange={set('dataType')}><option>TEXT</option><option>NUMBER</option><option>DATE</option><option>SELECT</option><option>BOOLEAN</option></select></Field>
        <Field label="Options (comma separated)"><input value={form.options} onChange={set('options')} /></Field>
        <Field label="Default value"><input value={form.defaultValue} onChange={set('defaultValue')} /></Field>
        <Field label="Sort order"><input type="number" value={form.sortOrder} onChange={set('sortOrder')} /></Field>
        <Field label="Help text"><input value={form.helpText} onChange={set('helpText')} /></Field>
      </div>
      <div className="row" style={{ marginTop: 10, gap: 14 }}>
        <label><input type="checkbox" checked={form.required} onChange={setCheck('required')} style={{ width: 'auto', marginRight: 6 }} /> Required</label>
        <label><input type="checkbox" checked={form.uniqueField} onChange={setCheck('uniqueField')} style={{ width: 'auto', marginRight: 6 }} /> Unique</label>
        <label><input type="checkbox" checked={form.showInList} onChange={setCheck('showInList')} style={{ width: 'auto', marginRight: 6 }} /> Show in list</label>
        <label><input type="checkbox" checked={form.searchable} onChange={setCheck('searchable')} style={{ width: 'auto', marginRight: 6 }} /> Searchable</label>
        <label><input type="checkbox" checked={form.active} onChange={setCheck('active')} style={{ width: 'auto', marginRight: 6 }} /> Active</label>
      </div>
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

function OptionModal({ draft, onClose, onSaved }) {
  const toast = useToast();
  const r = draft.row || {};
  const [form, setForm] = useState({
    listKey: draft.listKey, value: r.value || '', label: r.label || '',
    sort: r.sort || 100, active: r.active !== false,
    metadata: JSON.stringify(asJson(r.metadata, {}), null, 2)
  });
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save() {
    if (!form.listKey || !form.value.trim()) { setMsg('List key and value are required.'); return; }
    try {
      await call('masterOptionsUpsert', {
        id: r.id || undefined, listKey: form.listKey, value: form.value.trim(),
        label: form.label || form.value.trim(), sort: form.sort,
        metadata: JSON.stringify(asJson(form.metadata, {})), active: form.active
      });
      toast.push('Option saved.', 'ok');
      onSaved();
    } catch (err) { setMsg(err.message || 'Save failed.'); }
  }

  return (
    <Modal open title={r.id ? 'Edit option' : 'New option'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></>}>
      <div className="form-grid">
        <Field label="List key"><input value={form.listKey} onChange={set('listKey')} /></Field>
        <Field label="Value *"><input value={form.value} onChange={set('value')} /></Field>
        <Field label="Label"><input value={form.label} onChange={set('label')} /></Field>
        <Field label="Sort"><input type="number" value={form.sort} onChange={set('sort')} /></Field>
        <Field label="Metadata (JSON)"><textarea value={form.metadata} onChange={set('metadata')} rows={3} /></Field>
      </div>
      <label style={{ marginTop: 10 }}><input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} style={{ width: 'auto', marginRight: 6 }} /> Active</label>
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

function ImportPanel({ canEdit, onChange }) {
  const toast = useToast();
  const [entity, setEntity] = useState('DEALER');
  const [mode, setMode] = useState('UPSERT');
  const [targets, setTargets] = useState([]);
  const [columns, setColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [fileName, setFileName] = useState('');
  const [validation, setValidation] = useState(null);
  const [report, setReport] = useState(null);
  const [profileName, setProfileName] = useState('');
  const profiles = useAsync(() => call('masterMappingsList', { entity }), [entity]);
  const batches = useAsync(() => call('masterImportBatches', {}), []);

  useEffect(() => {
    let live = true;
    call('masterImportTemplate', { entity }).then((res) => {
      if (!live) return;
      const header = String(res.header || '').split(',').filter(Boolean);
      setTargets(header);
      setColumns(header);
      setMapping(Object.fromEntries(header.map((h) => [h, h])));
    }).catch(() => {});
    return () => { live = false; };
  }, [entity]);

  function resetFileState() {
    setRows([]); setValidation(null); setReport(null); setFileName('');
  }

  async function downloadTemplate() {
    try {
      const XLSX = await import('xlsx');
      const res = await call('masterImportTemplate', { entity });
      const header = String(res.header || '').split(',').filter(Boolean);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header]), 'Data');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['FieldOps master import — ' + entity],
        ['1. Keep the Data sheet name and do not change the column headers.'],
        ['2. Fill one record per row. Boolean values: true/false, yes/no, 1/0.'],
        ['3. Dates use YYYY-MM-DD. VIN and plate number are required for VEHICLE rows.'],
        ['4. Dealers need at least one of is_b2b / is_b2c.'],
        ['5. Upload this workbook, review the column mapping, then run Dry run.'],
        ['6. Apply is enabled only when the dry run reports zero rejected rows.'],
        ['7. Custom columns can be added as cf_<field_key> columns.']
      ]), 'Instructions');
      XLSX.writeFile(wb, entity.toLowerCase() + '-template.xlsx');
      toast.push('Template downloaded.', 'ok');
    } catch (err) { toast.push(err.message || 'Template failed.', 'bad'); }
  }

  async function readFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const parsed = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      const found = Object.keys(parsed[0] || {});
      const nextMapping = {};
      targets.forEach((target) => {
        const match = found.find((col) => col === target || col.toLowerCase() === target.toLowerCase());
        nextMapping[target] = match || '';
      });
      setRows(parsed);
      setColumns(found);
      setMapping(nextMapping);
      setFileName(file.name);
      setValidation(null);
      setReport(null);
      toast.push(`${parsed.length} row(s) loaded.`, 'ok');
    } catch (err) {
      toast.push('Failed to read workbook: ' + err.message, 'bad');
    }
  }

  async function validate() {
    if (!rows.length) { toast.push('Upload a workbook first.', 'bad'); return; }
    try {
      const res = await call('masterImportValidate', { entity, mode, rows, fileName, mapping });
      setValidation(res);
      setReport(null);
      toast.push(`Dry run: ${res.accepted} accepted, ${res.rejected} rejected.`, res.rejected ? 'bad' : 'ok');
    } catch (err) { toast.push(err.message || 'Validation failed.', 'bad'); }
  }

  async function apply() {
    if (!validation || !validation.batchId || validation.rejected !== 0) return;
    try {
      const res = await call('masterImportApply', { batchId: validation.batchId });
      toast.push(`Applied ${res.applied} row(s).`, 'ok');
      batches.reload();
      onChange();
    } catch (err) { toast.push(err.message || 'Apply failed.', 'bad'); }
  }

  async function showReport(batchId) {
    try {
      const res = await call('masterImportReport', { batchId });
      setReport(res.csv || '');
      downloadCsv(res.csv, res.filename);
    } catch (err) { toast.push(err.message || 'Report failed.', 'bad'); }
  }

  async function saveProfile() {
    if (!profileName.trim() || !rows.length) { toast.push('Name and uploaded workbook are required.', 'bad'); return; }
    try {
      await call('masterMappingsUpsert', {
        entity, name: profileName.trim(), sourceType: 'XLSX', sheetName: 'Data', headerRow: 1,
        mapping: JSON.stringify(mapping), keyFields: JSON.stringify([]), mode, active: true
      });
      toast.push('Mapping profile saved.', 'ok');
      profiles.reload();
    } catch (err) { toast.push(err.message || 'Profile failed.', 'bad'); }
  }

  return (
    <>
      <Card title="XLSX import" subtitle="Download the template, map columns, dry-run validate, then apply only zero-rejection batches."
        actions={<div className="row"><select value={entity} onChange={(e) => { setEntity(e.target.value); resetFileState(); }}>{ENTITIES.map((x) => <option key={x} value={x}>{x}</option>)}</select><Btn variant="ghost" onClick={downloadTemplate}>Download template</Btn></div>}>
        <div className="row" style={{ gap: 12 }}>
          <Field label="Import mode"><select value={mode} onChange={(e) => setMode(e.target.value)}><option>UPSERT</option><option>CREATE_ONLY</option><option>UPDATE_ONLY</option></select></Field>
          <Field label="Workbook"><input type="file" accept=".xlsx,.xls" onChange={readFile} /></Field>
          <Field label="Save mapping as"><div className="row"><input value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Profile name" /><Btn variant="ghost" onClick={saveProfile} disabled={!canEdit || !rows.length}>Save</Btn></div></Field>
        </div>
        {fileName ? <p className="small muted">{fileName} · {rows.length} row(s)</p> : null}
        {columns.length ? (
          <Card title="Column mapping" subtitle="Target field on the left, workbook column on the right. Leave blank to skip.">
            <div className="form-grid">
              {targets.map((target) => (
                <Field key={target} label={target}>
                  <select value={mapping[target] || ''} onChange={(e) => setMapping((m) => ({ ...m, [target]: e.target.value }))}>
                    <option value="">— skip —</option>
                    {columns.map((col) => <option key={col} value={col}>{col}</option>)}
                  </select>
                </Field>
              ))}
            </div>
          </Card>
        ) : null}
        <div className="row" style={{ marginTop: 10, gap: 10 }}>
          <Btn onClick={validate} disabled={!canEdit || !rows.length}>Dry run</Btn>
          <Btn onClick={apply} disabled={!canEdit || !validation || validation.rejected !== 0}>Apply changes</Btn>
        </div>
        {validation ? (
          <div className="hint-banner" style={{ marginTop: 10, borderColor: validation.rejected ? 'var(--bad,#dc2626)' : 'var(--ok,#22c55e)' }}>
            Batch {validation.batchId} · {validation.accepted} accepted · {validation.rejected} rejected
            {validation.rows && validation.rows.length ? <div className="small" style={{ marginTop: 6 }}>{validation.rows.slice(0, 12).map((r) => `Line ${r.line}: ${r.code} ${r.message}`).join(' | ')}</div> : null}
          </div>
        ) : null}
        {report ? <pre className="mono small" style={{ maxHeight: 220, overflow: 'auto' }}>{report}</pre> : null}
      </Card>

      <Card title="Mapping profiles" subtitle="Saved column layouts for recurring XLSX files.">
        <Table rowKey={(r) => r.id} empty="No saved profiles."
          columns={[
            { key: 'name', label: 'Name', render: (r) => r.name || '—' },
            { key: 'entity', label: 'Entity', render: (r) => r.entity || '—' },
            { key: 'mode', label: 'Mode', render: (r) => r.mode || 'UPSERT' },
            { key: 'mapping', label: 'Mapped fields', render: (r) => Object.keys(asJson(r.mapping, {})).length },
            { key: 'actions', label: '', render: (r) => <Btn size="sm" variant="ghost" onClick={() => { const mp = asJson(r.mapping, {}); setMapping(mp); setMode(r.mode || 'UPSERT'); toast.push('Mapping loaded.', 'ok'); }}>Load</Btn> }
          ]}
          rows={(profiles.data && profiles.data.mappings) || []} />
      </Card>

      <Card title="Import batches" actions={<Btn size="sm" variant="ghost" onClick={() => batches.reload()}>Refresh</Btn>}>
        <Table rowKey={(r) => r.id} empty="No master imports yet."
          columns={[
            { key: 'file_name', label: 'File', render: (r) => r.file_name || '—' },
            { key: 'kind', label: 'Entity', render: (r) => String(r.kind || '').replace('MASTER_', '') },
            { key: 'row_count', label: 'Rows', render: (r) => r.row_count ?? '—' },
            { key: 'accepted', label: 'Accepted', render: (r) => r.accepted ?? '—' },
            { key: 'rejected', label: 'Rejected', render: (r) => r.rejected ?? '—' },
            { key: 'status', label: 'Status', render: (r) => <span className={`badge ${r.status === 'APPLIED' ? 'ok' : r.status === 'FAILED' ? 'bad' : 'warn'}`}>{r.status || '—'}</span> },
            { key: 'actions', label: '', render: (r) => <Btn size="sm" variant="ghost" onClick={() => showReport(r.id)}>Report</Btn> }
          ]}
          rows={(batches.data && batches.data.batches) || []} />
      </Card>
    </>
  );
}

function OrgPanel({ org, canEdit, onChange }) {
  const toast = useToast();
  const [draft, setDraft] = useState(null);
  const regions = org.regions || [];
  const hubs = org.hubs || [];
  const clients = org.clients || [];

  function saveDraft(payload) {
    return call(draft.existing ? 'masterUpdate' : 'masterCreate', payload)
      .then(() => { toast.push('Master saved.', 'ok'); setDraft(null); onChange(); })
      .catch((err) => { throw err; });
  }

  return (
    <>
      <Card title="Regions & hubs" subtitle="Hierarchy: each region hosts hubs. Hubs carry GPS geofence radius for attendance."
        actions={canEdit ? <Btn size="sm" onClick={() => setDraft({ type: 'REGION' })}>Add master</Btn> : null}>
        {!regions.length ? <Empty>No regions.</Empty> : regions.map((region) => {
          const regionHubs = hubs.filter((h) => h.region === region.name);
          return (
            <div key={region.name} className="card" style={{ marginBottom: 0, padding: '12px 16px' }}>
              <div className="row between">
                <div><strong>{region.name}</strong><div className="muted small">Region · {regionHubs.length} hubs</div></div>
                {canEdit ? <Btn size="sm" variant="ghost" onClick={() => setDraft({ type: 'HUB', region: region.name })}>Add hub</Btn> : null}
              </div>
              {regionHubs.map((h) => (
                <div key={h.hubId || h.name} className="row between" style={{ padding: '6px 0', borderTop: '1px dashed var(--line)' }}>
                  <div><span className="badge primary">{h.name}</span><span className="muted small" style={{ marginLeft: 8 }}>{h.hubId} · lat {h.lat || '—'}, lng {h.lng || '—'} · geofence {h.radiusMeters || '—'} m</span></div>
                  {canEdit ? <Btn size="sm" variant="ghost" onClick={() => setDraft({ type: 'HUB', existing: true, ...h })}>Edit</Btn> : null}
                </div>
              ))}
            </div>
          );
        })}
      </Card>

      <Card title="Clients" actions={canEdit ? <Btn size="sm" variant="ghost" onClick={() => setDraft({ type: 'CLIENT' })}>Add client</Btn> : null}>
        {clients.length ? clients.map((c) => (
          <div key={c.clientId || c.name} className="row between">
            <div><strong>{c.name}</strong><div className="muted small">{c.clientId} · {c.address || '—'} · hub {c.hubId || '—'}</div></div>
            {canEdit ? <Btn size="sm" variant="ghost" onClick={() => setDraft({ type: 'CLIENT', existing: true, ...c })}>Edit</Btn> : null}
          </div>
        )) : <Empty>No clients.</Empty>}
      </Card>

      {draft ? <OrgModal draft={draft} hubs={hubs} regions={regions} onClose={() => setDraft(null)} onSave={saveDraft} /> : null}
    </>
  );
}

function OrgModal({ draft, hubs, regions, onClose, onSave }) {
  const [form, setForm] = useState({
    name: draft.name || '', region: draft.region || '', hubId: draft.hubId || '',
    address: draft.address || '', lat: draft.lat || '', lng: draft.lng || '', radiusMeters: draft.radiusMeters || 200
  });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const titles = { REGION: 'New region', HUB: draft.existing ? 'Edit hub' : 'New hub', CLIENT: draft.existing ? 'Edit client' : 'New client' };

  async function save() {
    if (!form.name || (draft.type === 'HUB' && !form.region)) { setMsg('Required fields missing.'); return; }
    setBusy(true); setMsg('');
    try {
      const payload = { type: draft.type, name: form.name };
      if (draft.type === 'HUB') { payload.region = form.region; payload.lat = form.lat; payload.lng = form.lng; payload.radiusMeters = form.radiusMeters; }
      if (draft.type === 'CLIENT') { payload.hubId = form.hubId; payload.address = form.address; payload.lat = form.lat; payload.lng = form.lng; }
      if (draft.hubId || draft.clientId || draft.name) payload.masterId = draft.hubId || draft.clientId || draft.name;
      await onSave(payload);
    } catch (err) {
      setMsg(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal open wide title={titles[draft.type]} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn></>}>
      <div className="form-grid">
        <Field label={draft.type === 'REGION' ? 'Region name *' : 'Name *'}><input value={form.name} onChange={set('name')} /></Field>
        {draft.type !== 'REGION' ? (
          <Field label="Region *"><select value={form.region} onChange={set('region')}><option value="">— region —</option>{regions.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}</select></Field>
        ) : null}
        {draft.type === 'CLIENT' ? (
          <Field label="Hub"><select value={form.hubId} onChange={set('hubId')}><option value="">— none —</option>{hubs.map((h) => <option key={h.hubId} value={h.hubId}>{h.name}</option>)}</select></Field>
        ) : null}
        {draft.type !== 'REGION' ? <><Field label="Latitude"><input value={form.lat} onChange={set('lat')} /></Field><Field label="Longitude"><input value={form.lng} onChange={set('lng')} /></Field></> : null}
        {draft.type === 'HUB' ? <Field label="Geofence radius (m)"><input type="number" value={form.radiusMeters} onChange={set('radiusMeters')} /></Field> : null}
        {draft.type === 'CLIENT' ? <Field label="Address"><input value={form.address} onChange={set('address')} /></Field> : null}
      </div>
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { call } from '../api.js';
import { Badge, Btn, Card, Empty, Field, Spinner, useToast } from '../components.jsx';

const LEAD_ROLES = ['Supervisor', 'Moderator', 'Administrator', 'Platform'];
const PEOPLE_ROLES = ['Technician', 'Supervisor', 'Moderator', 'Administrator'];

function roleTone(role) {
  if (role === 'Supervisor') return 'warn';
  if (role === 'Moderator') return 'info';
  if (role === 'Administrator' || role === 'Platform') return 'primary';
  return 'neutral';
}

export default function MapHubEditor({ hubId, hubs, regions, people, actorUsername, onSaved }) {
  const toast = useToast();
  const hub = hubs.find((h) => String(h.id) === String(hubId)) || null;
  const regionNameOf = (id) => ((regions || []).find((r) => String(r.id) === String(id)) || {}).name || '';
  const [draft, setDraft] = useState(null);
  const [managerId, setManagerId] = useState('');
  const [managerDraft, setManagerDraft] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [targetHubId, setTargetHubId] = useState('');
  const [busy, setBusy] = useState(false);

  const members = useMemo(() => (people || []).filter((p) => p.hubId === hubId), [people, hubId]);
  const lead = members.find((p) => p.role === 'Supervisor')
    || members.find((p) => LEAD_ROLES.indexOf(p.role) >= 0)
    || null;

  useEffect(() => {
    if (!hub) { setDraft(null); return; }
    setDraft({
      name: hub.name || '',
      hubCode: hub.code || hub.hubCode || hub.hubId || '',
      regionId: hub.regionId || '',
      latitude: hub.latitude != null ? hub.latitude : (hub.lat ?? ''),
      longitude: hub.longitude != null ? hub.longitude : (hub.lng ?? ''),
      radiusMeters: hub.radiusMeters != null ? hub.radiusMeters : 250,
      active: hub.active !== false,
      allowRoaming: Boolean(hub.allowRoaming)
    });
    setManagerId(lead ? String(lead.userId || lead.id || '') : '');
  }, [hubId, hub && hub.id, hub && hub.name, hub && hub.regionId, lead && lead.userId]);

  useEffect(() => {
    const person = (people || []).find((p) => String(p.userId || p.id) === String(managerId));
    if (!person) { setManagerDraft(null); return; }
    setManagerDraft({
      firstName: person.firstName || '',
      lastName: person.lastName || '',
      role: person.role || 'Technician',
      phone: person.phone || '',
      status: person.status || 'Active',
      reportsTo: person.reportsTo || ''
    });
  }, [managerId, people]);

  useEffect(() => {
    setTargetHubId(String(hubId || ''));
    setSelected(new Set());
  }, [hubId]);

  if (!hub) return <Empty>Select a hub marker on the map.</Empty>;
  if (!draft) return <Spinner label="Loading hub details…" />;

  const regionName = regionNameOf(draft.regionId);
  const set = (key) => (e) => setDraft((cur) => ({ ...cur, [key]: e.target.value }));
  const togglePerson = (id) => setSelected((cur) => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  async function saveHub() {
    setBusy(true);
    try {
      await call('adminUpdateHub', {
        hubId: hub.id,
        name: draft.name,
        hubCode: draft.hubCode,
        regionId: draft.regionId,
        latitude: draft.latitude,
        longitude: draft.longitude,
        radiusMeters: draft.radiusMeters,
        active: draft.active,
        allowRoaming: draft.allowRoaming
      });
      toast.push('Hub details saved.', 'ok');
      onSaved && onSaved();
    } catch (err) {
      toast.push(err.message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  async function saveManager() {
    if (!managerId || !managerDraft) return;
    setBusy(true);
    try {
      await call('adminUpdateUser', {
        userId: managerId,
        firstName: managerDraft.firstName,
        lastName: managerDraft.lastName,
        role: managerDraft.role,
        phone: managerDraft.phone,
        status: managerDraft.status,
        hub: draft.name,
        region: regionName,
        reportsTo: managerDraft.reportsTo || actorUsername || ''
      });
      toast.push('Hub in-charge saved.', 'ok');
      onSaved && onSaved();
    } catch (err) {
      toast.push(err.message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  async function transferSelected() {
    if (!selected.size || !targetHubId) return;
    const target = hubs.find((h) => String(h.id) === String(targetHubId)) || null;
    const targetRegionId = target ? (target.regionId || ((regions || []).find((r) => r.name === target.region) || {}).id || '') : '';
    const reassignments = Array.from(selected).map((userId) => ({
      userId,
      hubId: targetHubId,
      regionId: targetRegionId || undefined
    }));
    setBusy(true);
    try {
      await call('broadcastAlert', {
        title: 'Team assignment updated',
        message: `${selected.size} person(s) assigned to ${target ? target.name : 'a hub'}.`,
        priority: 'NORMAL',
        scope: { level: 'HUB', hubId: targetHubId },
        affectsTeam: true,
        reassignments
      });
      toast.push(`${selected.size} person(s) transferred.`, 'ok');
      setSelected(new Set());
      onSaved && onSaved();
    } catch (err) {
      toast.push(err.message, 'bad');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid cols-2" style={{ marginTop: 16 }}>
      <Card title={`Hub · ${draft.name || hub.name}`} subtitle="Click a hub marker to switch. Save changes from any section."
        actions={<Badge tone={draft.active ? 'ok' : 'warn'}>{draft.active ? 'Active' : 'Inactive'}</Badge>}>
        <div className="form-grid">
          <Field label="Hub name"><input value={draft.name} onChange={set('name')} /></Field>
          <Field label="Hub code"><input value={draft.hubCode} onChange={set('hubCode')} /></Field>
          <Field label="Region">
            <select value={draft.regionId} onChange={set('regionId')}>
              <option value="">— none —</option>
              {(regions || []).map((r) => <option key={r.id} value={r.id}>{r.name}{r.zone ? ` · ${r.zone}` : ''}</option>)}
            </select>
          </Field>
          <Field label="Latitude"><input type="number" step="0.000001" value={draft.latitude} onChange={set('latitude')} /></Field>
          <Field label="Longitude"><input type="number" step="0.000001" value={draft.longitude} onChange={set('longitude')} /></Field>
          <Field label="Radius (m)"><input type="number" min="25" max="5000" step="5" value={draft.radiusMeters} onChange={set('radiusMeters')} /></Field>
          <label className="row" style={{ gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={draft.active} onChange={(e) => setDraft((cur) => ({ ...cur, active: e.target.checked }))} />
            <span>Active</span>
          </label>
          <label className="row" style={{ gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={draft.allowRoaming} onChange={(e) => setDraft((cur) => ({ ...cur, allowRoaming: e.target.checked }))} />
            <span>Allow roaming</span>
          </label>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <Btn onClick={saveHub} disabled={busy}>{busy ? 'Saving…' : 'Save hub'}</Btn>
        </div>
      </Card>

      <Card title="Hub in-charge" subtitle="Inspect or change the manager attached to this hub.">
        {(people || []).length ? (
          <>
            <div className="form-grid">
              <Field label="Manager">
                <select value={managerId} onChange={(e) => setManagerId(e.target.value)}>
                  <option value="">Select a person…</option>
                  {(people || []).map((p) => (
                    <option key={p.userId || p.id} value={p.userId || p.id}>
                      {p.fullName || p.username} · {p.role}{p.hub && p.hub !== (draft.name || hub.name) ? ` · ${p.hub}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              {managerDraft ? (
                <>
                  <Field label="First name"><input value={managerDraft.firstName} onChange={(e) => setManagerDraft((cur) => ({ ...cur, firstName: e.target.value }))} /></Field>
                  <Field label="Last name"><input value={managerDraft.lastName} onChange={(e) => setManagerDraft((cur) => ({ ...cur, lastName: e.target.value }))} /></Field>
                  <Field label="Role">
                    <select value={managerDraft.role} onChange={(e) => setManagerDraft((cur) => ({ ...cur, role: e.target.value }))}>
                      {PEOPLE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </Field>
                  <Field label="Phone"><input value={managerDraft.phone} onChange={(e) => setManagerDraft((cur) => ({ ...cur, phone: e.target.value }))} /></Field>
                  <Field label="Status">
                    <select value={managerDraft.status} onChange={(e) => setManagerDraft((cur) => ({ ...cur, status: e.target.value }))}>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </Field>
                  <Field label="Reports to"><input value={managerDraft.reportsTo} onChange={(e) => setManagerDraft((cur) => ({ ...cur, reportsTo: e.target.value }))} /></Field>
                </>
              ) : null}
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <Btn onClick={saveManager} disabled={busy || !managerId}>{busy ? 'Saving…' : 'Save in-charge'}</Btn>
            </div>
          </>
        ) : <Empty>No people loaded yet.</Empty>}
      </Card>

      <Card title="People" subtitle={`${members.length} assigned here. Tick people to transfer or assign them.`}>
        {(hubs || []).length ? (
          <>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <select value={targetHubId} onChange={(e) => setTargetHubId(e.target.value)}>
                <option value="">Transfer to…</option>
                {(hubs || []).map((h) => <option key={h.id} value={h.id}>{h.name || h.code || h.hubId}</option>)}
              </select>
              <Btn onClick={transferSelected} disabled={busy || !selected.size || !targetHubId}>
                Transfer {selected.size || ''} selected
              </Btn>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th /><th>Person</th><th>Role</th><th>Current hub</th></tr></thead>
                <tbody>
                  {(people || []).map((p) => {
                    const id = String(p.userId || p.id);
                    return (
                      <tr key={id} className={selected.has(id) ? 'row-selected' : ''}>
                        <td><input type="checkbox" checked={selected.has(id)} onChange={() => togglePerson(id)} /></td>
                        <td><strong>{p.fullName || p.username}</strong></td>
                        <td><Badge tone={roleTone(p.role)}>{p.role || '—'}</Badge></td>
                        <td className="muted small">{p.hub || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : <Empty>No hubs loaded yet.</Empty>}
      </Card>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { call } from '../api.js';
import {
  Btn, Card, Empty, Field, Modal, PageHeader, Spinner, Table, useAsync, useToast,
  VoiceTextInput, VoiceTextarea, SmartFillButton
} from '../components.jsx';
import { JobDetail } from '../components/JobDetail.jsx';
import { RepairCreate } from './Repairs';
import { clientRequestId } from '../lib/utils.js';

const STATUSES = ['Open', 'Delayed', 'InProgress', 'OnHold', 'Completed', 'Cancelled'];
const HOLD_CATEGORIES = ['Spare Parts', 'Customer Unavailable', 'Access Issue', 'Vehicle Breakdown', 'Weather', 'Other'];
const JOB_FIELDS_SCHEMA = [
  { key: "client", label: "Client", type: "text" },
  { key: "vehicleNo", label: "Vehicle number", type: "text" },
  { key: "delayReason", label: "Delay reason", type: "text" },
  { key: "rootCause", label: "Root cause", type: "text" },
  { key: "checklist", label: "Checklist", type: "text" },
  { key: "partsUsed", label: "Parts used", type: "text" },
  { key: "serviceNotes", label: "Service notes", type: "text" },
  { key: "resolutionNotes", label: "Resolution notes", type: "text" }
];
const MANAGER_FIELDS = [
  { key: 'client', label: 'Client' },
  { key: 'vehicleNo', label: 'Vehicle number' },
  { key: 'assignedUserId', label: 'Assigned user' },
  { key: 'hubName', label: 'Hub' },
  { key: 'checklist', label: 'Checklist' },
  { key: 'partsUsed', label: 'Parts used' },
  { key: 'serviceNotes', label: 'Service notes' },
  { key: 'remarks', label: 'Remarks' },
  { key: 'rootCause', label: 'Root cause' },
  { key: 'resolutionNotes', label: 'Resolution notes' }
];

function managerMissing(task) {
  if (!task) return [];
  const missing = MANAGER_FIELDS.filter((f) => !String(task[f.key] == null ? '' : task[f.key]).trim()).map((f) => f.label);
  if (task.delayed || task.status === 'OnHold' || task.holdCategory) {
    if (!String(task.delayReason || task.holdReason || '').trim()) missing.push('Delay reason');
  }
  return missing;
}

function elapsed(task, now) {
  if (!task) return '—';
  const clock = now || Date.now();
  const parse = (v) => new Date(v).getTime();
  if (task.turnaroundMinutes && task.endTime) {
    const m = Number(task.turnaroundMinutes);
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }
  if (task.startTime) {
    const m = Math.round((clock - parse(task.startTime)) / 60000);
    if (!isFinite(m) || m < 0) return '—';
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }
  return '—';
}

function holdElapsed(task, now) {
  if (!task || task.status !== 'OnHold' || !task.holdStartedAt) return '—';
  const m = Math.round(((now || Date.now()) - new Date(task.holdStartedAt).getTime()) / 60000);
  if (!isFinite(m) || m < 0) return '—';
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function statusTone(status) {
  if (status === 'Completed') return 'ok';
  if (status === 'InProgress') return 'primary';
  if (status === 'OnHold') return 'bad';
  if (status === 'Delayed') return 'warn';
  return 'neutral';
}

function fmtMinutes(m) {
  const n = Number(m) || 0;
  if (!n) return '—';
  return `${Math.floor(n / 60)}h ${n % 60}m`;
}

function fmtAt(v) {
  if (!v) return '—';
  const d = new Date(String(v).replace(' ', 'T'));
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleString();
}

function Odo({ value, unit }) {
  if (value === null || value === undefined || value === '') return <span className="muted">—</span>;
  return <span className="mono">{Number(value).toLocaleString()} {unit || 'km'}</span>;
}

function ProofThumb({ url, label }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title={label}>
      <img src={url} alt={label} style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--line)' }} />
    </a>
  );
}

function ProofRow({ task }) {
  if (!task.startProof && !task.endProof) return <span className="muted">—</span>;
  return (
    <div className="row" style={{ gap: 6 }}>
      <ProofThumb url={task.startProof} label="Start proof" />
      <ProofThumb url={task.endProof} label="Stop proof" />
    </div>
  );
}

export default function Jobs({ session, checkedIn, onNavigate }) {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [type, setType] = useState('');
  const [repairOpen, setRepairOpen] = useState(false);
  const [repairJob, setRepairJob] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const { data, loading, error, reload } = useAsync(
    () => call('getTasks', { status, page: 1, pageSize: 500 }),
    [status]
  );

  const q = search.trim().toLowerCase();
  const rows = ((data && data.tasks) || []).filter((r) => {
    if (type && (r.jobType || 'FIELD_SERVICE') !== type) return false;
    if (!q) return true;
    return [r.jobId, r.complaintNo, r.vehicleNo, r.vin, r.client, r.assignedUserId, r.assignedUserName,
      r.serviceNotes, r.remarks, r.checklist, r.partsUsed, r.rootCause, r.hubName]
      .some((v) => String(v == null ? '' : v).toLowerCase().indexOf(q) >= 0);
  });
  const selected = rows.find((r) => String(r.jobId) === String(selectedId)) || null;
  const selectedMissing = selected ? managerMissing(selected) : [];
  const selectedReady = selectedMissing.length === 0;

  async function submitTFR(task) {
    const missing = managerMissing(task);
    if (missing.length) {
      toast.push(`Complete manager fields first: ${missing.join(', ')}`, 'bad');
      return;
    }
    try {
      const res = await call('tfr-submit', {
        jobCardId: task.recordId,
        severity: task.severity || 'MEDIUM',
        rootCauseCategory: task.rootCauseCategory || 'OTHER',
        problemDescription: task.serviceNotes || task.remarks || task.rootCause || '',
        containmentAction: task.checklist || '',
        correctiveAction: task.resolutionNotes || task.rootCause || '',
        preventiveAction: task.partsUsed || '',
        dueDate: ''
      });
      toast.push(`TFR submitted (${res.item && res.item.capaNo ? res.item.capaNo : 'CAPA'})`, 'ok');
      reload();
    } catch (err) { toast.push(err.message, 'bad'); }
  }

  async function requestHold(task) {
    const category = window.prompt(`Hold category for ${task.jobId}:`, HOLD_CATEGORIES[0]);
    if (!category) return;
    const reason = window.prompt('Hold reason (visible to supervisor):', '');
    if (reason === null) return;
    try {
      await call('jobHoldRequest', {
        jobId: task.jobId,
        holdCategory: category,
        holdReason: reason,
        holdSource: 'Manual',
        clientRequestId: clientRequestId(),
        mock: false
      });
      toast.push('Hold requested.', 'ok');
      reload();
    } catch (err) {
      toast.push(err.message, 'bad');
    }
  }

  const columns = useMemo(() => [
    {
      key: 'jobId', label: 'Job card',
      render: (r) => (
        <button type="button" className="link-btn" onClick={() => setViewing(r)} title="Open job details">
          <strong>{r.jobId}</strong>
        </button>
      )
    },
    { key: 'jobType', label: 'Type', render: (r) => <span className={`badge ${r.jobType === 'HUB_REPAIR' ? 'warn' : 'neutral'}`}>{r.jobType === 'HUB_REPAIR' ? 'Repair' : 'Field'}</span> },
    { key: 'complaintNo', label: 'Complaint', render: (r) => <span className="mono small">{r.complaintNo || '—'}</span> },
    { key: 'docketNo', label: 'Docket', render: (r) => <span className="mono small">{r.docketNo || '—'}</span> },
    { key: 'vehicleNo', label: 'Vehicle', render: (r) => r.vehicleNo || '—' },
    { key: 'client', label: 'Client', render: (r) => r.client || '—' },
    { key: 'assignedUserId', label: 'Assigned' },
    { key: 'odo', label: 'Start odo', render: (r) => <Odo value={r.startOdometer} unit={r.odometerUnit} /> },
    { key: 'proof', label: 'Start/stop proof', render: (r) => <ProofRow task={r} /> },
    { key: 'downtime', label: 'Downtime', render: (r) => fmtMinutes(r.downtimeMinutes) },
    {
      key: 'status', label: 'Status',
      render: (r) => (
        <span className="row" style={{ gap: 6 }}>
          <span className={`badge ${statusTone(r.displayStatus || r.status)}`}>{r.displayStatus || r.status}</span>
          {r.status === 'OnHold' ? <span className="badge warn">Pending approval{r.holdCategory ? `: ${r.holdCategory}` : ''}</span> : null}
        </span>
      )
    },
    { key: 'elapsed', label: 'Elapsed', render: (r) => elapsed(r, now) },
    {
      key: 'holdElapsed', label: 'On hold',
      render: (r) => {
        const h = holdElapsed(r, now);
        if (h === '—') return <span className="muted">—</span>;
        const over = r.holdToStopMinutes && Math.round((now - new Date(r.holdStartedAt).getTime()) / 60000) > r.holdToStopMinutes;
        return <span className={`badge ${over ? 'bad' : 'warn'}`}>{h}{over ? ' · over TAT' : ''}</span>;
      }
    },
    {
      key: 'parts', label: 'Parts',
      render: (r) => {
        const s = r.partsExtractStatus || 'NONE';
        const tone = s === 'PENDING' ? 'warn' : s === 'DONE' ? 'ok' : 'neutral';
        return <span className={`badge ${tone}`}>{s}</span>;
      }
    },
    { key: 'plateSource', label: 'Plate src', render: (r) => r.plateSource || '—' },
    { key: 'updatedBy', label: 'Last edit', render: (r) => r.updatedByName || r.updatedBy || '—' },
    {
      key: 'actions', label: 'Actions',
      render: (r) => (
        <div className="row" style={{ gap: 6 }}>
          {r.status !== 'Completed' && r.status !== 'Cancelled'
            ? <Btn size="sm" variant="ghost" onClick={() => { setEditing(r); setModalOpen(true); }}>Edit</Btn> : null}
          {checkedIn && (r.status === 'InProgress' || r.delayed)
            ? <Btn size="sm" variant="ghost" onClick={() => requestHold(r)}>Hold</Btn> : null}
        </div>
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [checkedIn, now]);

  return (
    <>
      <PageHeader
        title="Job Cards"
        subtitle="Create, update and hold field jobs with TAT tracking"
        actions={<Btn size="sm" onClick={() => { setEditing(null); setModalOpen(true); }}>New job</Btn>}
      />

      <div className="jobs-layout">
      <Card pad={false} actions={

          <div className="row">
            <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 150 }}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={type} onChange={(e) => setType(e.target.value)} style={{ width: 140 }}>
              <option value="">All types</option>
              <option value="FIELD_SERVICE">Field service</option>
              <option value="HUB_REPAIR">Hub repair</option>
            </select>
            <input placeholder="Search job / vehicle / client / notes" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 260 }} />
            <Btn size="sm" variant="ghost" disabled={!status && !type && !search} onClick={() => { setStatus(''); setType(''); setSearch(''); }}>Clear</Btn>
          </div>
        }>
        {error ? <div className="hint-banner" style={{ margin: 16 }}>{error.message}</div> : null}
        {loading ? <Spinner label="Loading job cards…" /> : (
          <div style={{ padding: 16 }}>
            {rows.length ? (
              <div className="jobs-list">
                {rows.map((r) => (
                  <button key={r.jobId} type="button" className={`job-row ${selected && String(selected.jobId) === String(r.jobId) ? 'active' : ''}`} onClick={() => setSelectedId(String(r.jobId))}>
                    <div className="job-row-top">
                      <strong>{r.jobId}</strong>
                      <span className={`badge ${statusTone(r.displayStatus || r.status)}`}>{r.displayStatus || r.status}</span>
                    </div>
                    <div className="job-row-sub">{[r.vehicleNo, r.client].filter(Boolean).join(' · ') || 'Unassigned job'}</div>
                    <div className="job-row-meta mono small">{r.complaintNo || '—'} · {r.assignedUserId || '—'}</div>
                  </button>
                ))}
              </div>
            ) : (
              <Empty>No job cards.</Empty>
            )}
          </div>
        )}
      </Card>

      {selected ? (
        <div className="jobs-detail-sticky">
          <Card
            title={`Job ${selected.jobId}`}
            className="jobs-detail-card"
            actions={
              <div className="row" style={{ gap: 6 }}>
                <Btn size="sm" variant="ghost" onClick={() => { setEditing(selected); setModalOpen(true); }}>Edit</Btn>
                <Btn size="sm" variant="ghost" onClick={() => setSelectedId('')}>Close</Btn>
              </div>
            }
          >
            <JobDetail
              task={selected}
              now={now}
              checkedIn={checkedIn}
              onEdit={(t) => { setEditing(t); setModalOpen(true); }}
              onHold={(t) => requestHold(t)}
              onResume={async (t) => {
                try {
                  await call('jobHoldResume', { jobId: t.jobId, note: 'Resumed from job detail' });
                  toast.push('Job resumed.', 'ok');
                  reload();
                } catch (err) { toast.push(err.message, 'bad'); }
              }}
              onClose={() => setSelectedId('')}
              onOpenTech={(techId) => { try { onNavigate?.('person360'); } catch (_) { } }}
              onOpenVehicle={(vehId) => { try { onNavigate?.('vehicles'); } catch (_) { } }}
              managerReady={selectedReady}
              missingFields={selectedMissing}
              onNewRepair={(t) => { setRepairJob(t); setRepairOpen(true); }}
              onSubmitTFR={(t) => { void submitTFR(t); }}
            />
          </Card>
        </div>
      ) : null}
      </div>

      <JobModal
        open={modalOpen}
        task={editing}
        session={session}
        checkedIn={checkedIn}
        onClose={() => setModalOpen(false)}
        onSaved={() => { setModalOpen(false); reload(); }}
      />
      {repairOpen && repairJob ? (
        <RepairCreate toast={toast} jobCardId={repairJob.recordId || repairJob.id} onClose={() => setRepairOpen(false)} onCreated={() => { setRepairOpen(false); reload(); }} />
      ) : null}
    </>
  );
}

function JobModal({ open, task, session, checkedIn, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(task && task.jobId);
  const [form, setForm] = useState({ remarks: task?.remarks || '', hub: task?.hubName || '', endOdometer: task && task.endOdometer != null ? String(task.endOdometer) : '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const value = (k) => (form[k] !== undefined ? form[k] : (task?.[k] ?? ''));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save() {
    const targetStatus = value('status') || 'Open';
    if (!editing && !checkedIn) {
      setMsg('Complete photo check-in before creating a job.');
      return;
    }
    if (targetStatus === 'InProgress' && !checkedIn) {
      setMsg('Complete photo check-in before starting a job.');
      return;
    }
    setBusy(true); setMsg('');
    const payload = {
      client: value('client'),
      hub: value('hub') || session.hub || '',
      assignedUserId: value('assignedUserId'),
      vehicleNo: value('vehicleNo'),
      status: targetStatus,
      checkedIn,
      delayCategory: value('delayCategory'),
      delayReason: value('delayReason'),
      checklist: value('checklist'),
      partsUsed: value('partsUsed'),
      serviceNotes: value('serviceNotes'),
      rootCause: value('rootCause'),
      resolutionNotes: value('resolutionNotes')
    };
    try {
      if (editing) {
        payload.jobId = task.jobId;
        payload.expectedVersion = task.version || task.expectedVersion || 1;
        await call('updateTaskStatus', payload);
        toast.push('Job updated.', 'ok');
      } else {
        await call('saveTask', payload);
        toast.push('Job created.', 'ok');
      }
      onSaved();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function applySmartFill(fields) {
    if (!fields || typeof fields !== "object") return;
    setForm((f) => ({ ...f, ...fields }));
    toast.push("Fields filled from voice.", "ok");
  }

  return (
    <Modal open={open} wide title={editing ? `Edit ${task.jobId}` : 'New job card'} onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><SmartFillButton schema={JOB_FIELDS_SCHEMA} onFields={applySmartFill} disabled={busy} /><Btn onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save job'}</Btn></>}>
      <div className="form-grid">
        <Field label="Client"><input value={value('client')} onChange={set('client')} /></Field>
        <Field label="Hub"><input value={value('hub')} onChange={set('hub')} placeholder={session.hub || 'HUB'} /></Field>
        <Field label="Assigned user id"><input value={value('assignedUserId')} onChange={set('assignedUserId')} /></Field>
        <Field label="Vehicle no"><input value={value('vehicleNo')} onChange={set('vehicleNo')} /></Field>
        <Field label="Status">
          <select value={value('status') || 'Open'} onChange={set('status')}>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Delay category">
          <select value={value('delayCategory')} onChange={set('delayCategory')}>
            <option value="">— none —</option>
            {HOLD_CATEGORIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Delay reason"><VoiceTextInput value={value('delayReason')} onChange={set('delayReason')} /></Field>
        <Field label="Root cause"><VoiceTextInput value={value('rootCause')} onChange={set('rootCause')} /></Field>
        <Field label="Checklist"><input value={value('checklist')} onChange={set('checklist')} placeholder="Comma separated" /></Field>
        <Field label="Parts used"><input value={value('partsUsed')} onChange={set('partsUsed')} /></Field>
        <Field label="Service notes"><VoiceTextarea value={value('serviceNotes')} onChange={set('serviceNotes')} rows="2" /></Field>
        <Field label="Remarks"><VoiceTextarea value={value('remarks')} onChange={set('remarks')} rows="2" /></Field>
        <Field label="Resolution notes"><VoiceTextarea value={value('resolutionNotes')} onChange={set('resolutionNotes')} rows="2" /></Field>
      </div>
      {editing ? (
        <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: 'var(--m-card, rgba(255,255,255,0.06))' }}>
          <div className="small muted" style={{ marginBottom: 8, fontWeight: 700 }}>Job timing</div>
          <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
            <div>
              <Field label="End odo (km)"><input type="number" value={value('endOdometer')} onChange={set('endOdometer')} /></Field>
            </div>
            <div><span className="muted small">Start</span><strong style={{ display: 'block' }}>{task.startTime ? fmtAt(task.startTime) : 'N/A'}</strong></div>
            <div><span className="muted small">End</span><strong style={{ display: 'block' }}>{task.endTime ? fmtAt(task.endTime) : task.turnaroundMinutes ? fmtMinutes(task.turnaroundMinutes) : 'N/A'}</strong></div>
            <div><span className="muted small">Elapsed</span><strong style={{ display: 'block' }}>{elapsed(task, Date.now())}</strong></div>
          </div>
        </div>
      ) : null}
      {msg ? <div className="login-msg">{msg}</div> : null}
    </Modal>
  );
}

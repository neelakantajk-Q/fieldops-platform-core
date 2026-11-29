import { useState } from 'react';
import { call } from '../api.js';
import { fieldopsPost } from '../lib/fieldops.js';

const JOB_FLOW = {
  Open: ['InProgress', 'OnHold', 'Cancelled'],
  InProgress: ['OnHold', 'Completed', 'Cancelled'],
  OnHold: ['InProgress', 'Cancelled'],
  Completed: [], Cancelled: []
};
const REPAIR_FLOW = {
  INTAKE: ['DIAGNOSIS', 'CANCELLED'],
  DIAGNOSIS: ['APPROVAL', 'IN_REPAIR', 'CANCELLED'],
  APPROVAL: ['IN_REPAIR', 'CANCELLED'],
  IN_REPAIR: ['QA', 'CANCELLED'],
  QA: ['RELEASED', 'IN_REPAIR', 'CANCELLED'],
  RELEASED: [], CANCELLED: []
};
const CAPA_FLOW = {
  OPEN: ['INVESTIGATING', 'CLOSED'],
  INVESTIGATING: ['ACTION_PLANNED', 'CLOSED'],
  ACTION_PLANNED: ['VERIFIED', 'CLOSED'],
  VERIFIED: ['CLOSED'],
  RESOLVED: ['CLOSED'],
  CLOSED: []
};
const CUSTODY_FLOW = {
  OPEN: ['ACKNOWLEDGED', 'DISPUTED', 'CLOSED'],
  ACKNOWLEDGED: ['CLOSED'],
  DISPUTED: ['ACKNOWLEDGED', 'CLOSED'],
  CLOSED: []
};
const HOLD_CATEGORIES = ['Spare Parts', 'Customer Unavailable', 'Access Issue', 'Vehicle Breakdown', 'Weather', 'Other'];

export function ModuleActions({ module, row, checkedIn, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const [to, setTo] = useState('');
  const [holdCategory, setHoldCategory] = useState(HOLD_CATEGORIES[0]);
  const [holdReason, setHoldReason] = useState('');
  const [status, setStatus] = useState(String((row && (row.status || row.stage)) || ''));

  if (!row || !module) return null;

  async function run(fn, success) {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      setMsg(success);
      setNote('');
      if (onDone) onDone();
    } catch (err) {
      setMsg(err.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  if (module.id === 'jobs') {
    const current = String(row.status || '');
    const options = JOB_FLOW[current] || [];
    const selected = options.indexOf(status) >= 0 ? status : options[0] || current;
    return (
      <div className="m-actions">
        <div className="m-actions-title">Change status</div>
        {options.length ? (
          <>
            <label className="m-field"><span>Status</span>
              <select value={selected} onChange={(e) => setStatus(e.target.value)}>
                {options.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            {selected === 'OnHold' ? (
              <>
                <label className="m-field"><span>Hold category</span>
                  <select value={holdCategory} onChange={(e) => setHoldCategory(e.target.value)}>
                    {HOLD_CATEGORIES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
                <label className="m-field"><span>Hold reason</span>
                  <input value={holdReason} onChange={(e) => setHoldReason(e.target.value)} />
                </label>
              </>
            ) : null}
            <button type="button" className="m-btn primary" disabled={busy}
              onClick={() => run(() => call('updateTaskStatus', {
                jobId: row.jobId,
                status: selected,
                checkedIn,
                delayCategory: selected === 'OnHold' ? holdCategory : '',
                delayReason: selected === 'OnHold' ? holdReason : ''
              }), 'Job updated.')}>
              {busy ? 'Saving…' : 'Update job'}
            </button>
          </>
        ) : <p className="m-note">This job is read-only.</p>}
        {msg ? <p className="m-note">{msg}</p> : null}
      </div>
    );
  }

  if (module.id === 'pending') {
    const pending = row.status === 'Pending';
    const options = pending ? ['Approve', 'Reject'] : (row.status === 'OnHold' ? ['Resume'] : []);
    const selected = options.indexOf(status) >= 0 ? status : options[0] || '';
    return (
      <div className="m-actions">
        <div className="m-actions-title">Hold decision</div>
        {options.length ? (
          <>
            <p className="m-note">{pending ? 'Approval keeps the job on hold. Rejection resumes work.' : 'Resume returns the job to In Progress.'}</p>
            <label className="m-field"><span>Decision</span>
              <select value={selected} onChange={(e) => setStatus(e.target.value)}>
                {options.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className="m-field"><span>Note</span>
              <textarea rows="2" value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button type="button" className="m-btn primary" disabled={busy}
              onClick={() => run(() => selected === 'Resume'
                ? call('jobHoldResume', { jobId: row.jobId, note })
                : call('jobHoldDecision', { jobId: row.jobId, decision: selected, note }),
              selected === 'Resume' ? 'Job resumed.' : `Hold ${selected.toLowerCase()}d.`)}>
              {busy ? 'Saving…' : 'Submit decision'}
            </button>
          </>
        ) : <p className="m-note">No action available for this record.</p>}
        {msg ? <p className="m-note">{msg}</p> : null}
      </div>
    );
  }

  const flow = module.id === 'repairs' ? REPAIR_FLOW
    : module.id === 'capa' ? CAPA_FLOW
      : module.id === 'custody' ? CUSTODY_FLOW : null;
  if (!flow) return null;
  const current = String(row.stage || row.status || '');
  const options = flow[current] || [];
  const selected = options.indexOf(to) >= 0 ? to : options[0] || '';
  const path = module.id === 'repairs' ? '/api/fieldops/repair/transition'
    : module.id === 'capa' ? '/api/fieldops/capa/transition'
      : '/api/fieldops/custody/transition';
  return (
    <div className="m-actions">
      <div className="m-actions-title">Move to next stage</div>
      {options.length ? (
        <>
          <label className="m-field"><span>Next stage</span>
            <select value={selected} onChange={(e) => setTo(e.target.value)}>
              {options.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="m-field"><span>Note</span>
            <textarea rows="2" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="button" className="m-btn primary" disabled={busy}
            onClick={() => run(() => fieldopsPost(path, { id: row.id, to: selected, note }), 'Stage updated.')}>
            {busy ? 'Saving…' : 'Update stage'}
          </button>
        </>
      ) : <p className="m-note">No further transitions from this stage.</p>}
      {msg ? <p className="m-note">{msg}</p> : null}
    </div>
  );
}

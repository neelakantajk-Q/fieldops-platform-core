import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Btn, Card, Field, Modal, PageHeader, Spinner, Stat, Table, Tabs, useAsync, useToast } from '../components.jsx';
import { CustomFieldsForm } from '../components/CustomFieldsForm.jsx';
import { fieldopsPost, listRecords } from '../lib/fieldops.js';

const HANDOFFS = [
  { id: 'ISSUE_BUFFER', label: 'Issue buffer to customer', purpose: 'BUFFER_HANDOFF' },
  { id: 'PICKUP_ORIGINAL', label: 'Pick up original from customer', purpose: 'ORIGINAL_TRANSPORT' },
  { id: 'ORIGINAL_TO_HUB', label: 'Transport original to hub', purpose: 'ORIGINAL_TRANSPORT' },
  { id: 'HUB_TO_SUPPLIER', label: 'Send original to supplier', purpose: 'ORIGINAL_TRANSPORT' },
  { id: 'SUPPLIER_TO_HUB', label: 'Receive original from supplier', purpose: 'ORIGINAL_TRANSPORT' },
  { id: 'HUB_TO_DEALER', label: 'Return original to dealer', purpose: 'ORIGINAL_TRANSPORT' },
  { id: 'DEALER_TO_CUSTOMER', label: 'Hand buffer to customer', purpose: 'CUSTOMER_HANDOVER' },
  { id: 'BUFFER_RETURN', label: 'Return buffer from customer', purpose: 'BUFFER_HANDOFF' }
];

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function AssetChain() {
  const toast = useToast();
  const [tab, setTab] = useState('assets');
  const assets = useAsync(() => fieldopsPost('/api/fieldops/repair-chain/assets'), []);
  const movements = useAsync(() => fieldopsPost('/api/fieldops/repair-chain/movements'), []);
  const digest = useAsync(() => fieldopsPost('/api/fieldops/repair-chain/digest'), []);
  const tokens = useAsync(() => fieldopsPost('/api/fieldops/public-tokens/list'), []);
  const dealers = useAsync(() => listRecords('dealers'), []);
  const [qrs, setQrs] = useState({});

  const reload = () => { assets.reload(); movements.reload(); digest.reload(); };
  const assetRows = (assets.data && assets.data.items) || [];
  const moveRows = (movements.data && movements.data.items) || [];
  const tokenRows = (tokens.data && tokens.data.items) || [];
  const dealerRows = dealers.data || [];

  useEffect(() => {
    let live = true;
    async function build() {
      const next = {};
      for (const t of tokenRows) {
        const url = window.location.origin + '/' + t.url;
        try { next[t.id] = await QRCode.toDataURL(url, { width: 240, margin: 1 }); }
        catch (err) { next[t.id] = ''; }
      }
      if (live) setQrs(next);
    }
    build();
    return () => { live = false; };
  }, [tokens.data]);

  return (
    <PageHeader title="Repair asset chain" subtitle="Serial-level buffer/original custody, hashed dealer handoffs and pendency digest">
      <Tabs
        tabs={[
          { id: 'assets', label: 'Assets' }, { id: 'movements', label: 'Movements' },
          { id: 'handoff', label: 'Handoff / OTP' }, { id: 'digest', label: 'Pendency digest' },
          { id: 'qr', label: 'Complaint QR' }
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'assets' ? <AssetsTab assets={assetRows} loading={assets.loading} dealers={dealerRows} toast={toast} reload={reload} /> : null}
      {tab === 'movements' ? (
        <Card title={`${moveRows.length} movement(s)`}>
          {movements.loading ? <Spinner label="Loading movements…" /> : null}
          <Table
            columns={[
              { key: 'type', label: 'Movement', render: (r) => r.type || '—' },
              { key: 'serial', label: 'Serial', render: (r) => r.serialNo || '—' },
              { key: 'debit', label: 'From', render: (r) => r.debit || '—' },
              { key: 'credit', label: 'To', render: (r) => r.credit || '—' },
              { key: 'status', label: 'Status', render: (r) => <span className={r.late ? 'badge bad' : 'badge'}>{r.status || '—'}</span> },
              { key: 'due', label: 'Due', render: (r) => (r.dueAt ? String(r.dueAt).slice(0, 16).replace('T', ' ') : '—') },
              { key: 'completed', label: 'Completed', render: (r) => (r.completedAt ? String(r.completedAt).slice(0, 16).replace('T', ' ') : '—') }
            ]}
            rows={moveRows}
            rowKey={(r) => r.id}
            empty="No asset movements yet."
          />
        </Card>
      ) : null}
      {tab === 'handoff' ? <HandoffTab dealers={dealerRows} toast={toast} reload={reload} /> : null}
      {tab === 'digest' ? <DigestTab data={digest.data} loading={digest.loading} reload={digest.reload} /> : null}
      {tab === 'qr' ? <QrTab tokens={tokenRows} qrs={qrs} toast={toast} reload={tokens.reload} dealers={dealerRows} /> : null}
    </PageHeader>
  );
}

function AssetsTab({ assets, loading, dealers, toast, reload }) {
  const [register, setRegister] = useState({ jobCardId: '', dealerId: '', partCode: '', partName: '', serialNo: '', model: '', serialPhotoUrl: '', customFields: {} });
  const [convert, setConvert] = useState({ serialNo: '', reason: '' });
  const [customEdit, setCustomEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const upd = (k, v) => setRegister((f) => Object.assign({}, f, { [k]: v }));
  const dealerName = (id) => {
    const d = dealers.find((x) => String(x.id) === String(id));
    return d ? d.name || d.dealer_code || d.id : id || '—';
  };

  const registerAsset = async () => {
    setBusy(true);
    try {
      await fieldopsPost('/api/fieldops/repair-chain/create-buffer', register);
      toast.push('Buffer serial registered', 'ok');
      reload();
    } catch (e) { toast.push(e.message, 'bad'); }
    finally { setBusy(false); }
  };

  const convertAsset = async () => {
    setBusy(true);
    try {
      await fieldopsPost('/api/fieldops/repair-chain/convert', convert);
      toast.push('Buffer converted to permanent', 'ok');
      reload();
    } catch (e) { toast.push(e.message, 'bad'); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Card title="Register buffer / original serial">
        <div className="grid cols-3">
          <Field label="Job card id"><input value={register.jobCardId} onChange={(e) => upd('jobCardId', e.target.value)} /></Field>
          <Field label="Dealer">
            <select value={register.dealerId} onChange={(e) => upd('dealerId', e.target.value)}>
              <option value="">Hub stock</option>
              {dealers.map((d) => <option key={d.id} value={d.id}>{d.name || d.dealer_code || d.id}</option>)}
            </select>
          </Field>
          <Field label="Asset role">
            <select value={register.assetRole || 'BUFFER'} onChange={(e) => upd('assetRole', e.target.value)}>
              <option value="BUFFER">Buffer</option>
              <option value="ORIGINAL">Original</option>
            </select>
          </Field>
        </div>
        <div className="grid cols-3">
          <Field label="Part code"><input value={register.partCode} onChange={(e) => upd('partCode', e.target.value)} /></Field>
          <Field label="Part name"><input value={register.partName} onChange={(e) => upd('partName', e.target.value)} /></Field>
          <Field label="Model"><input value={register.model} onChange={(e) => upd('model', e.target.value)} /></Field>
        </div>
        <Field label="Serial number"><input value={register.serialNo} onChange={(e) => upd('serialNo', e.target.value)} /></Field>
        <Field label="Serial photo data URL"><input value={register.serialPhotoUrl} onChange={(e) => upd('serialPhotoUrl', e.target.value)} placeholder="data:image/jpeg;base64,..." /></Field>
        <CustomFieldsForm entity="REPAIR_ASSET" value={register.customFields} onChange={(v) => upd('customFields', v)} title="Asset metadata" />
        <Btn onClick={registerAsset} disabled={busy || !register.serialNo.trim()}>Register serial</Btn>
      </Card>
      <Card title="Convert buffer to permanent">
        <div className="grid cols-2">
          <Field label="Serial number"><input value={convert.serialNo} onChange={(e) => setConvert((f) => Object.assign({}, f, { serialNo: e.target.value }))} /></Field>
          <Field label="Decision / reason"><input value={convert.reason} onChange={(e) => setConvert((f) => Object.assign({}, f, { reason: e.target.value }))} /></Field>
        </div>
        <Btn variant="ghost" onClick={convertAsset} disabled={busy || !convert.serialNo.trim() || !convert.reason.trim()}>Convert</Btn>
      </Card>
      <Card title={`${assets.length} serial asset(s)`}>
        {loading ? <Spinner label="Loading assets…" /> : null}
        <Table
          columns={[
            { key: 'serial', label: 'Serial', render: (r) => r.serialNo || '—' },
            { key: 'part', label: 'Part', render: (r) => r.partCode || '—' },
            { key: 'role', label: 'Role', render: (r) => r.assetRole || '—' },
            { key: 'dealer', label: 'Dealer', render: (r) => dealerName(r.dealerId) },
            { key: 'state', label: 'State', render: (r) => <span className={r.late ? 'badge bad' : 'badge'}>{r.state || '—'}</span> },
            { key: 'custodian', label: 'Custodian', render: (r) => r.custodianType || '—' },
            { key: 'due', label: 'Transport due', render: (r) => (r.dueAt ? String(r.dueAt).slice(0, 16).replace('T', ' ') : '—') },
            { key: 'permanent', label: 'Permanent', render: (r) => (r.permanent ? 'Yes' : 'No') },
            { key: 'fields', label: '', render: (r) => <Btn size="sm" variant="ghost" onClick={() => setCustomEdit({ id: r.id, serialNo: r.serialNo, customFields: r.customFields || {} })}>Fields</Btn> }
          ]}
          rows={assets}
          rowKey={(r) => r.id}
          empty="No serial assets registered yet."
        />
      </Card>
      {customEdit ? (
        <Modal open title={`Asset metadata · ${customEdit.serialNo || customEdit.id}`} onClose={() => setCustomEdit(null)}
          footer={<div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <Btn variant="ghost" onClick={() => setCustomEdit(null)}>Cancel</Btn>
            <Btn onClick={async () => {
              try {
                await fieldopsPost('/api/fieldops/repair-chain/custom-set', { kind: 'asset', id: customEdit.id, customFields: customEdit.customFields });
                toast.push('Asset metadata saved', 'ok');
                setCustomEdit(null);
                reload();
              } catch (e) { toast.push(e.message, 'bad'); }
            }}>Save</Btn>
          </div>}>
          <CustomFieldsForm entity="REPAIR_ASSET" value={customEdit.customFields}
            onChange={(v) => setCustomEdit((f) => ({ ...f, customFields: v }))} />
        </Modal>
      ) : null}
    </>
  );
}

function HandoffTab({ dealers, toast, reload }) {
  const [form, setForm] = useState({
    handoff: 'ISSUE_BUFFER', jobCardId: '', dealerId: '', assetId: '', serialNo: '',
    evidencePhotoUrl: '', serialPhotoUrl: '', notes: '', customFields: {}
  });
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const upd = (k, v) => setForm((f) => Object.assign({}, f, { [k]: v }));
  const spec = HANDOFFS.find((h) => h.id === form.handoff) || HANDOFFS[0];

  const start = async () => {
    setBusy(true);
    try {
      const res = await fieldopsPost('/api/fieldops/repair-chain/challenge', {
        origin: 'WEB', handoff: form.handoff, purpose: spec.purpose,
        recipientType: 'DEALER', recipientId: form.dealerId,
        jobCardId: form.jobCardId, assetId: form.assetId, serialNo: form.serialNo,
        evidencePhotoUrl: form.evidencePhotoUrl, notes: form.notes, refId: form.jobCardId
      });
      setChallenge(res);
      setCode('');
      toast.push('Challenge created. Send the hidden SMS from the Android app, then enter the dealer-shared code.', 'info');
    } catch (e) { toast.push(e.message, 'bad'); }
    finally { setBusy(false); }
  };

  const confirm = async () => {
    if (!challenge || !code.trim()) return;
    setBusy(true);
    try {
      const hash = await sha256Hex(challenge.salt + code.trim());
      await fieldopsPost('/api/fieldops/repair-chain/commit-challenge', { challengeId: challenge.challengeId, codeHash: hash });
      const res = await fieldopsPost('/api/fieldops/repair-chain/handoff', Object.assign({}, form, {
        challengeId: challenge.challengeId, codeHash: hash
      }));
      toast.push(res.late ? 'Handoff recorded as overdue; manager processing assigned.' : 'Handoff verified and recorded.', 'ok');
      setChallenge(null);
      setCode('');
      reload();
    } catch (e) { toast.push(e.message, 'bad'); }
    finally { setBusy(false); }
  };

  return (
    <Card title="Dealer-verified handoff">
      <div className="grid cols-2">
        <Field label="Handoff">
          <select value={form.handoff} onChange={(e) => upd('handoff', e.target.value)}>
            {HANDOFFS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
          </select>
        </Field>
        <Field label="Dealer">
          <select value={form.dealerId} onChange={(e) => upd('dealerId', e.target.value)}>
            <option value="">Select dealer…</option>
            {dealers.map((d) => <option key={d.id} value={d.id}>{d.name || d.dealer_code || d.id}</option>)}
          </select>
        </Field>
      </div>
      <div className="grid cols-3">
        <Field label="Job card id"><input value={form.jobCardId} onChange={(e) => upd('jobCardId', e.target.value)} /></Field>
        <Field label="Asset id"><input value={form.assetId} onChange={(e) => upd('assetId', e.target.value)} /></Field>
        <Field label="Or serial number"><input value={form.serialNo} onChange={(e) => upd('serialNo', e.target.value)} /></Field>
      </div>
      <Field label="Serial-number photo data URL"><input value={form.evidencePhotoUrl} onChange={(e) => upd('evidencePhotoUrl', e.target.value)} placeholder="Required for transport to hub" /></Field>
      <Field label="Notes"><textarea rows={2} value={form.notes} onChange={(e) => upd('notes', e.target.value)} /></Field>
      <CustomFieldsForm entity="REPAIR_MOVEMENT" value={form.customFields} onChange={(v) => upd('customFields', v)} title="Movement metadata" />
      <Btn onClick={start} disabled={busy || !form.dealerId || (!form.assetId && !form.serialNo)}>Create challenge</Btn>
      {challenge ? (
        <div className="hint-banner" style={{ marginTop: 12 }}>
          <div>Challenge: {challenge.challengeId}</div>
          <div>Recipient: {challenge.recipientPhoneMasked || '—'} · Expires {String(challenge.expiresAt).slice(0, 16).replace('T', ' ')}</div>
          <div>Send the hidden SMS from the Android app, then enter the code the dealer shares.</div>
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit dealer code" maxLength={6} />
            <Btn onClick={confirm} disabled={busy || code.trim().length < 4}>Verify &amp; record</Btn>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function DigestTab({ data, loading, reload }) {
  const counts = (data && data.counts) || {};
  return (
    <Card title="Negative-impact pendency digest" actions={<Btn variant="ghost" size="sm" onClick={reload}>Refresh</Btn>}>
      {loading ? <Spinner label="Loading digest…" /> : null}
      <div className="kpi-grid">
        <Stat label="Pending complaints" value={counts.pendingComplaints || 0} tone="warn" />
        <Stat label="Pending repairs" value={counts.pendingRepairs || 0} />
        <Stat label="Jobs on hold" value={counts.jobsOnHold || 0} tone="warn" />
        <Stat label="Overdue assets" value={counts.overdueAssets || 0} tone="bad" />
      </div>
      <div className="grid cols-2">
        <div>
          <h3>Unresolved escalations</h3>
          {((data && data.pendingComplaints) || []).map((r) => (
            <div key={r.id} className="list-row"><strong>{r.complaintNo}</strong> · {r.description}</div>
          ))}
          {!((data && data.pendingComplaints) || []).length ? <div className="muted">No pending complaints.</div> : null}
        </div>
        <div>
          <h3>Overdue serials</h3>
          {((data && data.overdueAssets) || []).map((r) => (
            <div key={r.id} className="list-row"><strong>{r.serialNo}</strong> · {r.movementType} · due {String(r.dueAt).slice(0, 16)}</div>
          ))}
          {!((data && data.overdueAssets) || []).length ? <div className="muted">No overdue serials.</div> : null}
        </div>
      </div>
    </Card>
  );
}

function QrTab({ tokens, qrs, toast, reload, dealers }) {
  const [form, setForm] = useState({ audience: 'CUSTOMER', label: '', dealerId: '', hubId: '' });
  const [busy, setBusy] = useState(false);
  const upd = (k, v) => setForm((f) => Object.assign({}, f, { [k]: v }));

  const create = async () => {
    setBusy(true);
    try {
      const r = await fieldopsPost('/api/fieldops/public-tokens/create', form);
      toast.push('Complaint QR token created: ' + r.token, 'ok');
      reload();
    } catch (e) { toast.push(e.message, 'bad'); }
    finally { setBusy(false); }
  };

  const revoke = async (id) => {
    try {
      await fieldopsPost('/api/fieldops/public-tokens/revoke', { id });
      toast.push('Token revoked', 'ok');
      reload();
    } catch (e) { toast.push(e.message, 'bad'); }
  };

  return (
    <>
      <Card title="Create complaint QR token">
        <div className="grid cols-4">
          <Field label="Audience">
            <select value={form.audience} onChange={(e) => upd('audience', e.target.value)}>
              <option value="CUSTOMER">Customer</option>
              <option value="DEALER">Dealer</option>
            </select>
          </Field>
          <Field label="Label"><input value={form.label} onChange={(e) => upd('label', e.target.value)} /></Field>
          <Field label="Dealer">
            <select value={form.dealerId} onChange={(e) => upd('dealerId', e.target.value)}>
              <option value="">Any dealer</option>
              {dealers.map((d) => <option key={d.id} value={d.id}>{d.name || d.dealer_code || d.id}</option>)}
            </select>
          </Field>
          <Field label="Hub id"><input value={form.hubId} onChange={(e) => upd('hubId', e.target.value)} /></Field>
        </div>
        <Btn onClick={create} disabled={busy}>Create QR</Btn>
      </Card>
      <Card title="Printable complaint QR labels">
        <div className="qr-grid">
          {tokens.map((t) => (
            <div key={t.id} className="qr-card">
              {qrs[t.id] ? <img src={qrs[t.id]} alt={t.token} /> : <Spinner label="QR…" />}
              <div><strong>{t.label || t.audience}</strong></div>
              <div className="muted">{t.token}</div>
              <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
                <Btn size="sm" variant="ghost" onClick={() => window.print()}>Print</Btn>
                {t.status === 'ACTIVE' ? <Btn size="sm" variant="ghost" onClick={() => revoke(t.id)}>Revoke</Btn> : null}
              </div>
            </div>
          ))}
          {!tokens.length ? <div className="muted">No complaint QR tokens yet.</div> : null}
        </div>
      </Card>
    </>
  );
}

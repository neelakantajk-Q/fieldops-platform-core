import { useState } from 'react';
import { Btn, Field, PageHeader, Spinner, useToast } from '../components.jsx';
import { fieldopsPost } from '../lib/fieldops.js';

function readToken() {
  const raw = String(window.location.hash || '').split('?')[1] || '';
  return new URLSearchParams(raw).get('token') || '';
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.readAsDataURL(file);
  });
}

export default function PublicComplaint() {
  const toast = useToast();
  const [token, setToken] = useState(readToken());
  const [form, setForm] = useState({
    name: '', phone: '', plateNo: '', vin: '', category: 'PRODUCT', urgency: 'NORMAL', description: ''
  });
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const upd = (k, v) => setForm((f) => Object.assign({}, f, { [k]: v }));

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fieldopsPost('/api/fieldops/public/complaint', Object.assign({}, form, { token, photos }));
      setResult(res);
      toast.push(res.duplicate ? 'Complaint already recorded.' : 'Complaint registered.', 'ok');
    } catch (e) {
      setError(e.message || 'Could not submit complaint.');
      toast.push(e.message || 'Could not submit complaint.', 'bad');
    } finally { setBusy(false); }
  };

  if (result) {
    return (
      <div className="content" style={{ padding: 16, maxWidth: 720, margin: '0 auto' }}>
        <PageHeader title="Complaint registered" subtitle="Escalated directly to the company" />
        <div className="card">
          <div style={{ fontSize: 18, fontWeight: 700 }}>{result.complaintNo || '—'}</div>
          <p className="muted">{result.message || 'All managers have been notified.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="content" style={{ padding: 16, maxWidth: 720, margin: '0 auto' }}>
      <PageHeader title="Customer / Dealer complaint" subtitle="Direct escalation to FieldOps — no app or login required" />
      <div className="card" style={{ display: 'grid', gap: 12 }}>
        <Field label="QR token"><input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Scan the printed QR" /></Field>
        <div className="grid cols-2">
          <Field label="Your name"><input value={form.name} onChange={(e) => upd('name', e.target.value)} /></Field>
          <Field label="Phone"><input value={form.phone} onChange={(e) => upd('phone', e.target.value)} /></Field>
        </div>
        <div className="grid cols-2">
          <Field label="Vehicle / plate"><input value={form.plateNo} onChange={(e) => upd('plateNo', e.target.value)} /></Field>
          <Field label="VIN"><input value={form.vin} onChange={(e) => upd('vin', e.target.value)} /></Field>
        </div>
        <div className="grid cols-2">
          <Field label="Category">
            <select value={form.category} onChange={(e) => upd('category', e.target.value)}>
              {['PRODUCT', 'SERVICE', 'WARRANTY', 'BILLING', 'OTHER'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Urgency">
            <select value={form.urgency} onChange={(e) => upd('urgency', e.target.value)}>
              {['LOW', 'NORMAL', 'HIGH'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Problem"><textarea rows={4} value={form.description} onChange={(e) => upd('description', e.target.value)} /></Field>
        <Field label="Photos (up to 3)">
          <input type="file" accept="image/*" multiple onChange={async (e) => {
            const files = Array.from(e.target.files || []).slice(0, 3);
            setPhotos(await Promise.all(files.map(readFile)));
          }} />
        </Field>
        {error ? <div className="hint-banner">{error}</div> : null}
        <Btn onClick={submit} disabled={busy || !token.trim() || !form.description.trim()}>
          {busy ? <Spinner label="Submitting…" /> : 'Submit complaint'}
        </Btn>
      </div>
    </div>
  );
}

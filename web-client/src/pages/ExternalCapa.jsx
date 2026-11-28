import { useEffect, useState } from 'react';
import { Btn, Field, PageHeader, Spinner, useToast } from '../components.jsx';
import { fieldopsPost } from '../lib/fieldops.js';

function readExternalQuery() {
  const raw = String(window.location.hash || '').split('?')[1] || '';
  const params = new URLSearchParams(raw);
  return { token: params.get('token') || '', code: params.get('code') || '' };
}

export default function ExternalCapa() {
  const toast = useToast();
  const [token, setToken] = useState(readExternalQuery().token);
  const [code, setCode] = useState(readExternalQuery().code);
  const [item, setItem] = useState(null);
  const [payload, setPayload] = useState({
    problemDescription: '',
    containmentAction: '',
    correctiveAction: '',
    preventiveAction: '',
    how: '',
    howMuch: '',
    fiveWhy: { steps: [] },
    eightD: { d1: '' }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [documents, setDocuments] = useState([]);

  useEffect(() => {
    const q = readExternalQuery();
    setToken(q.token);
    setCode(q.code);
  }, []);

  const open = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fieldopsPost('/api/fieldops/capa-external/open', { token, code });
      setItem(res.item);
      setSuccess('CAPA external form opened.');
      toast.push('CAPA external form opened', 'ok');
    } catch (e) {
      setError(e.message);
      toast.push(e.message, 'bad');
    } finally { setBusy(false); }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fieldopsPost('/api/fieldops/capa-external/submit', { token, code, payload: Object.assign({}, payload, { documents }) });
      setSuccess('CAPA response submitted.');
      toast.push('CAPA response submitted', 'ok');
      return res;
    } catch (e) {
      setError(e.message);
      toast.push(e.message, 'bad');
    } finally { setBusy(false); }
  };

  const upload = async (file) => {
    const dataBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
      reader.onerror = () => reject(new Error('Image read failed.'));
      reader.readAsDataURL(file);
    });
    const res = await fieldopsPost('/api/fieldops/capa-external/upload', {
      token, code, kind: 'capa', dataBase64, filename: file.name, mimeType: file.type
    });
    return res.url;
  };

  return (
    <div className="content" style={{ padding: 16 }}>
      <PageHeader title="CAPA External Response" subtitle="Supplier / R&D / Manufacturing collaborator form" />
      <div className="grid two">
        <div>
          <Field label="Token"><input value={token} onChange={(e) => setToken(e.target.value)} placeholder="CAPA token" /></Field>
          <Field label="Code"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" /></Field>
          <Btn onClick={open} disabled={busy || !token || !code}>Open form</Btn>
        </div>
        <div>
          {busy ? <Spinner label="Working…" /> : null}
          {error ? <div className="hint-banner">{error}</div> : null}
          {success ? <div className="hint-banner ok">{success}</div> : null}
        </div>
      </div>
      {item ? (
        <div className="grid two">
          <Field label="CAPA"><div>{item.capaId || '—'}</div></Field>
          <Field label="Section"><div>{item.section || '—'}</div></Field>
          <Field label="Expires"><div>{item.expiresAt ? String(item.expiresAt).slice(0, 10) : '—'}</div></Field>
          <Field label="Submissions"><div>{item.submissions || 0}</div></Field>
        </div>
      ) : null}
      {item ? (
        <>
          <Field label="Problem description"><textarea rows={3} value={payload.problemDescription} onChange={(e) => setPayload((p) => Object.assign({}, p, { problemDescription: e.target.value }))} /></Field>
          <Field label="Containment action"><textarea rows={2} value={payload.containmentAction} onChange={(e) => setPayload((p) => Object.assign({}, p, { containmentAction: e.target.value }))} /></Field>
          <Field label="Corrective action"><textarea rows={2} value={payload.correctiveAction} onChange={(e) => setPayload((p) => Object.assign({}, p, { correctiveAction: e.target.value }))} /></Field>
          <Field label="Preventive action"><textarea rows={2} value={payload.preventiveAction} onChange={(e) => setPayload((p) => Object.assign({}, p, { preventiveAction: e.target.value }))} /></Field>
          <Field label="2H How"><textarea rows={2} value={payload.how} onChange={(e) => setPayload((p) => Object.assign({}, p, { how: e.target.value }))} /></Field>
          <Field label="2H How much"><textarea rows={2} value={payload.howMuch} onChange={(e) => setPayload((p) => Object.assign({}, p, { howMuch: e.target.value }))} /></Field>
          <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; const url = await upload(f); setDocuments((d) => d.concat([{ url }])); }} />
          <Btn onClick={submit} disabled={busy}>Submit response</Btn>
        </>
      ) : null}
    </div>
  );
}

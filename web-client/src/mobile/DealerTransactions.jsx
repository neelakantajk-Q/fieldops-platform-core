import { useState } from 'react';
import { useAsync } from '../components.jsx';
import { CustomFieldsReadonly } from '../components/CustomFieldsForm.jsx';
import { fieldopsPost } from '../lib/fieldops.js';
import { go } from './util.js';
import { Icon } from './Icon.jsx';

export default function DealerTransactions() {
  const [dealer, setDealer] = useState(null);
  const [detail, setDetail] = useState(null);
  const dealers = useAsync(() => fieldopsPost('/api/fieldops/dealer-transactions/dealers'), []);
  const transactions = useAsync(
    () => (dealer ? fieldopsPost('/api/fieldops/dealer-transactions/transactions', { dealerId: dealer.id }) : Promise.resolve({ items: [] })),
    [dealer && dealer.id]
  );
  const detailLoad = useAsync(
    () => (detail ? fieldopsPost('/api/fieldops/dealer-transactions/detail', { jobId: detail.id, dealerId: dealer ? dealer.id : '' }) : Promise.resolve(null)),
    [detail && detail.id]
  );

  const rows = (dealers.data && dealers.data.items) || [];
  const txRows = (transactions.data && transactions.data.items) || [];
  const item = detailLoad.data && detailLoad.data.item;

  const back = () => {
    if (detail) { setDetail(null); return; }
    if (dealer) { setDealer(null); return; }
    go('home');
  };

  const title = detail ? 'Repair detail' : dealer ? `${dealer.name || dealer.dealerCode || 'Dealer'} transactions` : 'Dealer hub';

  return (
    <div className="m-page">
      <header className="m-page-head">
        <button type="button" className="m-icon-btn" onClick={back} aria-label="Back"><Icon name="back" size={20} /></button>
        <div className="m-page-title"><h1>{title}</h1><span>{detail ? 'Linked repair / CAPA' : dealer ? `${txRows.length} job or repair transaction(s)` : `${rows.length} dealer(s)`}</span></div>
      </header>
      <div className="m-scroll">
        {!dealer ? (
          <div className="m-list">
            {dealers.loading ? <div className="m-empty">Loading dealers…</div> : null}
            {rows.map((d) => (
              <button type="button" key={d.id} className="m-card m-row-card" onClick={() => setDealer(d)}>
                <span className="m-card-ico">{d.dealerCode ? d.dealerCode.slice(0, 2) : 'DH'}</span>
                <span className="m-card-main">
                  <strong>{d.name || d.dealerCode || 'Dealer'}</strong>
                  <span>{[d.hub, d.city].filter(Boolean).join(' · ') || 'Hub / region details'}</span>
                </span>
                <span className="m-badge">{d.transactionCount || 0}</span>
              </button>
            ))}
            {!dealers.loading && !rows.length ? <div className="m-empty">No dealers found.</div> : null}
          </div>
        ) : null}

        {dealer && !detail ? (
          <div className="m-list">
            {transactions.loading ? <div className="m-empty">Loading transactions…</div> : null}
            {txRows.map((r) => (
              <button type="button" key={r.id} className="m-card m-row-card" onClick={() => setDetail(r)}>
                <span className="m-card-main">
                  <strong>{r.jobCode || r.complaintNo || r.id}</strong>
                  <span>{[r.plate, r.client].filter(Boolean).join(' · ') || 'Transaction'}</span>
                </span>
                <span className="m-badge">{r.status || '—'}</span>
              </button>
            ))}
            {!transactions.loading && !txRows.length ? <div className="m-empty">No transactions for this dealer.</div> : null}
          </div>
        ) : null}

        {detail && item ? (
          <div className="m-detail">
            <div className="m-card">
              <h3>{item.repair ? item.repair.repairNo || 'Repair detail' : item.job.jobCode || 'Job detail'}</h3>
              <div className="m-facts">
                <div><span>Job</span><strong>{item.job.jobCode || '—'}</strong></div>
                <div><span>Complaint</span><strong>{item.job.complaintNo || '—'}</strong></div>
                <div><span>Repair stage</span><strong>{item.repair ? item.repair.stage : 'No repair'}</strong></div>
                <div><span>CAPA</span><strong>{item.capa ? item.capa.capaNo : '—'}</strong></div>
              </div>
              {item.repair ? (
                <>
                  <p className="m-p"><strong>Fault:</strong> {item.repair.reportedFault || '—'}</p>
                  <p className="m-p"><strong>Diagnosis:</strong> {item.repair.diagnosis || '—'}</p>
                  <p className="m-p"><strong>Work done:</strong> {item.repair.workDone || '—'}</p>
                  <CustomFieldsReadonly value={item.repair.customFields} />
                </>
              ) : <p className="m-p">No linked repair order.</p>}
              <button type="button" className="m-btn" disabled={!item.capa} onClick={() => go('view', 'capa')}>View CAPA</button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

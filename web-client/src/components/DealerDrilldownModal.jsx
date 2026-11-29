import { useState } from 'react';
import { Btn, Field, Modal, Spinner, Table, useAsync } from '../components.jsx';
import { CustomFieldsReadonly } from './CustomFieldsForm.jsx';
import { fieldopsPost } from '../lib/fieldops.js';

export function DealerDrilldownModal({ dealer, onClose, onViewCapa }) {
  const [selected, setSelected] = useState(null);
  const transactions = useAsync(
    () => fieldopsPost('/api/fieldops/dealer-transactions/transactions', { dealerId: dealer.id }),
    [dealer.id]
  );
  const detail = useAsync(
    () => (selected ? fieldopsPost('/api/fieldops/dealer-transactions/detail', { jobId: selected.id, dealerId: dealer.id }) : Promise.resolve(null)),
    [selected && selected.id]
  );
  const rows = (transactions.data && transactions.data.items) || [];
  const item = detail.data && detail.data.item;

  return (
    <Modal open wide title={`${dealer.name || dealer.dealer_code || 'Dealer'} · transactions`} onClose={onClose}
      footer={<div className="row" style={{ justifyContent: 'flex-end' }}><Btn variant="ghost" onClick={onClose}>Close</Btn></div>}>
      <div className="grid two">
        <Field label="Dealer"><div>{dealer.name || dealer.dealer_code || '—'}</div></Field>
        <Field label="Hub"><div>{dealer.hub || dealer.hub_id || '—'}</div></Field>
      </div>
      {transactions.loading ? <Spinner label="Loading transactions…" /> : null}
      <Table
        columns={[
          { key: 'jobCode', label: 'Job', render: (r) => r.jobCode || r.jobId || '—' },
          { key: 'complaintNo', label: 'Complaint', render: (r) => r.complaintNo || '—' },
          { key: 'plate', label: 'Vehicle', render: (r) => r.plate || '—' },
          { key: 'status', label: 'Status', render: (r) => <span className="badge">{r.status || '—'}</span> },
          { key: 'repairNo', label: 'Repair', render: (r) => r.repairNo || '—' },
          { key: 'capaNo', label: 'CAPA', render: (r) => r.capaNo || '—' },
          { key: 'actions', label: '', render: (r) => <Btn size="sm" variant="ghost" onClick={() => setSelected(r)}>Open</Btn> }
        ]}
        rows={rows}
        rowKey={(r) => r.id}
        empty="No job/repair transactions for this dealer."
      />
      {selected ? (
        <div className="jd-sec" style={{ marginTop: 12 }}>
          <h3>Repair detail · {selected.repairNo || selected.jobCode || selected.id}</h3>
          {detail.loading ? <Spinner label="Loading detail…" /> : null}
          {item ? (
            <>
              <div className="jd-facts">
                <div className="jd-fact"><span>Job</span><strong>{item.job.jobCode || '—'}</strong></div>
                <div className="jd-fact"><span>Complaint</span><strong>{item.job.complaintNo || '—'}</strong></div>
                <div className="jd-fact"><span>Repair stage</span><strong>{item.repair ? item.repair.stage : 'No repair'}</strong></div>
                <div className="jd-fact"><span>CAPA</span><strong>{item.capa ? item.capa.capaNo : '—'}</strong></div>
              </div>
              {item.repair ? (
                <div className="jd-sec-body">
                  <Field label="Reported fault"><div>{item.repair.reportedFault || '—'}</div></Field>
                  <Field label="Diagnosis"><div>{item.repair.diagnosis || '—'}</div></Field>
                  <Field label="Work done"><div>{item.repair.workDone || '—'}</div></Field>
                  <CustomFieldsReadonly value={item.repair.customFields} />
                </div>
              ) : <p className="muted">No linked repair order for this transaction.</p>}
              <div className="row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                <Btn size="sm" variant="ghost" disabled={!item.capa}
                  onClick={() => (onViewCapa ? onViewCapa(item.capa) : (window.location.hash = '#capa'))}>
                  View CAPA
                </Btn>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

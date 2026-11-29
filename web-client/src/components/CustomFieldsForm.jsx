import { call } from '../api.js';
import { Field, Spinner, useAsync } from '../components.jsx';

export const CUSTOM_ENTITIES = {
  CAPA: 'CAPA',
  REPAIR: 'REPAIR',
  REPAIR_ASSET: 'REPAIR_ASSET',
  REPAIR_MOVEMENT: 'REPAIR_MOVEMENT',
  CUSTODY: 'CUSTODY'
};

function optionsOf(raw) {
  if (Array.isArray(raw)) return raw.map(String);
  if (raw && typeof raw === 'object' && Array.isArray(raw.items)) return raw.items.map(String);
  if (!raw) return [];
  try { const parsed = JSON.parse(String(raw)); return Array.isArray(parsed) ? parsed.map(String) : []; }
  catch (_) { return String(raw).split(',').map((x) => x.trim()).filter(Boolean); }
}

export function CustomFieldsForm({ entity, value, onChange, disabled = false, title = 'Additional fields', hint }) {
  const defs = useAsync(() => call('masterFieldsList', { entity }), [entity]);
  const rows = (defs.data && defs.data.fields) || [];
  const values = value && typeof value === 'object' ? value : {};

  const set = (key, next) => onChange({ ...values, [key]: next });

  if (defs.loading) return <Spinner label="Loading extra fields…" />;
  if (!rows.length) return null;

  return (
    <div className="custom-fields-block">
      <h4>{title}</h4>
      {hint ? <p className="muted small">{hint}</p> : null}
      <div className="form-grid">
        {rows.map((def) => {
          const key = def.field_key;
          const current = values[key] !== undefined ? values[key] : (def.default_value || '');
          const label = def.required ? `${def.label || key} *` : (def.label || key);
          const type = String(def.data_type || 'TEXT').toUpperCase();
          if (type === 'BOOLEAN') {
            return (
              <Field key={def.id || key} label={label}>
                <label>
                  <input type="checkbox" checked={current === true || current === 'true' || current === 1 || current === '1'}
                    disabled={disabled} onChange={(e) => set(key, e.target.checked)} style={{ width: 'auto', marginRight: 6 }} />
                  Yes
                </label>
              </Field>
            );
          }
          if (type === 'SELECT' || type === 'MULTISELECT') {
            const opts = optionsOf(def.options);
            return (
              <Field key={def.id || key} label={label}>
                <select value={String(current || '')} disabled={disabled} onChange={(e) => set(key, e.target.value)}>
                  <option value="">—</option>
                  {opts.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </Field>
            );
          }
          return (
            <Field key={def.id || key} label={label}>
              <input
                type={type === 'DATE' ? 'date' : type === 'NUMBER' ? 'number' : 'text'}
                value={current == null ? '' : String(current)}
                placeholder={def.help_text || ''}
                disabled={disabled}
                onChange={(e) => set(key, e.target.value)}
              />
            </Field>
          );
        })}
      </div>
    </div>
  );
}

export function CustomFieldsReadonly({ value }) {
  const entries = Object.entries(value && typeof value === 'object' ? value : {});
  if (!entries.length) return null;
  return (
    <div className="custom-fields-readonly">
      {entries.map(([key, val]) => (
        <div key={key}><span>{key.replace(/_/g, ' ')}</span><strong>{String(val)}</strong></div>
      ))}
    </div>
  );
}

/// <reference path="../pb_data/types.d.ts" />
/**
 * 1700000220_custom_fields_extended.js
 *
 * Adds custom_fields JSON metadata to workflow collections that now support
 * administrator-defined capture fields from Masters -> Custom columns.
 *
 * Inline helpers only (PocketBase 0.22 JSVM).
 */
migrate((db) => {
  const dao = new Dao(db);
  const J = (name) => ({
    name, type: "json", required: false, unique: false, options: { maxSize: 5000000 }
  });
  const names = [
    "capa_records",
    "repair_orders",
    "asset_custody_events",
    "repair_assets",
    "repair_asset_movements"
  ];
  for (let i = 0; i < names.length; i++) {
    const col = dao.findCollectionByNameOrId(names[i]);
    let existing = null;
    try { existing = col.schema.getFieldByName("custom_fields"); } catch (err) { existing = null; }
    if (!existing) {
      col.schema.addField(new SchemaField(Object.assign({}, J("custom_fields"), { unique: false })));
      dao.saveCollection(col);
    }
  }
}, (db) => {
  const dao = new Dao(db);
  const names = [
    "repair_asset_movements",
    "repair_assets",
    "asset_custody_events",
    "repair_orders",
    "capa_records"
  ];
  for (let i = 0; i < names.length; i++) {
    try {
      const col = dao.findCollectionByNameOrId(names[i]);
      const f = col.schema.getFieldByName("custom_fields");
      if (f) {
        col.schema.removeField(f.id);
        dao.saveCollection(col);
      }
    } catch (err) { /* absent */ }
  }
});

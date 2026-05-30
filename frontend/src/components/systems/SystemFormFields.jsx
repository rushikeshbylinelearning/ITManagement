import React, { useMemo } from 'react';

const STATUS_OPTIONS = ['Available', 'Assigned', 'Repair', 'Damaged', 'Retired', 'Scrapped'];

const ASSET_INVENTORY_TYPE = {
  Laptop: 'Laptop',
  Desktop: 'CPU',
  Workstation: 'CPU',
};

const fieldClass =
  'w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-[#D32F2F] focus:outline-none focus:ring-1 focus:ring-[#D32F2F]';

const FIELD_PLACEHOLDERS = {
  primarySerialNumber: 'e.g. SN-2024-001234',
  cpuBox: 'e.g. Dell OptiPlex 7090',
  processor: 'e.g. Intel Core i7-12700',
  ram: 'e.g. 16 GB DDR4',
  storage: 'e.g. 512 GB NVMe SSD',
  gpu: 'e.g. NVIDIA GTX 1660 (optional)',
  department: 'e.g. Engineering',
  location: 'e.g. Building A, Floor 2',
  seatNo: 'e.g. B2-042',
};

export const HARDWARE_CHANGE_PLACEHOLDERS = {
  component: 'e.g. RAM, SSD, Battery',
  previousValue: 'e.g. 8 GB DDR4',
  newValue: 'e.g. 16 GB DDR4',
  reason: 'Why was this change made?',
};

function inventoryLabel(item) {
  const brand = item.brand || 'Unknown';
  const serial = item.serialNumber || 'No serial';
  const model = item.model ? ` · ${item.model}` : '';
  return `${brand}${model} — ${serial}`;
}

function applyInventoryToForm(prev, item) {
  if (!item) {
    return { ...prev, inventoryItem: '' };
  }
  const specs = item.specifications || {};
  const isLaptop = item.componentType === 'Laptop';
  return {
    ...prev,
    inventoryItem: item._id,
    primarySerialNumber: item.serialNumber || prev.primarySerialNumber,
    cpuBox: isLaptop
      ? prev.cpuBox
      : `${item.brand || ''} ${item.model || ''}`.trim() || prev.cpuBox,
    processor: specs.processor || '',
    ram: specs.ram || '',
    storage: specs.storage || '',
    gpu: specs.graphicCard || '',
  };
}

function getInventoryOptions(inventory, assetType, linkedId, linkedSerial) {
  const componentType = ASSET_INVENTORY_TYPE[assetType] || 'CPU';
  return inventory.filter((item) => {
    if (item.componentType !== componentType) return false;
    if (linkedId && item._id === linkedId) return true;
    if (linkedSerial && item.serialNumber === linkedSerial) return true;
    return item.status === 'Unassigned';
  });
}

function Field({ label, children, fullWidth = false }) {
  return (
    <label
      className={`block text-sm font-medium text-gray-700${fullWidth ? ' systems-form-field--full' : ''}`}
    >
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

function SystemFormFields({ form, setForm, users = [], inventory = [] }) {
  const inventoryOptions = useMemo(
    () => getInventoryOptions(
      inventory,
      form.assetType,
      form.inventoryItem,
      form.primarySerialNumber,
    ),
    [inventory, form.assetType, form.inventoryItem, form.primarySerialNumber],
  );

  const inventoryTypeLabel = ASSET_INVENTORY_TYPE[form.assetType] || 'CPU';

  const handleInventoryChange = (inventoryItemId) => {
    if (!inventoryItemId) {
      setForm((f) => ({ ...f, inventoryItem: '' }));
      return;
    }
    const item = inventory.find((i) => i._id === inventoryItemId);
    setForm((f) => applyInventoryToForm(f, item));
  };

  const handleAssetTypeChange = (assetType) => {
    setForm((f) => ({
      ...f,
      assetType,
      inventoryItem: '',
    }));
  };

  return (
    <div className="systems-form-grid">
      <Field label="Asset Type">
        <select
          className={fieldClass}
          value={form.assetType}
          onChange={(e) => handleAssetTypeChange(e.target.value)}
        >
          <option value="Desktop">Desktop</option>
          <option value="Laptop">Laptop</option>
          <option value="Workstation">Workstation</option>
        </select>
      </Field>

      <Field label="Status">
        <select
          className={fieldClass}
          value={form.status}
          onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </Field>

      <Field label={`Available inventory (${inventoryTypeLabel})`} fullWidth>
        <select
          className={fieldClass}
          value={form.inventoryItem || ''}
          onChange={(e) => handleInventoryChange(e.target.value)}
        >
          <option value="">— Select unassigned inventory —</option>
          {inventoryOptions.map((item) => (
            <option key={item._id} value={item._id}>
              {inventoryLabel(item)}
              {item.status !== 'Unassigned' ? ` (${item.status})` : ''}
            </option>
          ))}
        </select>
        {inventoryOptions.length === 0 ? (
          <p className="mt-1 text-xs text-gray-500">
            No unassigned {inventoryTypeLabel} items in inventory. Add items on the IT Inventory page.
          </p>
        ) : null}
      </Field>

      {[
        ['Primary Serial', 'primarySerialNumber'],
        ['CPU / Box', 'cpuBox'],
        ['Processor', 'processor'],
        ['RAM', 'ram'],
        ['Storage', 'storage'],
        ['GPU', 'gpu'],
        ['Department', 'department'],
        ['Location', 'location'],
        ['Seat', 'seatNo'],
      ].map(([label, key]) => (
        <Field key={key} label={label}>
          <input
            className={fieldClass}
            value={form[key]}
            placeholder={FIELD_PLACEHOLDERS[key]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
          />
        </Field>
      ))}

      <Field label="Assigned To">
        <select
          className={fieldClass}
          value={form.assignedTo}
          onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
        >
          <option value="">Unassigned</option>
          {users.map((u) => (
            <option key={u._id} value={u._id}>{u.name}</option>
          ))}
        </select>
      </Field>

      <Field label="Remarks" fullWidth>
        <textarea
          className={fieldClass}
          rows={2}
          value={form.remark}
          placeholder="Optional notes about this system…"
          onChange={(e) => setForm((f) => ({ ...f, remark: e.target.value }))}
        />
      </Field>
    </div>
  );
}

export { fieldClass, STATUS_OPTIONS, ASSET_INVENTORY_TYPE, applyInventoryToForm, FIELD_PLACEHOLDERS };
export default SystemFormFields;

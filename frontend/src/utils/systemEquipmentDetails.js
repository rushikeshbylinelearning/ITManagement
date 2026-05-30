/**
 * Build display sections for system detail — merges ITSystem peripherals + linked allocation.
 */
function val(...sources) {
  for (const s of sources) {
    if (s === undefined || s === null) continue;
    const t = String(s).trim();
    if (t) return t;
  }
  return null;
}

function row(label, ...sources) {
  const value = val(...sources);
  return value ? { label, value } : null;
}

export function getSystemEquipmentSections(system) {
  if (!system) return { person: [], systemUnit: [], peripherals: [], other: [] };

  const specs = system.specifications || {};
  const periph = system.peripherals || {};
  const alloc = system.allocation && typeof system.allocation === 'object' ? system.allocation : {};
  const user = system.assignedTo;

  const person = [
    row('Name', user?.name, alloc.employeeName),
    row('Employee ID', user?.employeeId, alloc.employeeId),
    row('Email', user?.email),
    row('Role', alloc.role),
    row('Seat', system.seatNo, alloc.seatNo, user?.seatNumber),
    row('Department', system.department),
    row('Location', system.location),
    row('Domain', user?.domain),
    system.assignmentStartDate
      ? {
          label: 'Assigned since',
          value: new Date(system.assignmentStartDate).toLocaleDateString(),
        }
      : null,
  ].filter(Boolean);

  const systemUnit = [
    row('Asset type', system.assetType),
    row('Serial number', system.primarySerialNumber, alloc.cpuSerialNo, alloc.laptopSerialNo),
    row('CPU / System box', specs.cpuBox, alloc.cpuBox),
    row('Laptop', alloc.laptopMake, periph.laptopMake),
    row('Laptop S/N', alloc.laptopSerialNo, periph.laptopSerialNo),
    row('Processor', specs.processor, alloc.processor),
    row('RAM', specs.ram, alloc.ram),
    row('Storage', specs.storage, alloc.hdd),
    row('GPU', specs.gpu, alloc.gpu),
  ].filter(Boolean);

  const peripherals = [
    row('Monitor', periph.monitorMake, alloc.monitorMake),
    row('Monitor S/N', periph.monitorSerialNo, alloc.monitorSerialNo),
    row('Monitor 2', periph.monitorMake2, alloc.monitorMake2),
    row('Monitor 2 S/N', periph.monitorSerialNo2, alloc.monitorSerialNo2),
    row('Keyboard', periph.keyboardMake, alloc.keyboardMake),
    row('Keyboard S/N', periph.kbSerialNo, alloc.kbSerialNo),
    row('Mouse', periph.mouseMake, alloc.mouseMake),
    row('Mouse S/N', periph.mouseSerialNo, alloc.mouseSerialNo),
    row('UPS', periph.upsMake, alloc.upsMake),
    row('UPS S/N', periph.upsSerialNo, alloc.upsSerialNo),
  ].filter(Boolean);

  const other = [
    row('Pen tablet', periph.penTabMake, alloc.penTabMake),
    row('Pen tablet S/N', periph.penTabSn, alloc.penTabSn),
    row('Headphones', periph.headphoneMake, alloc.headphoneMake),
    row('Headphones S/N', periph.headphoneSn, alloc.headphoneSn),
    row('Remarks', system.remark, alloc.remark),
  ].filter(Boolean);

  return { person, systemUnit, peripherals, other };
}

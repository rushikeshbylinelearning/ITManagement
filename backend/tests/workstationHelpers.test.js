const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseWorkstationScan,
  workstationQrPayload,
  buildAllocationReportRow,
  sanitizeSoftware,
  assertPositiveQuantity,
  assertAccessoryType,
  accessoriesSummary,
  softwareSummary,
} = require('../services/workstationHelpers');

describe('workstation QR parsing', () => {
  it('parses scanner URLs without employee or licence data', () => {
    const parsed = parseWorkstationScan(
      'https://itmanagement.bylinelms.com/scanner?id=BYL-WS-001&type=workstation'
    );
    assert.deepEqual(parsed, { id: 'BYL-WS-001', type: 'workstation' });
    const payload = workstationQrPayload(
      'BYL-WS-001',
      'https://itmanagement.bylinelms.com/scanner'
    );
    assert.equal(
      payload,
      'https://itmanagement.bylinelms.com/scanner?id=BYL-WS-001&type=workstation'
    );
    assert.equal(payload.includes('licence'), false);
    assert.equal(payload.includes('@'), false);
  });

  it('parses authenticated workstation paths and raw IDs', () => {
    assert.deepEqual(
      parseWorkstationScan('https://itmanagement.bylinelms.com/workstations/byl-ws-014'),
      { id: 'BYL-WS-014', type: 'workstation' }
    );
    assert.deepEqual(parseWorkstationScan('BYL-WS-009'), {
      id: 'BYL-WS-009',
      type: 'workstation',
    });
  });

  it('leaves individual asset QR URLs to the existing type parameter', () => {
    const parsed = parseWorkstationScan(
      'https://itmanagement.bylinelms.com/scanner?id=AST-100&type=asset'
    );
    assert.equal(parsed.type, 'asset');
    assert.equal(parsed.id, 'AST-100');
  });
});

describe('quantity and accessory validation', () => {
  it('rejects non-positive quantities', () => {
    assert.throws(() => assertPositiveQuantity(0), /positive integer/);
    assert.throws(() => assertPositiveQuantity(-2), /positive integer/);
    assert.equal(assertPositiveQuantity(3), 3);
  });

  it('accepts known and custom accessory types without inventing serials', () => {
    assert.equal(assertAccessoryType('HDMI Cable'), 'HDMI Cable');
    assert.equal(assertAccessoryType('VGA Dongle'), 'VGA Dongle');
  });
});

describe('allocation report compatibility', () => {
  it('keeps legacy columns and does not collapse multiple monitors', () => {
    const row = buildAllocationReportRow({
      user: { referenceCode: 'EMP-01', name: 'Ada Lovelace', role: 'user' },
      allocation: {
        allocationId: 'ALLOC-1',
        allocationDate: '2026-01-15',
        status: 'active',
      },
      system: {
        workstationId: 'BYL-WS-001',
        systemId: 'SYS-20260115-0001',
        name: 'Front desk PC',
        serialNumber: 'CPU-111',
        specifications: { processor: 'i5', gpu: 'UHD', ram: '16GB', storage: '512GB SSD' },
        components: [
          {
            status: 'active',
            componentType: 'Monitor',
            asset: { brand: 'Dell', serialNumber: 'MON-1', name: 'Dell P2419H' },
          },
          {
            status: 'active',
            componentType: 'Monitor',
            asset: { brand: 'LG', serialNumber: 'MON-2', name: 'LG 27' },
          },
          {
            status: 'active',
            componentType: 'Keyboard',
            asset: { brand: 'Logitech', serialNumber: 'KB-1' },
          },
          {
            status: 'active',
            componentType: 'Mouse',
            asset: { brand: 'Logitech', serialNumber: 'MS-1' },
          },
        ],
        accessories: [
          { accessoryType: 'HDMI Cable', quantity: 2, status: 'active' },
        ],
      },
      software: [{ name: 'Windows', edition: '11 Pro', version: '23H2' }],
    });

    assert.equal(row['Employee Code'], 'EMP-01');
    assert.equal(row['Employee Name'], 'Ada Lovelace');
    assert.equal(row.Role, 'user');
    assert.equal(row['Monitor make'], 'Dell | LG');
    assert.equal(row['Monitor Serial No'], 'MON-1 | MON-2');
    assert.equal(row['Keyboard make'], 'Logitech');
    assert.equal(row['KB Serial No'], 'KB-1');
    assert.equal(row['Mouse make'], 'Logitech');
    assert.equal(row['Mouse Serial No'], 'MS-1');
    assert.equal(row['CPU Box'], 'Front desk PC');
    assert.equal(row['CPU Serial No'], 'CPU-111');
    assert.equal(row.Processor, 'i5');
    assert.equal(row.GPU, 'UHD');
    assert.equal(row.RAM, '16GB');
    assert.equal(row.HDD, '512GB SSD');
    assert.equal(row['Workstation ID'], 'BYL-WS-001');
    assert.equal(row['Allocation ID'], 'ALLOC-1');
    assert.equal(row['Accessories Summary'], 'HDMI Cable x2');
    assert.equal(row['Software Summary'], 'Windows 11 Pro 23H2');
  });

  it('falls back to imported sourceDetails when components are absent', () => {
    const row = buildAllocationReportRow({
      user: { referenceCode: 'E2', name: 'Grace' },
      system: {
        sourceDetails: {
          'Monitor make': 'Samsung',
          'Monitor Serial No': 'SM-9',
          Processor: 'Ryzen 5',
        },
      },
      allocation: { status: 'active' },
    });
    assert.equal(row['Monitor make'], 'Samsung');
    assert.equal(row['Monitor Serial No'], 'SM-9');
    assert.equal(row.Processor, 'Ryzen 5');
  });
});

describe('software secrecy', () => {
  it('strips licence keys from ordinary payloads', () => {
    const sanitized = sanitizeSoftware({
      name: 'Office',
      licenceKey: 'AAAA-BBBB-CCCC',
      licenceKeyHash: 'hash',
      licenceKeyLast4: 'CCCC',
    });
    assert.equal(sanitized.licenceKey, undefined);
    assert.equal(sanitized.licenceKeyHash, undefined);
    assert.equal(sanitized.licenceKeyLast4, 'CCCC');
    const publicView = sanitizeSoftware(
      { name: 'Office', licenceKeyLast4: 'CCCC', licenceKeyHash: 'hash' },
      { includeSecretHint: false }
    );
    assert.equal(publicView.licenceKeyLast4, undefined);
  });
});

describe('summaries', () => {
  it('summarizes accessories and software without keys', () => {
    assert.equal(
      accessoriesSummary([
        { accessoryType: 'LAN Cable', quantity: 1, status: 'active' },
        { accessoryType: 'HDMI Cable', quantity: 1, status: 'returned' },
      ]),
      'LAN Cable x1'
    );
    assert.equal(
      softwareSummary([{ name: 'Chrome', licenceKey: 'SECRET' }]),
      'Chrome'
    );
  });
});

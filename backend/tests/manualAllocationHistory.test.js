const assert = require('assert');
const { __test__ } = require('../services/systemAllocationHistoryService');

function run() {
  const normalized = __test__.normalizePayload({
    start_date: '2026-01-01',
    end_date: '2026-02-01',
    is_current_assignment: false,
  });
  assert.ok(normalized.startDate instanceof Date, 'start_date should normalize to Date');
  assert.ok(normalized.endDate instanceof Date, 'end_date should normalize to Date');

  const basicError = __test__.validateEntryBasics({
    startDate: new Date('2026-03-01'),
    endDate: new Date('2026-02-01'),
    isCurrentAssignment: false,
  });
  assert.strictEqual(basicError, 'end_date cannot be before start_date.');

  const overlap = __test__.hasOverlap(
    new Date('2026-01-01'),
    new Date('2026-01-20'),
    new Date('2026-01-10'),
    new Date('2026-01-15')
  );
  assert.strictEqual(overlap, true, 'overlapping ranges should be blocked');

  const noOverlap = __test__.hasOverlap(
    new Date('2026-01-01'),
    new Date('2026-01-09'),
    new Date('2026-01-10'),
    new Date('2026-01-15')
  );
  assert.strictEqual(noOverlap, false, 'non-overlapping ranges should pass');

  console.log('manualAllocationHistory.test.js passed');
}

run();

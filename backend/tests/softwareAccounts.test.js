const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {
  parseAccountWorkbook,
  parseExpiry,
  splitAllocatedTo,
  buildUserIndex,
  resolveAllocatedTo,
  buildImportKey,
} = require('../services/softwareAccountService');

const workbookFrom = (rows) => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Logins');
  return workbook;
};

describe('software account sheet parsing', () => {
  it('never reads the Password column', () => {
    const { rows } = parseAccountWorkbook(
      workbookFrom([
        ['Sr. NO', 'Account', 'Login ID', 'Password', 'Expiry', 'Subscription Type', 'Allocated to'],
        [1, 'Adobe', 'it@byline.com', 'SuperSecret1', '31/12/2026', 'Annual', 'Asha Verma'],
      ])
    );
    assert.equal(rows.length, 1);
    const serialised = JSON.stringify(rows);
    assert.equal(serialised.includes('SuperSecret1'), false);
    assert.equal('password' in rows[0], false);
  });

  it('maps the expected columns onto normalised rows', () => {
    const { rows, warnings } = parseAccountWorkbook(
      workbookFrom([
        ['Sr. NO', 'Account', 'Login ID', 'Expiry', 'Subscription Type', 'Allocated to'],
        [7, 'Zoom', 'zoom@byline.com', '01-06-2027', 'Monthly', 'Ravi Kumar, Meera Iyer'],
      ])
    );
    assert.deepEqual(warnings, []);
    assert.equal(rows[0].srNo, '7');
    assert.equal(rows[0].accountName, 'Zoom');
    assert.equal(rows[0].loginId, 'zoom@byline.com');
    assert.equal(rows[0].subscriptionType, 'Monthly');
    assert.deepEqual(rows[0].allocatedTokens, ['Ravi Kumar', 'Meera Iyer']);
  });

  it('rejects a workbook without an Account column', () => {
    assert.throws(
      () => parseAccountWorkbook(workbookFrom([['Name', 'Email'], ['x', 'y']])),
      /No sheet with an Account column/
    );
  });

  it('warns when the expiry text cannot be read', () => {
    const { warnings } = parseAccountWorkbook(
      workbookFrom([
        ['Account', 'Expiry'],
        ['Canva', 'not a date'],
      ])
    );
    assert.ok(warnings.some((message) => message.includes('not a date')));
  });
});

describe('expiry and allocation parsing', () => {
  it('reads dd/mm/yyyy as day-first', () => {
    const date = parseExpiry('05/03/2027');
    assert.equal(date.getUTCDate(), 5);
    assert.equal(date.getUTCMonth(), 2);
    assert.equal(date.getUTCFullYear(), 2027);
  });

  it('returns undefined for blank or unreadable expiry', () => {
    assert.equal(parseExpiry(''), undefined);
    assert.equal(parseExpiry('Lifetime'), undefined);
  });

  it('does not guess a year for dates like "9-Jul" or "1-Oct"', () => {
    assert.equal(parseExpiry('9-Jul'), undefined);
    assert.equal(parseExpiry('1-Oct'), undefined);
  });

  it('does not read recurring-date wording as a date', () => {
    assert.equal(parseExpiry('29th - of month'), undefined);
    assert.equal(parseExpiry('[Renewal every 25th of the month]'), undefined);
  });

  it('splits "Allocated to" on commas, semicolons, slashes, ampersands and "and"', () => {
    assert.deepEqual(splitAllocatedTo('A, B; C / D & E and F'), ['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('ignores placeholder values in "Allocated to"', () => {
    assert.deepEqual(splitAllocatedTo('N/A'), []);
    assert.deepEqual(splitAllocatedTo(''), []);
  });
});

describe('matching "Allocated to" names to users', () => {
  const index = buildUserIndex([
    { _id: 'u1', name: 'Asha Verma', email: 'asha@byline.com', referenceCode: 'EMP014' },
    { _id: 'u2', name: 'Ravi Kumar', email: 'ravi@byline.com', referenceCode: 'EMP021' },
    { _id: 'u3', name: 'Ravi Kumar', email: 'ravi.k@byline.com', referenceCode: 'EMP099' },
  ]);

  it('matches by exact name when unique', () => {
    assert.equal(resolveAllocatedTo('Asha Verma', index).id, 'u1');
  });

  it('matches by email', () => {
    assert.equal(resolveAllocatedTo('ravi.k@byline.com', index).id, 'u3');
  });

  it('matches by employee code in brackets, which resolves duplicate names', () => {
    assert.equal(resolveAllocatedTo('Ravi Kumar (EMP021)', index).id, 'u2');
  });

  it('matches a first name only when exactly one user has that first name', () => {
    const people = buildUserIndex([
      { _id: 'a1', name: 'Aniket Joshi', email: 'aj@byline.com' },
      { _id: 'a2', name: 'Swapnil Patil', email: 'sp@byline.com' },
      { _id: 'a3', name: 'Swapnil Desai', email: 'sd@byline.com' },
    ]);
    const aniket = resolveAllocatedTo('Aniket', people);
    assert.equal(aniket.id, 'a1');
    assert.equal(aniket.via, 'first-name');
    assert.equal(aniket.matchedName, 'Aniket Joshi');
  });

  it('flags a first name shared by two users as ambiguous instead of guessing', () => {
    const people = buildUserIndex([
      { _id: 'a2', name: 'Swapnil Patil', email: 'sp@byline.com' },
      { _id: 'a3', name: 'Swapnil Desai', email: 'sd@byline.com' },
    ]);
    assert.deepEqual(resolveAllocatedTo('Swapnil', people), { id: null, ambiguous: true });
  });

  it('matches a first name with a surname initial such as "Hrishikesh T.S"', () => {
    const people = buildUserIndex([{ _id: 'h1', name: 'Hrishikesh Tanaji Shinde' }]);
    assert.equal(resolveAllocatedTo('Hrishikesh T.S', people).id, 'h1');
  });

  it('does not fuzzy-match a full name that is not in the system', () => {
    const people = buildUserIndex([{ _id: 'r1', name: 'Ravi Kulkarni' }]);
    assert.deepEqual(resolveAllocatedTo('Ravi Kumar', people), { id: null });
  });

  it('flags a duplicate name with no disambiguator as ambiguous', () => {
    assert.deepEqual(resolveAllocatedTo('Ravi Kumar', index), { id: null, ambiguous: true });
  });

  it('returns no match for unknown people', () => {
    assert.deepEqual(resolveAllocatedTo('Unknown Person', index), { id: null });
  });
});

describe('import keys', () => {
  it('uses Sr. NO when present', () => {
    assert.equal(buildImportKey({ srNo: '12', accountName: 'Adobe', loginId: 'x' }), 'SR:12');
  });

  it('falls back to account and login when Sr. NO is missing', () => {
    assert.equal(
      buildImportKey({ srNo: '', accountName: 'Adobe', loginId: 'IT@Byline.com' }),
      'KEY:adobe|it@byline.com'
    );
  });
});

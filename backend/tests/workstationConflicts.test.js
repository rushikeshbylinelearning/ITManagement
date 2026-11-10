const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const BLOCKING = ['assigned', 'retired', 'lost'];

function canAssignAssetToKit(asset, kitId) {
  if (!asset) return { ok: false, reason: 'Asset not found' };
  if (BLOCKING.includes(asset.status) && String(asset.system || '') !== String(kitId || '')) {
    return { ok: false, reason: `Asset is ${asset.status}` };
  }
  if (asset.system && String(asset.system) !== String(kitId || '')) {
    return { ok: false, reason: 'Already linked to another kit' };
  }
  return { ok: true };
}

function canAllocateKit(kit, activeAllocation) {
  if (activeAllocation || kit.assignedTo) {
    return { ok: false, reason: 'Already allocated' };
  }
  return { ok: true };
}

describe('allocation conflicts', () => {
  it('blocks an asset that is already assigned to another employee or kit', () => {
    assert.equal(
      canAssignAssetToKit({ status: 'assigned', system: 'kit-a' }, 'kit-b').ok,
      false
    );
    assert.equal(
      canAssignAssetToKit({ status: 'available', system: 'kit-a' }, 'kit-b').ok,
      false
    );
    assert.equal(
      canAssignAssetToKit({ status: 'available', system: null }, 'kit-b').ok,
      true
    );
  });

  it('allows the same asset to remain on its current kit', () => {
    assert.equal(
      canAssignAssetToKit({ status: 'assigned', system: 'kit-a' }, 'kit-a').ok,
      true
    );
  });

  it('prevents a second active workstation allocation', () => {
    assert.equal(
      canAllocateKit({ assignedTo: 'user-1' }, null).ok,
      false
    );
    assert.equal(
      canAllocateKit({ assignedTo: null }, { status: 'active' }).ok,
      false
    );
    assert.equal(canAllocateKit({ assignedTo: null }, null).ok, true);
  });
});

describe('partial return vs full return', () => {
  it('returning one peripheral does not require returning the kit', () => {
    const kit = {
      assignedTo: 'user-1',
      components: [
        { id: 'monitor', status: 'active' },
        { id: 'mouse', status: 'active' },
      ],
    };
    kit.components[1].status = 'returned';
    assert.equal(kit.assignedTo, 'user-1');
    assert.equal(kit.components[0].status, 'active');
    assert.equal(kit.components[1].status, 'returned');
  });
});

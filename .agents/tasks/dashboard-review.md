# Dashboard inventory and system count enhancement

The dashboard now displays device-specific inventory breakdowns (keyboards, mice, monitors, headsets, cables), system counts with active/total split, and allocation counts including pending status. The backend aggregates inventory by device type and category, the frontend renders device-specific cards with appropriate icons, and all counts route to their respective list pages.

**Watch for:** 
- **confirmed** — Individual item breakdown uses `isRetired: false` but bulk item breakdown uses `isActive: true` and `status: { $ne: 'discontinued' }`, creating an asymmetry in what counts as "available" between tracking modes
- **confirmed** — The `lowStock` count uses `$expr: { $lte: ['$quantity', '$minStockLevel'] }` across all items, inflating counts with individual-tracked items that have `quantity: 0` by default
- **confirmed** — Allocation stats query `pending` status, but the Allocation schema status enum doesn't include 'pending' (only has 'active', 'returned', 'overdue', etc.), so the count will always return 0

**Verdict**: CHANGES_REQUESTED

## High-level view

The backend aggregates individual-tracked items by `deviceType` (falling back to `category`) and bulk items by `category`, merging both into a single breakdown map with lowercase keys. Individual items filter on `isRetired: false`, while bulk items filter on `isActive: true` and `status: { $ne: 'discontinued' }`, creating inconsistent availability semantics. The `lowStock` count uses `$expr` quantity comparison across all items, but individual-tracked items default to `quantity: 0`, causing every individual item to match the low-stock threshold. The allocation stats query includes `pending` status, but 'pending' isn't in the Allocation schema's status enum, so the count returns 0. The frontend maps known device types to icons and groups unmapped types into "Other Inventory".

<details>
<summary>Issues (3)</summary>

1. **Inconsistent availability filtering** — Individual items use `isRetired: false`, bulk items use `isActive: true` and `status: { $ne: 'discontinued' }`. Standardize on a single semantic for "available" across both tracking modes, or add `isRetired` check to bulk query and `isActive` check to individual query.
2. **Low stock inflated by individual items** — `lowStock` query's `$expr: { $lte: ['$quantity', '$minStockLevel'] }` matches individual-tracked items with `quantity: 0` (the default). Add `trackingMode: 'bulk'` filter to the `$expr` clause or split into separate queries.
3. **Pending allocation count always zero** — Query uses `status: 'pending'` but Allocation schema enum is `['active', 'returned', 'overdue', 'cancelled', 'transferred', 'partial-return']`. Either add 'pending' to the enum or use `approvalStatus: 'pending'` if that's the intended field.

</details>

<details>
<summary>Details</summary>

## Backend inventory breakdown aggregation

`getInventoryStats()` runs two aggregation pipelines: individual items grouped by `deviceType` (fallback to `category`), bulk items grouped by `category` summing `quantity`. Individual matches `trackingMode: 'individual'` and `isRetired: false`. Bulk matches `trackingMode: 'bulk'`, `isActive: true`, and `status: { $ne: 'discontinued' }`.

The asymmetry: a retired individual item is excluded, but a discontinued individual item is not (no status check). A bulk item with `isActive: false` is excluded even if not discontinued. The semantics diverge.

Individual items don't have status filtering, so if an individual item has `status: 'discontinued'` and `isRetired: false`, it counts in the breakdown. Bulk items exclude discontinued explicitly. This gap means "available" has different definitions across tracking modes.

The breakdown merge uses lowercase keys, so `deviceType: 'Mouse'` and `category: 'mouse'` both map to `breakdown['mouse']`.

## Frontend device type mapping

The frontend maps known lowercase keys to icons (keyboard, mouse, monitor, headphone/headphones, cable/cables). Any key not in `deviceTypeMap` accumulates into `otherCount`, rendering as "Other Inventory" with a `Package` icon. All icons are imported from lucide-react.

## Allocation pending status gap

The backend queries `pending` status in `getAllocationStats()`:

```javascript
pending = await Allocation.countDocuments({ ...filter, status: 'pending' });
```

But the Allocation schema status enum is `['active', 'returned', 'overdue', 'cancelled', 'transferred', 'partial-return']` — no 'pending'. The count will always return 0. The `approvalStatus` field has 'pending', but that's a separate field. The frontend displays `stats.allocations.pending` in the activity row with a Clock icon, showing 0 until the schema or query is fixed.

## Low stock count spans tracking modes

The `lowStock` query:

```javascript
lowStock = await InventoryItem.countDocuments({
  $or: [
    { status: 'low-stock' },
    { $expr: { $lte: ['$quantity', '$minStockLevel'] } },
  ],
});
```

This matches all items. Individual-tracked items have `quantity` default 0 and `minStockLevel` default 5, so every individual item matches `$lte: [0, 5]`, inflating low-stock counts. The `status: 'low-stock'` clause is set by pre-save hook only for bulk items, so individual items won't match that unless manually set. The `$expr` clause should filter `trackingMode: 'bulk'`.



</details>

<details>
<summary>File map</summary>

- **backend/services/dailyStatusService.js** — Added `getInventoryStats()` with dual aggregation (individual by deviceType, bulk by category), added `pending` to allocation stats query
- **frontend/src/pages/DashboardPage.jsx** — Replaced stat cards array with systems, allocations, and inventory total cards; added inventory breakdown grid with device-type-specific cards (keyboard, mouse, monitor, headset, cable, other); imported `Cable` and other icons from lucide-react

</details>

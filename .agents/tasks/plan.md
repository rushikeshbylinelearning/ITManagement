# Implementation Plan

## Task: Update Dashboard to Show Comprehensive Inventory and System Counts

This plan enhances the Dashboard page to display device-specific inventory counts (Keyboards, Mice, Monitors, Headsets, Cables, etc.), system counts (active/inactive), and allocation counts (active/overdue/pending).

**Technology Stack:**
- Backend: Node.js + Express 4 + MongoDB + Mongoose 7
- Frontend: React 19 + Vite 6 + Tailwind CSS 4 + lucide-react icons
- Build: `npm run dev:backend` (backend), `npm run dev:frontend` (frontend)
- Test: Node.js native test runner (`npm test` in backend directory)
- No test framework exists for services; verification will be manual via endpoint testing

**Key Patterns:**
- Services follow `dailyStatusService.js` pattern: methods return structured data
- Mongoose aggregation is used for counting documents with grouping
- Dashboard route at `/api/dashboard/stats` passes through service data unchanged
- Frontend DashboardPage uses `statCards` array with icon, color, value, onClick navigation
- Icons from lucide-react: Monitor, Package, Keyboard, Mouse, Headphones, Cable
- Card colors: 'success', 'info', 'warning', 'danger', 'primary'

---

## Implementation Steps

- [ ] 1. **Enhance backend `dailyStatusService.js` to aggregate inventory counts by device type**
      
      Add new methods `getInventoryStats()` and `getInventoryBreakdown()` to query InventoryItem collection. For individual-tracked items (`trackingMode: 'individual'`), group by `deviceType` and sum counts where `isRetired: false`. For bulk items (`trackingMode: 'bulk'`), sum `quantity` grouped by `category`. Return an object with `total` (all items), `lowStock` (status: 'low-stock'), `byDeviceType` (map of deviceType → count), and `byCategory` (map of category → count). Update `getDashboardStats()` to call `getInventoryStats()` and include result as `inventory` field. Add `pending` to allocation stats in `getAllocationStats()` (status: 'pending').
      
      **Files:**
      - `d:\Zip 4\IT\backend\services\dailyStatusService.js`
      
      **Verify:**
      Start backend with `npm run dev:backend` in backend directory, then test endpoint with: `curl -H "Authorization: Bearer <token>" http://localhost:5001/api/dashboard/stats` and confirm response includes `inventory` object with `total`, `lowStock`, `byDeviceType`, and `byCategory` fields, plus `allocations.pending` field.

- [ ] 2. **Update frontend `DashboardPage.jsx` to display new stat cards for systems, allocations, and inventory device types**
      
      Replace the current `statCards` array logic. Add cards for: Systems (total with "X active" subtitle using `stats.systems.active` and `stats.systems.total`, Monitor icon, info color, onClick → /systems), Allocations (total with "X active, Y overdue" subtitle using `stats.allocations.active` and `stats.allocations.overdue`, Package icon, success color, onClick → /allocations). Then add device-specific cards by reading `stats.inventory.byDeviceType`: Keyboards (Keyboard icon), Mice (Mouse icon, note: `stats.inventory.byDeviceType['Mouse']`), Monitors (Monitor icon, note: `stats.inventory.byDeviceType['Monitor']`), Headsets (Headphones icon, note: map 'Headphone' or 'Headphones' deviceType), Cables (Cable icon, note: map 'Cable' or 'Cables' category), and an "Other Inventory" catch-all for remaining counts (Package icon). Each inventory card shows count as value, onClick → /inventory, color 'primary'. Keep the existing `activityItems` section and "Recent Allocations" card unchanged. Ensure responsive grid layout using existing Tailwind classes.
      
      **Files:**
      - `d:\Zip 4\IT\frontend\src\pages\DashboardPage.jsx`
      
      **Verify:**
      Start frontend with `npm run dev:frontend` in frontend directory, navigate to http://localhost:5174/dashboard in browser (after logging in), confirm all new stat cards render with correct counts, icons, and navigation links work.

- [ ] 3. **Add Cable icon import to DashboardPage.jsx**
      
      Import `Cable` from 'lucide-react' alongside existing icon imports (Package, Users, TrendingUp, etc.). If `Headphones` icon is not already imported, add it as well.
      
      **Files:**
      - `d:\Zip 4\IT\frontend\src\pages\DashboardPage.jsx`
      
      **Verify:**
      Run `npm run build:frontend` in frontend directory and confirm no build errors related to missing imports.

- [ ] 4. **Test end-to-end data flow with actual inventory data**
      
      Ensure database has sample InventoryItem records with various `deviceType` values (Monitor, Keyboard, Mouse, etc.) and `trackingMode` values. Restart backend, refresh dashboard in browser, verify counts match database queries. Test navigation from each stat card to respective list pages (/systems, /allocations, /inventory).
      
      **Files:**
      - No file changes
      
      **Verify:**
      Run MongoDB queries to verify counts: `db.inventoryitems.countDocuments({ trackingMode: 'individual', isRetired: false })`, `db.itsystems.countDocuments({})`, `db.allocations.countDocuments({})`. Compare with dashboard display. Click each card and confirm navigation to correct pages.


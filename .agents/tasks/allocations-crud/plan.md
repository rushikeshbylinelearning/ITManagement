# Implementation Plan: Add CRUD and Bulk Operations to Allocations

## Summary of Current State vs. Required Changes

### Backend (d:\Zip 4\IT\backend\routes\allocations.js)
**Currently Exists:**
- ✅ GET `/api/allocations` - List with filtering, sorting (staff can filter by allocatedTo, non-staff see only their own)
- ✅ GET `/api/allocations/export` - Export report as CSV
- ✅ POST `/api/allocations` - Create allocation
- ✅ POST `/api/allocations/import` - Excel import with user/system creation
- ✅ PUT `/api/allocations/:id` - Update (limited to status, purpose, notes, expectedReturnDate, quantity)
- ✅ PUT `/api/allocations/:id/return` - Mark as returned with condition and notes
- ✅ DELETE `/api/allocations/:id` - Delete (blocks active allocations, must be returned/cancelled first)

**Missing:**
- ❌ GET `/api/allocations/:id` - Get single allocation details
- ❌ POST `/api/allocations/bulk-delete` - Delete multiple allocations
- ❌ PUT `/api/allocations/bulk-update` - Update multiple allocations (status, notes, etc.)
- ❌ POST `/api/allocations/bulk-export` - Export selected allocations to CSV

### Frontend (d:\Zip 4\IT\frontend\src\pages\AllocationsPage.jsx)
**Currently Exists:**
- ✅ List view with search, status filter, sort controls
- ✅ Card-based layout with allocation details
- ✅ Checkboxes for row selection (useBulkSelection hook)
- ✅ IntelligentBulkPanel with smart actions: Bulk Return, Bulk Cancel, Bulk Delete (from bulk/pageBulkConfigs.jsx)
- ✅ CreateAllocationModal - form to create new allocation
- ✅ EditAllocationModal - form to edit status, quantity, purpose, notes, expectedReturnDate
- ✅ Import Excel modal
- ✅ Export report button
- ✅ Edit and Delete buttons per card

**Missing/Needs Enhancement:**
- ❌ View modal to display full allocation details (read-only)
- ❌ Action menu/dropdown per card (currently just Edit/Delete buttons)
- ❌ Bulk Export action (select allocations and export those specific ones)
- ❌ Bulk Status Update action (change status on multiple allocations at once)
- ❌ API service methods for getById, bulkDelete, bulkUpdate, bulkExport

### Models & Services
**Allocation Model (backend/models/Allocation.js):**
- Well-defined schema with itemType, item (refPath), allocatedTo, status, dates, approval workflow, audit fields
- Pre-save hook auto-generates allocationId and checks overdue status
- Indexes on allocatedTo, item, status, dates

**API Service (frontend/src/services/api.js):**
- allocationsAPI has: getAll, exportReport, create, importExcel, update, delete, returnItem
- Missing: getById, bulkDelete, bulkUpdate, bulkExport

**Audit Trail:**
- AssetTransaction model (backend/models/AssetTransaction.js) used for audit logging
- Need to create transactions for bulk operations

## Implementation Plan

### Backend Changes (d:\Zip 4\IT\backend\routes\allocations.js)

- [ ] 1. Add GET /api/allocations/:id endpoint to retrieve single allocation details.
      Populate allocatedTo (name, email, referenceCode), item (based on itemModel), createdBy (name).
      Permission check: staff (admin/manager) can view any allocation; non-staff can only view allocations where allocatedTo matches req.user._id (return 403 if not).
      Return 404 if allocation not found.
      Files: backend/routes/allocations.js
      Verify: Start backend (`cd backend && npm run dev`), test with Postman/curl: `GET http://localhost:5001/api/allocations/:id` (replace :id with valid allocation ID). Should return 200 with populated allocation object. Test with non-staff user token to confirm 403 for others' allocations.

- [ ] 2. Add POST /api/allocations/bulk-delete endpoint for deleting multiple allocations.
      Accept JSON body: { ids: [array of allocation _id strings] }.
      For each ID: fetch allocation, skip if not found, validate status (same rule as single DELETE: must not be active - only returned/cancelled can be deleted), delete if valid.
      Return summary JSON: { success: true, deleted: number, skipped: [{id, reason}], errors: [{id, message}] }.
      Use auth + adminOrManager middleware.
      Files: backend/routes/allocations.js
      Verify: Start backend, test with Postman: `POST http://localhost:5001/api/allocations/bulk-delete` with body `{ "ids": ["<id1>", "<id2>"] }`. Should return summary with counts. Confirm active allocations are skipped with reason.

- [ ] 3. Add PUT /api/allocations/bulk-update endpoint for batch updating allocations.
      Accept JSON body: { ids: [array of allocation _id strings], updates: { status?, notes?, expectedReturnDate? } }.
      For each ID: fetch allocation, apply updates to allowed fields (status, notes, expectedReturnDate), save with Mongoose validation.
      Return summary JSON: { success: true, updated: number, skipped: [{id, reason}], errors: [{id, message}] }.
      Use auth + adminOrManager middleware.
      Files: backend/routes/allocations.js
      Verify: Start backend, test with Postman: `PUT http://localhost:5001/api/allocations/bulk-update` with body `{ "ids": ["<id1>"], "updates": { "status": "cancelled", "notes": "Bulk cancelled" } }`. Should return summary. Verify allocations updated in DB.

- [ ] 4. Add POST /api/allocations/bulk-export endpoint for exporting selected allocations to CSV.
      Accept JSON body: { ids: [array of allocation _id strings] }.
      Fetch allocations by IDs, populate allocatedTo (name, email, referenceCode) and item fields.
      Generate CSV using json2csv or csv-stringify (already in dependencies). Include columns: allocationId, itemCode, itemName, allocatedToName, allocatedToEmail, status, allocationDate, expectedReturnDate, quantity, purpose.
      Set response headers: Content-Type: text/csv, Content-Disposition: attachment; filename="allocations-export.csv".
      Use auth + adminOrManager middleware.
      Files: backend/routes/allocations.js
      Verify: Start backend, test with Postman: `POST http://localhost:5001/api/allocations/bulk-export` with body `{ "ids": ["<id1>", "<id2>"] }`, set response type to blob/file. Should download CSV file with allocation data.

- [ ] 5. Add audit trail (AssetTransaction) for bulk operations.
      After successful bulk-delete: create one AssetTransaction per deleted allocation with action 'allocation_deleted', allocation: <id>, performedBy: req.user._id, reason: 'Bulk delete operation'.
      After successful bulk-update: create one AssetTransaction per updated allocation with action 'allocation_updated', allocation: <id>, previousValue: <old status/notes>, newValue: <new status/notes>, performedBy: req.user._id.
      Follow pattern in backend/models/AssetTransaction.js (use create() method).
      Files: backend/routes/allocations.js
      Verify: After testing bulk-delete and bulk-update, check AssetTransaction collection in MongoDB (use MongoDB Compass or mongo shell). Confirm records exist with correct action, allocation ID, and performedBy user ID.

### Frontend Changes

- [ ] 6. Add getById, bulkDelete, bulkUpdate, bulkExport methods to allocationsAPI service.
      getById: (id) => api.get(`/allocations/${id}`)
      bulkDelete: (ids) => api.post('/allocations/bulk-delete', { ids })
      bulkUpdate: (ids, updates) => api.put('/allocations/bulk-update', { ids, updates })
      bulkExport: (ids) => api.post('/allocations/bulk-export', { ids }, { responseType: 'blob' })
      Files: frontend/src/services/api.js
      Verify: Check that frontend code compiles without errors (`cd frontend && npm run build`). These methods will be tested in subsequent steps.

- [ ] 7. Create ViewAllocationModal component in AllocationsPage.jsx for displaying full allocation details.
      Component should accept allocation prop (full allocation object with populated references).
      Display all fields in read-only format: allocationId, itemType, itemName, itemCode, allocatedTo (name, email, referenceCode), status (as Badge), allocationDate, expectedReturnDate, actualReturnDate, quantity, purpose, notes, returnNotes, condition.atAllocation, condition.atReturn, createdAt, updatedAt.
      Use Modal wrapper from @/components/ui, similar to EditAllocationModal structure.
      Add state `const [showViewModal, setShowViewModal] = useState(false)` and `const [viewingAllocation, setViewingAllocation] = useState(null)` to AllocationsPage.
      Add "View" button to each allocation card (before Edit button) with icon Eye from lucide-react. onClick: fetch full allocation data with allocationsAPI.getById(allocation._id), set viewingAllocation, open modal.
      Files: frontend/src/pages/AllocationsPage.jsx
      Verify: Start frontend (`cd frontend && npm run dev`), navigate to http://localhost:5174/allocations. Click "View" button on any allocation card. ViewAllocationModal should open displaying all allocation details. Close modal and verify page still works.

- [ ] 8. Add action menu dropdown to each allocation card for cleaner UI.
      Replace individual Edit/Return/Delete buttons with a dropdown menu triggered by a button with MoreVertical icon (three dots) from lucide-react.
      Menu items: View (open ViewAllocationModal), Edit (open EditAllocationModal), Return (conditional: only if status is active/overdue), Delete.
      Use a simple dropdown component: create inline with useState for open/close, position absolute, close on outside click (useEffect + ref).
      Alternatively, check if @/components/ui exports a Dropdown or Menu component and use that.
      Files: frontend/src/pages/AllocationsPage.jsx
      Verify: Start frontend, navigate to allocations page. Click three-dot menu button on any card. Dropdown should appear with View/Edit/Return/Delete options. Click each option and verify correct action (modal opens or operation executes).

- [ ] 9. Add Bulk Status Update action to createAllocationsBulkConfig in pageBulkConfigs.jsx.
      New action: label 'Bulk Status Update', description 'Update status and notes for selected allocations'.
      Opens a modal (implement BulkStatusUpdateModal inline or as separate component) to select new status (dropdown: active, returned, overdue, cancelled) and optional notes (textarea).
      On confirm: call allocationsAPI.bulkUpdate(selectedIds, { status: selectedStatus, notes: notesValue }).
      Show success notification with count updated, error notification if fails.
      Call onComplete() to refresh allocations list.
      Files: frontend/src/bulk/pageBulkConfigs.jsx, frontend/src/pages/AllocationsPage.jsx (if modal added there)
      Verify: Start frontend, navigate to allocations page. Select multiple allocations with checkboxes. IntelligentBulkPanel should show "Bulk Status Update" button. Click it, modal opens. Select status "cancelled", add notes "Test bulk update", confirm. Allocations should update, success notification appears, list refreshes.

- [ ] 10. Add Bulk Export action to createAllocationsBulkConfig in pageBulkConfigs.jsx.
      New action: label 'Bulk Export', icon FileSpreadsheet, description 'Export selected allocations as CSV'.
      On click: call allocationsAPI.bulkExport(selectedIds), handle blob response, trigger download (create temporary link element, click, revoke URL).
      Follow pattern from existing "Export report" button in AllocationsPage.jsx.
      Show success notification after download starts.
      Files: frontend/src/bulk/pageBulkConfigs.jsx
      Verify: Start frontend, navigate to allocations page. Select multiple allocations. Click "Bulk Export" in IntelligentBulkPanel. CSV file should download with selected allocations data. Open CSV and confirm columns and data are correct.

- [ ] 11. Final integration test and UI polish.
      Test all CRUD operations: Create (existing modal), View (new modal), Edit (existing modal), Delete (existing button/menu).
      Test all bulk operations: Bulk Return (existing), Bulk Cancel (existing), Bulk Delete (existing), Bulk Status Update (new), Bulk Export (new).
      Verify responsive design: test on mobile/tablet viewport sizes. Ensure modals, dropdowns, bulk panel work on small screens.
      Verify error handling: test with invalid IDs, network errors, permission errors. Confirm user-friendly error messages appear.
      Verify success notifications appear after each operation.
      Verify allocations list refreshes after any create/update/delete operation.
      Files: frontend/src/pages/AllocationsPage.jsx, frontend/src/bulk/pageBulkConfigs.jsx
      Verify: Run full manual test suite as described above. Use browser DevTools to check for console errors (should be none). Test with admin and non-admin user accounts to verify permissions. Run frontend build (`cd frontend && npm run build`) - should succeed with no errors or warnings.

## Risks and Caveats

1. **Active Allocation Deletion**: Current DELETE endpoint blocks deletion of active allocations. Bulk-delete must respect this rule. Users must return or cancel allocations before deleting. Document this in error messages.

2. **Audit Trail Performance**: Creating AssetTransaction records for each bulk operation item could be slow for large batches (e.g., 100+ allocations). Consider batching inserts using `AssetTransaction.insertMany()` for better performance.

3. **CSV Export Format**: Ensure bulk-export CSV matches the format of the existing `/export` endpoint for consistency. Reuse the allocationReportService.exportCsv function if possible, or ensure column names and data mapping are identical.

4. **Frontend State Management**: After bulk operations, the allocations list must refresh to show updated data. Ensure `loadAllocations()` is called in each bulk action's `onComplete` callback.

5. **Permission Checks**: GET /:id endpoint must properly restrict non-staff users to only their own allocations. Test with different user roles (admin, manager, user) to verify.

6. **Responsive UI**: The action menu dropdown must work well on mobile. Consider using a modal action sheet on small screens instead of a dropdown menu.

7. **Bulk Operation Limits**: Consider adding a limit (e.g., max 200 allocations per bulk operation) to prevent timeout or memory issues. Document this limit in the UI if implemented.

8. **Browser Compatibility**: CSV download relies on Blob API and URL.createObjectURL. Verify it works in target browsers (Chrome, Firefox, Safari, Edge).

## Verification Summary

**Backend:**
- All endpoints start successfully: `cd backend && npm run dev` (port 5001, no errors)
- Test each new endpoint with Postman/curl
- Verify AssetTransaction records in MongoDB after bulk ops

**Frontend:**
- Frontend builds successfully: `cd frontend && npm run build` (no errors)
- Frontend dev server runs: `cd frontend && npm run dev` (port 5174)
- Manual testing in browser: http://localhost:5174/allocations
- Test all modals (View, Edit, Create), action menu, bulk panel actions
- Verify CSV downloads work
- Check browser console for errors (should be clean)

**Integration:**
- Backend and frontend running together
- Test create allocation → view → edit → bulk update → bulk export → bulk delete flow
- Test with different user roles (admin, manager, user)
- Test on different screen sizes (desktop, tablet, mobile)

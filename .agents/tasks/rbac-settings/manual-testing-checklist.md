# Manual Testing Checklist for RBAC & Admin Settings

This checklist must be completed manually by starting the backend and frontend servers.

## Prerequisites
1. ✅ Backend tests passed (13/13)
2. ✅ Device types seeded (15 types in MongoDB)
3. ✅ Code structure verified
4. ⚠️ Servers must be running for manual tests

## Manual Testing Steps

### Setup
```bash
# Terminal 1: Start Backend
cd backend
npm run dev
# Should start on http://localhost:5001

# Terminal 2: Start Frontend  
cd frontend
npm run dev
# Should start on http://localhost:5174
```

### Test 1: Admin Settings Page Access
- [ ] Login as admin user
- [ ] Verify "Settings" link appears in sidebar
- [ ] Click Settings → verify page loads without errors
- [ ] Verify page title: "Settings"
- [ ] Verify subtitle: "Manage application settings"

### Test 2: Device Types List
- [ ] Verify 15 device types displayed in table/list
- [ ] Verify each row shows: Icon (emoji), Name, Description, Status badge, Sort Order, Actions
- [ ] Verify all emojis render correctly: 🖥️ ⌨️ 🖱️ 💻 🖨️ etc.
- [ ] Verify status badges show "Active" for all items

### Test 3: Add Device Type
- [ ] Click "Add Device Type" button
- [ ] Modal opens with title "Add Device Type"
- [ ] Fill form:
  - Name: "External HDD"
  - Description: "External hard drives"
  - Icon: "💾"
  - Active: checked
  - Sort Order: 16
- [ ] Click "Create" button
- [ ] Verify modal closes
- [ ] Verify "External HDD 💾" appears in list
- [ ] Verify browser console has no errors

### Test 4: Edit Device Type
- [ ] Click Edit icon on "Monitor" row
- [ ] Modal opens with pre-filled data
- [ ] Change description to "Display monitors and screens (updated)"
- [ ] Click "Update" button
- [ ] Verify modal closes
- [ ] Verify updated description shows in list
- [ ] Refresh page → verify changes persist

### Test 5: Toggle Active Status
- [ ] Click toggle/switch on "Keyboard" row
- [ ] Verify status badge changes to "Inactive"
- [ ] Click toggle again
- [ ] Verify status badge changes back to "Active"
- [ ] Verify browser console has no errors

### Test 6: Drag-and-Drop Reorder
- [ ] Grab "Mouse 🖱️" row by drag handle
- [ ] Drag it above "Keyboard ⌨️"
- [ ] Release
- [ ] Verify list reorders immediately
- [ ] Refresh page
- [ ] Verify new order persists (Mouse now before Keyboard)

### Test 7: Delete Device Type (No Assets)
- [ ] Click Delete icon on "External HDD" (just created, no assets)
- [ ] Confirmation modal opens
- [ ] Verify warning text mentions soft delete if assets exist
- [ ] Click "Delete" button
- [ ] Verify "External HDD" disappears from list
- [ ] Check MongoDB: verify document removed (hard delete)

### Test 8: Delete Device Type (With Assets)
- [ ] First, create an asset using "Printer" device type (see Test 11)
- [ ] Go back to Settings
- [ ] Click Delete icon on "Printer"
- [ ] Confirmation modal opens
- [ ] Click "Delete" button
- [ ] Verify "Printer" status changes to "Inactive" (soft delete)
- [ ] Verify "Printer" still shows in list but with "Inactive" badge
- [ ] Check MongoDB: verify document still exists with isActive=false

### Test 9: Dynamic Device Types in Inventory
- [ ] Navigate to Inventory page
- [ ] Click "Add Asset" button
- [ ] Verify "Device Type" dropdown populates dynamically
- [ ] Verify dropdown shows all active device types with emojis:
  - "🖥️ Monitor"
  - "⌨️ Keyboard"
  - "🖱️ Mouse"
  - "💻 Laptop"
  - etc.
- [ ] Verify "External HDD" NOT in list (deleted)
- [ ] Verify "Printer" NOT in list if marked inactive (or IS in list if still active)

### Test 10: Create Asset with New Device Type
- [ ] In Add Asset modal, select "💻 Laptop"
- [ ] Fill required fields:
  - Brand: "Dell"
  - Model: "Latitude 7420"
  - Serial Number: "ABC123"
  - Status: "Available"
- [ ] Click "Submit"
- [ ] Verify asset created successfully
- [ ] Verify asset shows in inventory list
- [ ] Click asset to view details
- [ ] Verify device type shows as "💻 Laptop" with emoji

### Test 11: Verify Backend Stores deviceTypeRef
- [ ] Open MongoDB compass/shell
- [ ] Query: `db.inventoryitems.findOne({serialNumber: "ABC123"})`
- [ ] Verify document has `deviceTypeRef` field with ObjectId
- [ ] Verify `category` field also exists (backward compatibility)
- [ ] Query: `db.devicetypes.findOne({name: "Laptop"})`
- [ ] Verify ObjectId matches the asset's deviceTypeRef

### Test 12: User Role Management
- [ ] Navigate to Users page
- [ ] Verify role filter dropdown has 6 options:
  - All Roles
  - Super Admin
  - Admin
  - Manager
  - Technician
  - User
  - Viewer
- [ ] Click Edit on a user
- [ ] Verify Role dropdown has 6 options
- [ ] If logged in as admin (not super_admin):
  - [ ] Verify "Super Admin" option is disabled
  - [ ] Try to select it → should be grayed out/not selectable

### Test 13: Super Admin Role Assignment (need super_admin user)
- [ ] Create/login as super_admin user (may need to update MongoDB manually first)
- [ ] Navigate to Users page
- [ ] Click Edit on a user
- [ ] Verify "Super Admin" option is enabled (not disabled)
- [ ] Select "Super Admin"
- [ ] Save
- [ ] Verify user role updated to "Super Admin"
- [ ] Verify role badge shows "Super Admin" with danger variant

### Test 14: Role-Based Sidebar
- [ ] Login as regular user (role: "user")
  - [ ] Verify Settings link NOT visible in sidebar
- [ ] Login as technician (role: "technician")
  - [ ] Verify Workstations link visible
  - [ ] Verify Allocations link visible
  - [ ] Verify Users link NOT visible
  - [ ] Verify Settings link NOT visible
- [ ] Login as manager (role: "manager")
  - [ ] Verify Users link visible
  - [ ] Verify Settings link NOT visible
- [ ] Login as admin (role: "admin")
  - [ ] Verify ALL links visible including Settings
- [ ] Login as super_admin (role: "super_admin")
  - [ ] Verify ALL links visible including Settings

### Test 15: Role-Based Route Protection
- [ ] Login as regular user
- [ ] Navigate directly to: `http://localhost:5174/settings`
- [ ] Verify redirects to `/dashboard`
- [ ] Browser console should show no errors
- [ ] Login as admin
- [ ] Navigate to: `http://localhost:5174/settings`
- [ ] Verify Settings page loads successfully

### Test 16: Viewer Role (Read-Only)
- [ ] Create user with role "viewer" (via Users page or MongoDB)
- [ ] Login as viewer
- [ ] Verify limited UI access (specific behavior depends on implementation)
- [ ] Try to access restricted pages → verify appropriate redirects

### Test 17: Backward Compatibility
- [ ] Find or create an asset that only has `category` field (no deviceTypeRef)
- [ ] Click Edit on that asset
- [ ] Verify AssetFormModal loads without errors
- [ ] Verify Device Type dropdown populates
- [ ] Verify a device type is pre-selected (if possible to match category name)
- [ ] Change device type to something else
- [ ] Save
- [ ] Check MongoDB: verify asset now has `deviceTypeRef` field populated
- [ ] Verify asset still has `category` field for backward compatibility

### Test 18: Settings API Permissions
Using curl or Postman:
- [ ] GET /api/settings/device-types with user token → should succeed (auth only)
- [ ] POST /api/settings/device-types with user token → should return 403
- [ ] POST /api/settings/device-types with admin token → should succeed (201)
- [ ] PUT /api/settings/device-types/:id with manager token → should return 403
- [ ] PUT /api/settings/device-types/:id with admin token → should succeed
- [ ] DELETE /api/settings/device-types/:id with technician token → should return 403
- [ ] DELETE /api/settings/device-types/:id with admin token → should succeed
- [ ] GET /api/settings/general with user token → should return 403 (requireRoleLevel(4))
- [ ] GET /api/settings/general with admin token → should succeed
- [ ] PUT /api/settings/general with admin token → should return 403 (super_admin only)
- [ ] PUT /api/settings/general with super_admin token → should succeed

### Test 19: MongoDB State Final Check
```javascript
// Check device types count
db.devicetypes.find().count() // Should be 15 (or 14 if deleted External HDD)

// Check active device types
db.devicetypes.find({isActive: true}).count() // Should be most of them

// Check user roles
db.users.distinct('role') // Should show all 6 roles

// Check assets with deviceTypeRef
db.inventoryitems.find({deviceTypeRef: {$exists: true}}).count() // Should be > 0

// Check asset population
db.inventoryitems.findOne({serialNumber: "ABC123"})
// Should have deviceTypeRef field with ObjectId
```

### Test 20: Browser Console Errors
- [ ] After completing all tests above
- [ ] Check browser console (F12 → Console tab)
- [ ] Verify NO errors present
- [ ] Verify NO 404 errors in Network tab
- [ ] Verify NO failed API calls (except expected 403s from permission tests)

## Test Results Summary
- Total Tests: 20
- Passed: ___
- Failed: ___
- Blocked: ___

## Issues Found
(Document any issues discovered during manual testing)

1. Issue: 
   - Description:
   - Steps to reproduce:
   - Expected behavior:
   - Actual behavior:
   - Severity: (Critical/High/Medium/Low)

## Notes
- All automated tests passed before manual testing
- Device types seeded successfully
- Code structure verified correct
- Manual testing completed by: ____________
- Date: ____________

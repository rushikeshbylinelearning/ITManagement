# FEAT-003 Manual Testing Guide

## Prerequisites
1. Backend running on http://localhost:5001
2. Frontend running on http://localhost:5174
3. Admin user credentials available
4. Regular user credentials available

## Test Scenarios

### Test 1: Settings Link Visibility (Admin User)
- [ ] Login as admin user
- [ ] Verify Settings link appears in sidebar navigation
- [ ] Settings icon should be visible (gear icon)

### Test 2: Settings Link Visibility (Regular User)
- [ ] Login as regular user (role: 'user')
- [ ] Verify Settings link DOES NOT appear in sidebar
- [ ] Try to access /settings directly via URL
- [ ] Should redirect to /dashboard

### Test 3: Settings Page Access
- [ ] As admin, click Settings link
- [ ] Should navigate to /settings
- [ ] Page should show "Settings" as title
- [ ] Subtitle: "Manage application settings"
- [ ] Device Types section should be visible

### Test 4: Device Types List Display
- [ ] Verify table shows 15 seeded device types
- [ ] Each row should show: drag handle, icon, name, description, status badge, sort order, actions
- [ ] Icons should display as emojis (🖥️, ⌨️, 🖱️, etc.)
- [ ] Status badges should show "Active" in green
- [ ] Action buttons (Edit, Delete) should be visible

### Test 5: Add Device Type
- [ ] Click "Add Device Type" button
- [ ] Modal should open with form
- [ ] Fill in: Name: "External HDD", Icon: "💾", Description: "External hard drive"
- [ ] isActive checkbox should be checked by default
- [ ] Click Create
- [ ] Modal should close
- [ ] New device type should appear in the list
- [ ] Should see success behavior (list refreshes)

### Test 6: Edit Device Type
- [ ] Click Edit icon on "Monitor" row
- [ ] Modal should open pre-filled with existing data
- [ ] Change description to "High-resolution display monitor"
- [ ] Click Update
- [ ] Modal should close
- [ ] Updated description should appear in the list

### Test 7: Delete Device Type
- [ ] Click Delete icon on "External HDD" (created in Test 5)
- [ ] Confirmation modal should open
- [ ] Shows device type name in the message
- [ ] Warns about assets using it
- [ ] Click Delete
- [ ] Modal should close
- [ ] Device type should disappear from list OR show as inactive

### Test 8: Toggle Active Status
- [ ] Click on the "Active" badge for "Keyboard"
- [ ] Badge should change to "Inactive" (gray)
- [ ] Should happen immediately (no modal)
- [ ] Click badge again
- [ ] Should change back to "Active" (green)

### Test 9: Drag and Drop Reorder
- [ ] Hover over grip icon (vertical dots) on "Mouse" row
- [ ] Cursor should change to grab cursor
- [ ] Drag "Mouse" row above "Keyboard" row
- [ ] Release
- [ ] Rows should reorder
- [ ] Refresh the page
- [ ] New order should persist

### Test 10: Error Handling
- [ ] Try to add a device type with empty name
- [ ] Should show validation error "Name is required"
- [ ] Should not submit form
- [ ] Fill name and submit
- [ ] Should work

### Test 11: Loading States
- [ ] Observe spinner while page initially loads device types
- [ ] During form submission, button should show loading state
- [ ] During delete, button should show loading state

### Test 12: Console Errors
- [ ] Open browser console (F12)
- [ ] Perform all above actions
- [ ] Verify NO console errors appear
- [ ] Network tab should show successful API calls

## Expected Results Summary
- ✅ Settings link visible only to admin/super_admin
- ✅ Non-admin users cannot access /settings
- ✅ Device types CRUD operations work
- ✅ Drag-and-drop reordering works and persists
- ✅ Toggle active/inactive works
- ✅ All modals function correctly
- ✅ Form validation works
- ✅ Loading states display properly
- ✅ No console errors during any interaction

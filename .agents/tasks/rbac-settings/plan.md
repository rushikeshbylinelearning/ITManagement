# Implementation Plan: RBAC and Admin Settings

## Overview
Implement role-based access control (RBAC) with extended user roles (super_admin, viewer), an Admin Settings page for managing device types, and dynamic device type dropdowns throughout the application. This plan is organized into 4 sequentially dependent features.

**Project Context:**
- MERN monorepo: Express + MongoDB backend (port 5001), React 19 + Vite frontend (dev port 5174)
- Backend: Node.js, Mongoose models, JWT auth (httpOnly cookies), Socket.io, asyncHandler pattern
- Frontend: React 19, React Router 7, Tailwind CSS 4, axios API client, AuthContext, PrivateRoute guards
- Build: npm workspaces, nodemon (backend dev), Vite (frontend dev)
- Test: Node built-in test runner (backend/tests), no frontend tests
- Verification: Manual testing via UI + backend test suite

---

## FEAT-001: Backend Foundation (DeviceType Model, RBAC Middleware, User Role Extension)

**Description:** Create DeviceType model, extend User role enum to 6 roles, implement RBAC middleware with role hierarchy, and seed default device types.

**Steps:**

- [ ] 1. Create `backend/models/DeviceType.js`
      - Schema fields: name (String, required, unique, trim), description (String), icon (String for emoji), isActive (Boolean, default true), sortOrder (Number, default 0), timestamps
      - Indexes: name (unique), isActive, sortOrder
      - Static method: getActiveTypes() to return active types sorted by sortOrder
      - Files: `backend/models/DeviceType.js` (new)
      - Verify: Start backend (`cd backend && npm run dev`), check console for no errors loading model

- [ ] 2. Extend User model role enum
      - In `backend/models/User.js`, change role enum from `['user', 'admin', 'manager', 'technician']` to `['user', 'admin', 'manager', 'technician', 'super_admin', 'viewer']`
      - Keep default value as `'user'`
      - Add index on `role` field if not present: `userSchema.index({ role: 1 });`
      - Files: `backend/models/User.js`
      - Verify: Query MongoDB: `db.users.findOne()` and confirm role enum accepts 'super_admin' and 'viewer' without validation errors

- [ ] 3. Create RBAC middleware
      - Create `backend/middleware/rbac.js` with:
        - Role hierarchy map: `{ super_admin: 5, admin: 4, manager: 3, technician: 2, user: 1, viewer: 0 }`
        - Helper functions: `getRoleLevel(role)`, `hasRoleLevel(user, minLevel)`
        - Middleware factory: `requireRole(...roles)` returns middleware that checks `req.user.role` is in roles array, else 403
        - Middleware factory: `requireRoleLevel(minLevel)` returns middleware that checks user's role level >= minLevel, else 403
      - Export all helpers
      - Files: `backend/middleware/rbac.js` (new)
      - Verify: Import in Node REPL and test `getRoleLevel('admin')` returns 4, `requireRole('admin')` returns a function

- [ ] 4. Export RBAC helpers in middleware index
      - Update `backend/middleware/index.js`
      - Import from `./rbac.js`: `requireRole`, `requireRoleLevel`, `getRoleLevel`, `hasRoleLevel`
      - Add to module.exports object
      - Files: `backend/middleware/index.js`
      - Verify: `cd backend && node -e "const { requireRole } = require('./middleware'); console.log(typeof requireRole);"` outputs 'function'

- [ ] 5. Create device types seed script
      - Create `backend/scripts/seedDeviceTypes.js` following pattern from `backend/scripts/seedAdminUser.js`
      - Seed 15 device types with sortOrder 1-15:
        1. Monitor (icon: '🖥️', description: 'Display monitors')
        2. Keyboard (icon: '⌨️', description: 'Keyboards')
        3. Mouse (icon: '🖱️', description: 'Mice and pointing devices')
        4. Laptop (icon: '💻', description: 'Laptop computers')
        5. Desktop PC (icon: '🖥️', description: 'Desktop computers')
        6. Printer (icon: '🖨️', description: 'Printers')
        7. Scanner (icon: '📠', description: 'Scanners')
        8. Network Equipment (icon: '🌐', description: 'Routers, switches, etc.')
        9. Server (icon: '🗄️', description: 'Server hardware')
        10. Tablet (icon: '📱', description: 'Tablets')
        11. Mobile Phone (icon: '📱', description: 'Mobile phones')
        12. Webcam (icon: '📷', description: 'Webcams')
        13. Headset (icon: '🎧', description: 'Headsets')
        14. Docking Station (icon: '🔌', description: 'Docking stations')
        15. UPS (icon: '🔋', description: 'Uninterruptible Power Supply')
      - All with `isActive: true`
      - Check for existing device types by name before inserting (skip if exists)
      - Add script to `backend/package.json` scripts: `"seed:device-types": "node scripts/seedDeviceTypes.js"`
      - Files: `backend/scripts/seedDeviceTypes.js` (new), `backend/package.json`
      - Verify: `cd backend && npm run seed:device-types`, then query MongoDB: `db.devicetypes.find().sort({sortOrder:1}).pretty()` shows 15 docs with emojis

- [ ] 6. Extend Asset model with deviceTypeRef
      - In `backend/models/Asset.js`, add new field after `category`:
        ```javascript
        deviceTypeRef: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'DeviceType',
          sparse: true,
        }
        ```
      - Keep existing `category` enum field unchanged (backward compatibility)
      - Add sparse index: `assetSchema.index({ deviceTypeRef: 1 });`
      - Files: `backend/models/Asset.js`
      - Verify: Start backend and query existing assets: `db.assets.findOne()` confirms field exists and existing assets (with category only) remain valid

**Verification Summary:**
- Run `cd backend && npm run seed:device-types` — confirms 15 device types created
- Run `cd backend && npm test` — existing tests pass
- Start backend: `cd backend && npm run dev` — no startup errors
- MongoDB queries confirm User role enum, DeviceType docs, Asset deviceTypeRef field

---

## FEAT-002: Backend Settings API (Device Type CRUD, General Settings, Asset Filtering)

**Description:** Create `/api/settings` routes for device type CRUD (admin+ access), general settings (super_admin only), and extend Asset API to filter by deviceType.

**Steps:**

- [ ] 1. Create Settings routes file
      - Create `backend/routes/settings.js`
      - Import: express, DeviceType model, asyncHandler, auth, requireRoleLevel/requireRole from middleware
      - Define routes (see step details below)
      - Export router
      - Files: `backend/routes/settings.js` (new)
      - Verify: File exists and router exported

- [ ] 2. Implement device type routes
      - `GET /` (device-types list): auth middleware, return active device types sorted by sortOrder. Accessible to all authenticated users.
      - `POST /` (create): auth + requireRoleLevel(4) [admin+], validate req.body (name required), create DeviceType, return 201 with created doc
      - `PUT /:id` (update): auth + requireRoleLevel(4), validate id, update name/description/icon/isActive/sortOrder, return updated doc
      - `DELETE /:id` (delete): auth + requireRoleLevel(4), check if assets reference it (Asset.countDocuments({ deviceTypeRef: id })), if count > 0 soft delete (isActive=false) else hard delete, return success message
      - `PATCH /:id/toggle` (toggle active): auth + requireRoleLevel(4), toggle isActive boolean, return updated doc
      - `PUT /reorder` (bulk reorder): auth + requireRoleLevel(4), accept array of {id, sortOrder}, loop and update each DeviceType.sortOrder, return success
      - Use asyncHandler wrapper for all routes
      - Files: `backend/routes/settings.js`
      - Verify: Test with curl/Postman (see verification steps below)

- [ ] 3. Implement general settings routes
      - `GET /general`: auth + requireRoleLevel(4) [admin+], return hardcoded object `{appName: 'Byline IT Management', version: '2.0.0', maintenanceMode: false}`
      - `PUT /general`: auth + requireRole('super_admin'), accept updates (future: persist to GeneralSettings model), for now return success or no-op
      - Files: `backend/routes/settings.js`
      - Verify: curl with admin token returns settings object, PUT with admin token returns 403, PUT with super_admin token succeeds

- [ ] 4. Register settings routes in server
      - In `backend/server.js`, after the line `app.use('/api/announcements', ...)` and before `// JSON Error Handler` comment, add:
        ```javascript
        app.use('/api/settings', require('./routes/settings'));
        ```
      - Files: `backend/server.js`
      - Verify: Start backend, curl `http://localhost:5001/api/settings/device-types` (with auth) returns JSON array

- [ ] 5. Extend Asset routes with deviceType filtering
      - In `backend/routes/assets.js`, GET `/` endpoint, add query param support:
        - After existing `if (category) query.category = category;` line, add:
          ```javascript
          if (req.query.deviceType) {
            query.deviceTypeRef = req.query.deviceType; // ObjectId string
          }
          ```
      - In Asset.find() populate call, add `.populate('deviceTypeRef', 'name icon')`
      - In POST and PUT routes, if `req.body.deviceType` (ObjectId) is provided, set `asset.deviceTypeRef = req.body.deviceType`
      - Files: `backend/routes/assets.js`
      - Verify: curl `GET /api/assets?deviceType=<valid-id>` returns filtered assets with populated deviceTypeRef

**Verification Summary:**
- Start backend: `cd backend && npm run dev`
- curl tests (with admin JWT token in Authorization header):
  - `curl -H "Authorization: Bearer <admin-token>" http://localhost:5001/api/settings/device-types` → returns array of 15 device types
  - `curl -X POST -H "Authorization: Bearer <admin-token>" -H "Content-Type: application/json" -d '{"name":"Test Device","icon":"🔧"}' http://localhost:5001/api/settings/device-types` → returns 201
  - `curl -X PUT -H "Authorization: Bearer <admin-token>" -H "Content-Type: application/json" -d '{"description":"Updated"}' http://localhost:5001/api/settings/device-types/<id>` → success
  - `curl -X DELETE -H "Authorization: Bearer <admin-token>" http://localhost:5001/api/settings/device-types/<id>` → success
  - curl with user token (not admin) → returns 403
  - `curl -H "Authorization: Bearer <admin-token>" http://localhost:5001/api/settings/general` → returns settings object
  - `curl -X PUT -H "Authorization: Bearer <admin-token>" http://localhost:5001/api/settings/general` → 403 (only super_admin)
  - `curl -H "Authorization: Bearer <admin-token>" http://localhost:5001/api/assets?deviceType=<id>` → filtered assets
- Verify existing assets (category-only) still return in GET /api/assets

---

## FEAT-003: Frontend Settings Page and Device Type Management UI

**Description:** Create Admin Settings page (visible only to admin/super_admin), DeviceTypesManager component with CRUD table, role-based sidebar nav, and route protection.

**Steps:**

- [ ] 1. Add settingsAPI to api.js
      - In `frontend/src/services/api.js`, add after allocationsAPI export:
        ```javascript
        export const settingsAPI = {
          getDeviceTypes: () => api.get('/settings/device-types'),
          createDeviceType: (data) => api.post('/settings/device-types', data),
          updateDeviceType: (id, data) => api.put(`/settings/device-types/${id}`, data),
          deleteDeviceType: (id) => api.delete(`/settings/device-types/${id}`),
          toggleDeviceType: (id) => api.patch(`/settings/device-types/${id}/toggle`),
          reorderDeviceTypes: (orderArray) => api.put('/settings/device-types/reorder', { order: orderArray }),
          getGeneralSettings: () => api.get('/settings/general'),
          updateGeneralSettings: (data) => api.put('/settings/general', data),
        };
        ```
      - Files: `frontend/src/services/api.js`
      - Verify: Import in browser console and check `settingsAPI` exists

- [ ] 2. Create SettingsPage component
      - Create `frontend/src/pages/SettingsPage.jsx`
      - Use PageLayout with title='Settings', subtitle='Manage application settings'
      - Import DeviceTypesManager (will create next)
      - Render tabs or sections: 'Device Types' (default visible), 'General' (placeholder for future)
      - In Device Types section, render `<DeviceTypesManager />`
      - Export as default SettingsPage
      - Files: `frontend/src/pages/SettingsPage.jsx` (new)
      - Verify: Component renders without errors (test in isolation or in App)

- [ ] 3. Create DeviceTypesManager component
      - Create `frontend/src/components/settings/DeviceTypesManager.jsx` (new directory: `frontend/src/components/settings/`)
      - State: deviceTypes array, loading, error
      - useEffect: fetch settingsAPI.getDeviceTypes() on mount, set deviceTypes
      - Render: Card with table/list of device types (columns: Icon, Name, Description, Status badge [Active/Inactive], Sort Order, Actions)
      - Action buttons per row: Edit (opens modal), Delete (opens confirmation modal), Toggle Active (switch)
      - Top-right: Add Device Type button (opens modal)
      - Use @hello-pangea/dnd for drag-and-drop reordering by sortOrder:
        - Wrap rows in `<DragDropContext onDragEnd={handleDragEnd}>`
        - `<Droppable droppableId="device-types">`
        - Each row: `<Draggable draggableId={dt._id} index={index}>`
        - onDragEnd: reorder local state, call settingsAPI.reorderDeviceTypes with new order [{id, sortOrder}, ...]
      - Import and use DeviceTypeFormModal (next step) and DeleteDeviceTypeModal
      - Use existing UI components: Button, Card, Badge, Spinner, Modal from components/ui/
      - Files: `frontend/src/components/settings/DeviceTypesManager.jsx` (new)
      - Verify: Renders list of device types, drag-and-drop works, buttons open modals

- [ ] 4. Create DeviceTypeFormModal component
      - Create `frontend/src/components/settings/DeviceTypeFormModal.jsx`
      - Props: isOpen, onClose, item (for edit mode), onSuccess (callback after save)
      - State: formData {name, description, icon, isActive, sortOrder}, loading, error
      - Form fields: name (Input, required), description (Textarea), icon (Input, placeholder 'Emoji or icon name'), isActive (checkbox, default true), sortOrder (Input type=number, optional)
      - onSubmit: call settingsAPI.createDeviceType(formData) or updateDeviceType(item._id, formData), handle errors, call onSuccess and onClose on success
      - Use Modal, Input, Textarea, Button, Spinner components
      - Files: `frontend/src/components/settings/DeviceTypeFormModal.jsx` (new)
      - Verify: Modal opens, form submits, creates/updates device type

- [ ] 5. Create DeleteDeviceTypeModal component
      - Create `frontend/src/components/settings/DeleteDeviceTypeModal.jsx`
      - Props: isOpen, onClose, deviceType, onSuccess
      - Show device type name, warning text ("Are you sure? This will deactivate the device type if assets are using it.")
      - Buttons: Cancel, Confirm Delete (danger variant)
      - onConfirm: call settingsAPI.deleteDeviceType(deviceType._id), handle errors, call onSuccess and onClose
      - Files: `frontend/src/components/settings/DeleteDeviceTypeModal.jsx` (new)
      - Verify: Modal confirms, deletes device type on confirm

- [ ] 6. Update AuthContext with isSuperAdmin and isViewer
      - In `frontend/src/contexts/AuthContext.jsx`, add to context value object (after isStaff):
        ```javascript
        isSuperAdmin: user?.role === 'super_admin',
        isViewer: user?.role === 'viewer',
        ```
      - Files: `frontend/src/contexts/AuthContext.jsx`
      - Verify: useAuth() in a component shows isSuperAdmin and isViewer values

- [ ] 7. Add Settings link to sidebar
      - In `frontend/src/components/ui/Layout.jsx`, import Settings icon from lucide-react at top
      - In navItems array, after Allocations item, add:
        ```javascript
        ...(isAdmin || isSuperAdmin ? [{ path: '/settings', label: 'Settings', icon: Settings }] : []),
        ```
      - Ensure useAuth() is called and isSuperAdmin is destructured
      - Files: `frontend/src/components/ui/Layout.jsx`
      - Verify: Settings link appears in sidebar for admin, not for regular users

- [ ] 8. Add SettingsPage route to App
      - In `frontend/src/App.jsx`, import SettingsPage from '@/pages'
      - Inside Layout Routes, after `/allocations` route and before 404 route, add:
        ```javascript
        <Route
          path="/settings"
          element={
            <PrivateRoute requireAdmin>
              <SettingsPage />
            </PrivateRoute>
          }
        />
        ```
      - Files: `frontend/src/App.jsx`
      - Verify: Navigating to /settings as admin shows Settings page, as user redirects to /dashboard

- [ ] 9. Export SettingsPage in pages index
      - In `frontend/src/pages/index.js`, add:
        ```javascript
        export { default as SettingsPage } from './SettingsPage';
        ```
      - Files: `frontend/src/pages/index.js`
      - Verify: Import in App.jsx works without errors

**Verification Summary:**
- Start backend: `cd backend && npm run dev`
- Start frontend: `cd frontend && npm run dev`
- Login as admin user (role: 'admin')
  - Verify Settings link appears in sidebar
  - Navigate to /settings
  - Verify Device Types list displays with 15 seeded device types (icon emoji, name, status badge, sortOrder)
  - Click Add Device Type, fill form (name: 'External HDD', icon: '💾'), submit → verify appears in list
  - Click Edit on 'Monitor', change description, save → verify update reflected
  - Click Delete on 'External HDD', confirm → verify disappears or shows as inactive
  - Toggle Active switch on 'Keyboard' → verify badge changes and persists
  - Drag 'Mouse' above 'Keyboard' in list → verify sortOrder updates and persists on page refresh
- Login as regular user (role: 'user')
  - Verify Settings link NOT visible in sidebar
  - Navigate directly to /settings → verify redirect to /dashboard
- Verify console has no errors during all interactions

---

## FEAT-004: Dynamic Device Type Dropdowns and Role Management UI

**Description:** Replace hardcoded DEVICE_TYPES array in AssetFormModal with dynamic fetch. Add role selector to User Management page with all 6 roles. Full RBAC UI integration.

**Steps:**

- [ ] 1. Update AssetFormModal with dynamic device types
      - In `frontend/src/components/inventory/AssetFormModal.jsx`:
        - Remove hardcoded `const DEVICE_TYPES = [...]` array at top
        - Import settingsAPI from '@/services/api'
        - Add state: `const [deviceTypes, setDeviceTypes] = useState([]);`
        - Add useEffect to fetch device types on mount:
          ```javascript
          useEffect(() => {
            settingsAPI.getDeviceTypes()
              .then(res => setDeviceTypes(res.data.deviceTypes || []))
              .catch(err => console.error('Failed to load device types:', err));
          }, []);
          ```
        - Update Device Type `<Select>` to map over deviceTypes:
          ```javascript
          <Select value={formData.deviceType} onChange={...} required>
            <option value="">Select device type</option>
            {deviceTypes.map(dt => (
              <option key={dt._id} value={dt._id}>
                {dt.icon} {dt.name}
              </option>
            ))}
          </Select>
          ```
        - Store dt._id (ObjectId string) in formData.deviceType
      - Files: `frontend/src/components/inventory/AssetFormModal.jsx`
      - Verify: Open Add Asset modal, dropdown shows dynamic list with emojis

- [ ] 2. Update AssetFormModal payload to send deviceType
      - In handleSubmit, when building payload object:
        - If formData.deviceType is a valid ObjectId (selected from dropdown), add `deviceType: formData.deviceType` to payload
        - Keep existing `category: formData.deviceType` (or map deviceType to category name for backward compat)
        - Send both fields to backend: `{ deviceType: '<ObjectId>', category: 'Monitor', ... }`
      - Files: `frontend/src/components/inventory/AssetFormModal.jsx`
      - Verify: Create asset, check MongoDB: asset has deviceTypeRef field populated

- [ ] 3. Update UsersPage EditUserModal with all roles
      - In `frontend/src/pages/UsersPage.jsx`, EditUserModal component, update role `<Select>` options from `['user', 'manager', 'admin']` to:
        ```javascript
        <Select label="Role" value={formData.role} onChange={...}>
          <option value="viewer">Viewer</option>
          <option value="user">User</option>
          <option value="technician">Technician</option>
          <option value="manager">Manager</option>
          <option value="admin">Admin</option>
          <option value="super_admin" disabled={!isSuperAdmin}>Super Admin</option>
        </Select>
        ```
      - Destructure isSuperAdmin from useAuth()
      - Disable 'super_admin' option if current user is not super_admin
      - Files: `frontend/src/pages/UsersPage.jsx`
      - Verify: Edit user modal shows 6 role options, super_admin disabled for non-super_admin users

- [ ] 4. Update AuthContext role helpers
      - In `frontend/src/contexts/AuthContext.jsx`, update role helper logic:
        - `isAdmin: ['admin', 'super_admin'].includes(user?.role)`
        - `isManager: ['manager', 'admin', 'super_admin'].includes(user?.role)`
        - `isStaff: ['admin', 'manager', 'technician', 'super_admin'].includes(user?.role)`
        - Already added isSuperAdmin in FEAT-003
        - Add isViewer: `user?.role === 'viewer'`
      - Files: `frontend/src/contexts/AuthContext.jsx`
      - Verify: Login as each role, check context values in React DevTools

- [ ] 5. Add requireStaff prop to PrivateRoute
      - In `frontend/src/components/PrivateRoute.jsx`, add requireStaff prop (boolean, default false)
      - If requireStaff=true and !isStaff, return `<Navigate to="/dashboard" replace />`
      - Destructure isStaff from useAuth()
      - Files: `frontend/src/components/PrivateRoute.jsx`
      - Verify: Wrap a route with `<PrivateRoute requireStaff>`, login as viewer, verify redirect

- [ ] 6. Backend: Restrict super_admin role assignment
      - In `backend/routes/users.js`, PUT `/:id` endpoint, before saving user, add check:
        ```javascript
        if (req.body.role === 'super_admin' && req.user.role !== 'super_admin') {
          return res.status(403).json({
            success: false,
            msg: 'Only super admins can assign super admin role',
          });
        }
        ```
      - Files: `backend/routes/users.js`
      - Verify: curl PUT /api/users/:id with admin token and role=super_admin → 403, with super_admin token → success

- [ ] 7. Test role hierarchy frontend integration
      - Login as viewer: verify can see dashboard, cannot access Users, limited UI (no Add/Edit buttons if implemented)
      - Login as user: verify normal user experience
      - Login as technician: verify sees Workstations and Allocations (staff features), no Users link
      - Login as manager: verify sees Users link, can edit users (except assign super_admin)
      - Login as admin: verify full access except cannot assign super_admin role
      - Login as super_admin: verify can assign super_admin role to others
      - Files: N/A (testing)
      - Verify: All role behaviors match expectations

- [ ] 8. Test backward compatibility with existing assets
      - Edit an asset created before FEAT-004 (has category but no deviceTypeRef)
      - Verify AssetFormModal loads without errors
      - Verify Device Type dropdown populates
      - Verify can change device type and save
      - Query MongoDB: verify deviceTypeRef now populated
      - Files: N/A (testing)
      - Verify: Legacy assets upgrade seamlessly

**Verification Summary:**
- Start backend and frontend
- Login as admin, navigate to Inventory, click Add Asset
  - Verify Device Type dropdown shows dynamic list: `🖥️ Monitor`, `⌨️ Keyboard`, `🖱️ Mouse`, etc.
  - Select 'Laptop 💻', fill fields, submit
  - Query MongoDB: `db.inventoryitems.findOne({deviceType: 'Laptop'})` has deviceTypeRef field
- Navigate to Users, click Edit on a user
  - Verify Role dropdown shows 6 options: Viewer, User, Technician, Manager, Admin, Super Admin
  - As admin, try to select Super Admin → verify disabled or 403 on submit
- Login as super_admin, edit user, assign Super Admin role → verify success
- Login as technician
  - Verify Workstations and Allocations visible in sidebar
  - Verify Users link NOT visible
- Login as viewer
  - Verify limited read-only UI (if implemented)
  - Try to access /users → verify redirect to /dashboard
- Edit existing asset (created before FEAT-004)
  - Verify dropdown populates, can change device type, save succeeds
  - Verify backward compatibility: assets with only category field still work

---

## Integration Verification (All Features Complete)

After implementing all 4 features, perform full integration test:

1. **Backend Tests:**
   - `cd backend && npm test` → all tests pass

2. **Seed and Start Services:**
   - `cd backend && npm run seed:device-types` (if not already run)
   - `cd backend && npm run dev` (port 5001)
   - `cd frontend && npm run dev` (port 5174)

3. **End-to-End User Flows:**
   - **Admin User:**
     - Login, navigate to Settings
     - Add new device type 'Projector 📽️'
     - Reorder device types via drag-and-drop
     - Navigate to Inventory, Add Asset with new device type
     - Navigate to Users, edit user role to Technician
   - **Super Admin User (create via MongoDB if needed):**
     - Login, navigate to Users
     - Edit a user, assign Super Admin role → success
   - **Technician User:**
     - Login, verify Workstations and Allocations visible
     - Verify Users link NOT visible
   - **Viewer User (create via Users page):**
     - Login, verify limited access
     - Try to access /settings → redirect to /dashboard

4. **MongoDB Verification:**
   - `db.devicetypes.find().count()` → 16 (15 seeded + 1 added)
   - `db.users.distinct('role')` → includes all 6 roles
   - `db.inventoryitems.findOne({deviceTypeRef: {$exists: true}})` → has deviceTypeRef

5. **Browser Console:**
   - No errors during any user interaction
   - Network tab: all API calls return expected status codes (200, 201, 403)

---

## Summary

This plan implements RBAC and Admin Settings in 4 sequential features:
1. **FEAT-001:** Backend foundation (models, middleware, seed)
2. **FEAT-002:** Backend API (settings routes, asset filtering)
3. **FEAT-003:** Frontend Settings page and device type management UI
4. **FEAT-004:** Dynamic dropdowns and role management UI integration

Each feature is independently verifiable and leaves the codebase in a working state. Features must be implemented in order due to dependencies.

**Total estimated files modified/created:** ~20 files
**Build/Test commands:**
- Backend dev: `cd backend && npm run dev`
- Frontend dev: `cd frontend && npm run dev`
- Backend tests: `cd backend && npm test`
- Seed device types: `cd backend && npm run seed:device-types`


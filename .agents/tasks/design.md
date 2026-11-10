# Workstation-Kit Management Technical Design

**Date:** 2025-01-20 | **Version:** 1.0 | **Status:** Ready for Implementation

---

## Overview

Workstation-kit management layer enabling IT to allocate complete employee workstations (desktop, monitor, keyboard, mouse, cables, software) as unified kits. Major assets retain individual IDs/QR codes; low-cost cables tracked by quantity. Master workstation QR provides access to complete inventory and allocation details.

**Technology Stack:** Node.js 18+, Express 4, Mongoose 7, MongoDB, React 19, Vite 6, Tailwind CSS 4, JWT auth, qrcode npm package

**Design Principles:** Workstation is logical container not physical device; components keep individual tracking; replacing component doesn't change workstation ID; historical allocations preserved; licence keys hashed at rest; backend validation enforces business rules.

---

## 1. Data Models

### 1.1 Workstation (`backend/models/Workstation.js`)

```javascript
{
  workstationId: String (unique, uppercase, format: BYL-WS-NNNN),
  name: String (required, max 200),
  description: String (max 1000),
  status: enum ['available', 'allocated', 'maintenance', 'retired', 'incomplete'],
  condition: enum ['excellent', 'good', 'fair', 'poor'],
  primarySystem: ObjectId ref ITSystem,
  location: String (max 200),
  department: String (max 100),
  qrCode: String (path: /uploads/qr-codes/workstation-BYL-WS-NNNN-timestamp.png),
  qrCodeData: String (format: ${SCANNER_URL}?id=BYL-WS-NNNN&type=workstation),
  currentAllocation: ObjectId ref WorkstationAllocation,
  currentAssignee: ObjectId ref User,
  notes: String (max 2000),
  tags: [String],
  createdBy: ObjectId ref User (required),
  lastModifiedBy: ObjectId ref User,
  timestamps: true
}
```

**Indexes:** workstationId, status, currentAssignee, department+status, location, qrCodeData

**Validation:**
- workstationId immutable after creation
- Status transitions: available → allocated, allocated → maintenance/returned
- Cannot delete with active allocation

**Virtual:** componentCount (count of WorkstationComponent refs)

---

### 1.2 WorkstationComponent (`backend/models/WorkstationComponent.js`)

Junction linking workstation to assets (individually tracked) or inventory items (quantity-tracked).

```javascript
{
  workstation: ObjectId ref Workstation (required, indexed),
  componentType: enum ['asset', 'inventory'] (required),
  component: ObjectId (required, refPath componentModel),
  componentModel: enum ['Asset', 'InventoryItem'] (required),
  role: enum ['cpu', 'monitor', 'keyboard', 'mouse', 'ups', 'headset', 'webcam', 
              'cable-power', 'cable-hdmi', 'cable-displayport', 'cable-lan', 
              'adapter', 'other'] (required),
  quantity: Number (min 1, default 1),
  condition: enum ['excellent', 'good', 'fair', 'poor', 'damaged'],
  conditionNotes: String (max 500),
  addedDate: Date (default now),
  addedBy: ObjectId ref User (required),
  removedDate: Date,
  removedBy: ObjectId ref User,
  isActive: Boolean (default true, indexed),
  notes: String (max 1000),
  timestamps: true
}
```

**Indexes:** workstation+isActive, component+componentModel, role, unique partial index on component+componentModel+isActive for asset components

**Business Rules:**
- Asset components: quantity=1, prevents duplicate active assignments
- Inventory components: quantity >= 1, validates available stock
- Soft delete: Set isActive=false, preserve history
- Asset must be status='available' before adding

---

### 1.3 WorkstationAllocation (`backend/models/WorkstationAllocation.js`)

Tracks workstation allocation to employee with acknowledgement, condition tracking, history.

```javascript
{
  allocationId: String (unique, auto-generated: WSALLOC-{12 chars}),
  workstation: ObjectId ref Workstation (required, indexed),
  workstationId: String (cached, required),
  allocatedTo: ObjectId ref User (required, indexed),
  allocatedToName: String (cached),
  allocatedToEmployeeId: String (cached),
  allocationDate: Date (required, default now),
  expectedReturnDate: Date,
  actualReturnDate: Date,
  status: enum ['active', 'returned', 'transferred', 'cancelled'] (required),
  conditionAtIssue: enum ['excellent', 'good', 'fair', 'poor'] (required),
  conditionAtReturn: enum ['excellent', 'good', 'fair', 'poor', 'damaged'],
  componentChecklist: [{
    componentId: ObjectId,
    role: String,
    assetId: String,
    itemCode: String,
    name: String,
    quantity: Number,
    condition: String,
    verified: Boolean
  }],
  isAcknowledged: Boolean (default false),
  acknowledgedAt: Date,
  acknowledgedBy: ObjectId ref User,
  acknowledgementSignature: String (base64),
  handoverNotes: String (max 2000),
  handoverDocumentPath: String,
  returnNotes: String (max 2000),
  returnVerifiedBy: ObjectId ref User,
  missingComponents: [{ role, assetId, itemCode, name, reportedDate }],
  damagedComponents: [{ role, assetId, itemCode, name, damageDescription, reportedDate }],
  transferredFrom: ObjectId ref WorkstationAllocation,
  transferredTo: ObjectId ref WorkstationAllocation,
  transferReason: String (max 500),
  createdBy: ObjectId ref User (required),
  returnedBy: ObjectId ref User,
  notes: String (max 2000),
  timestamps: true
}
```

**Indexes:** workstation+status (unique partial for active), allocatedTo+status, allocationDate, status+expectedReturnDate

**Business Rules:**
- Only one active allocation per workstation
- componentChecklist snapshot captured at allocation time
- Status transitions: active → returned/transferred/cancelled
- actualReturnDate required when status='returned'
- Cannot delete (use status='cancelled')

---

### 1.4 SoftwareLicence (`backend/models/SoftwareLicence.js`)

Tracks software installations and licences with secure key storage.

```javascript
{
  licenceId: String (unique, auto-generated: LIC-{12 chars}),
  product: String (required, max 200),
  edition: String (max 100),
  version: String (max 50),
  licenceType: enum ['device', 'user', 'site', 'subscription', 'perpetual'] (required),
  assignedToType: enum ['workstation', 'asset', 'system', 'user', 'unassigned'],
  assignedTo: ObjectId (refPath assignedToModel),
  assignedToModel: enum ['Workstation', 'Asset', 'ITSystem', 'User'],
  installationStatus: enum ['not-installed', 'installed', 'pending', 'deactivated'],
  installedDate: Date,
  installedBy: ObjectId ref User,
  licenceKeyHash: String (bcrypt hash, select: false),
  licenceKeyHint: String (last 4 chars, max 10),
  purchaseDate: Date,
  expiryDate: Date,
  renewalDate: Date,
  isActive: Boolean (default true),
  vendor: String (max 200),
  purchaseOrderNumber: String (max 100),
  invoiceNumber: String (max 100),
  cost: Number (min 0),
  notes: String (max 2000),
  tags: [String],
  createdBy: ObjectId ref User (required),
  lastModifiedBy: ObjectId ref User,
  timestamps: true
}
```

**Indexes:** licenceId, product, assignedTo+assignedToModel, licenceType+isActive, expiryDate

**Security:**
- licenceKeyHash uses bcrypt cost 12, never stored plaintext
- licenceKeyHash excluded from queries (select: false)
- Admin-only reveal endpoint requires password re-authentication
- Never return hash in API responses, QR, exports, logs
- licenceKeyHint for identification only

**Methods:**
- `setLicenceKey(plainKey)`: Hashes key, sets hint
- `verifyLicenceKey(plainKey)`: Compares against hash

---

### 1.5 AssetTransactionHistory (`backend/models/AssetTransactionHistory.js`)

Append-only audit log for all lifecycle events.

```javascript
{
  entityType: enum ['workstation', 'asset', 'system', 'component', 'allocation'] (required, indexed),
  entityId: String (required, indexed),
  entityRef: ObjectId (required, refPath entityModel),
  entityModel: enum ['Workstation', 'Asset', 'ITSystem', 'WorkstationComponent', 'WorkstationAllocation'] (required),
  action: enum ['created', 'allocated', 'returned', 'transferred', 'repaired', 'replaced', 
                'retired', 'condition-changed', 'component-added', 'component-removed', 
                'component-replaced', 'quantity-adjusted', 'status-changed', 
                'software-installed', 'software-removed'] (required, indexed),
  actor: ObjectId ref User (required, indexed),
  actorName: String (cached),
  previousValue: Mixed,
  newValue: Mixed,
  reason: String (max 500),
  notes: String (max 2000),
  relatedWorkstation: ObjectId ref Workstation (indexed),
  relatedAllocation: ObjectId ref WorkstationAllocation (indexed),
  relatedUser: ObjectId ref User (indexed),
  timestamp: Date (required, default now, indexed),
  ipAddress: String,
  userAgent: String
}
```

**Indexes:** entityRef+timestamp, entityType+entityId+timestamp, relatedWorkstation+timestamp, relatedAllocation+timestamp, actor+timestamp, action+timestamp

**Business Rules:**
- Append-only: Never update or delete
- Created automatically by backend services
- previousValue/newValue store JSON snapshots

---

## 2. Backend Routes

### 2.1 Workstations (`backend/routes/workstations.js`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/workstations` | auth | List workstations (pagination, search, filter) |
| GET | `/api/workstations/qr-sheet` | auth, adminOrManager | Generate printable QR sheet |
| GET | `/api/workstations/:id` | auth | Get workstation details with components |
| POST | `/api/workstations` | auth, adminOrManager | Create workstation |
| PUT | `/api/workstations/:id` | auth, adminOrManager | Update workstation |
| DELETE | `/api/workstations/:id` | auth, adminOnly | Delete workstation |
| POST | `/api/workstations/:id/components` | auth, adminOrManager | Add component |
| PUT | `/api/workstations/:id/components/:cId` | auth, adminOrManager | Update component |
| DELETE | `/api/workstations/:id/components/:cId` | auth, adminOrManager | Remove component |
| POST | `/api/workstations/:id/generate-qr` | auth, adminOrManager | Generate/regenerate QR |
| GET | `/api/workstations/:id/history` | auth, isStaff | Get transaction history |

**POST /api/workstations Logic:**
1. Validate request body
2. Generate workstationId via workstationIdService
3. Create Workstation
4. Generate QR via qrCodeService
5. Create AssetTransactionHistory (action='created')
6. Return workstation with QR path

**POST /api/workstations/:id/components Logic:**
1. Validate component exists
2. If asset: Check status='available', not already assigned
3. If inventory: Check availableQuantity >= requested
4. Start Mongoose session
5. Create WorkstationComponent
6. Update Asset status='assigned' OR decrement InventoryItem quantity
7. Create AssetTransactionHistory
8. Commit transaction

**DELETE /api/workstations/:id/components/:cId Logic:**
1. Find component, verify ownership
2. Set isActive=false, removedDate, removedBy
3. Start session
4. If asset: Update status='available'
5. If inventory: Increment quantity
6. Create AssetTransactionHistory
7. Commit transaction

---

### 2.2 Workstation Allocations (`backend/routes/workstationAllocations.js`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/workstation-allocations` | auth | List allocations |
| GET | `/api/workstation-allocations/:id` | auth | Get allocation details |
| POST | `/api/workstation-allocations` | auth, adminOrManager | Allocate workstation |
| PUT | `/api/workstation-allocations/:id` | auth, adminOrManager | Update allocation |
| POST | `/api/workstation-allocations/:id/acknowledge` | auth | Employee acknowledges |
| POST | `/api/workstation-allocations/:id/return` | auth, adminOrManager | Return workstation |
| POST | `/api/workstation-allocations/:id/transfer` | auth, adminOrManager | Transfer to another employee |
| GET | `/api/workstation-allocations/export` | auth, adminOrManager | Export to Excel |

**POST /api/workstation-allocations Logic (Atomic Transaction):**
1. Validate workstation exists, status='available'
2. Validate user exists
3. Start Mongoose session
4. Fetch active WorkstationComponents
5. Build componentChecklist snapshot
6. Create WorkstationAllocation with checklist
7. Update Workstation: status='allocated', currentAllocation, currentAssignee
8. Update all component Assets: status='assigned', assignedTo, assignedDate
9. Create AssetTransactionHistory records for workstation and each component
10. Commit transaction
11. Send email notification
12. Return allocation

**POST /api/workstation-allocations/:id/return Logic:**
1. Validate allocation active
2. Validate returnData (condition, notes, missing/damaged components)
3. Start session
4. Update allocation: status='returned', actualReturnDate, conditionAtReturn, returnVerifiedBy, missingComponents, damagedComponents
5. Update Workstation: status='available', currentAllocation=null, currentAssignee=null
6. Update component Assets: status='available' (or 'maintenance' if damaged)
7. Increment InventoryItem quantities
8. Create AssetTransactionHistory records
9. Commit transaction

**POST /api/workstation-allocations/:id/transfer Logic:**
1. Validate allocation active, newAssignee exists
2. Start session
3. Update old allocation: status='transferred', actualReturnDate
4. Create new WorkstationAllocation: allocatedTo=newAssignee, transferredFrom
5. Update old allocation.transferredTo
6. Update Workstation.currentAllocation, currentAssignee
7. Create AssetTransactionHistory records
8. Commit transaction

---

### 2.3 Software Licences (`backend/routes/softwareLicences.js`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/software-licences` | auth, isStaff | List licences |
| GET | `/api/software-licences/workstation/:wId` | auth | Get licences for workstation |
| GET | `/api/software-licences/:id` | auth, isStaff | Get licence details |
| POST | `/api/software-licences` | auth, adminOrManager | Create licence |
| PUT | `/api/software-licences/:id` | auth, adminOrManager | Update licence |
| POST | `/api/software-licences/:id/assign` | auth, adminOrManager | Assign to workstation/asset/user |
| POST | `/api/software-licences/:id/unassign` | auth, adminOrManager | Unassign |
| POST | `/api/software-licences/:id/install` | auth, adminOrManager | Mark installed |
| POST | `/api/software-licences/:id/deactivate` | auth, adminOrManager | Deactivate |
| POST | `/api/software-licences/:id/reveal-key` | auth, adminOnly | Reveal key (requires password) |
| DELETE | `/api/software-licences/:id` | auth, adminOnly | Delete |

**POST /api/software-licences Logic:**
1. Validate product, licenceType, optional licenceKey
2. Create SoftwareLicence
3. If key provided: Call licence.setLicenceKey(plainKey) (hashes and sets hint)
4. Save
5. Create AssetTransactionHistory
6. Return licence (exclude hash)

**POST /api/software-licences/:id/reveal-key Logic:**
1. Verify user is admin
2. Verify user password in request body
3. Fetch licence with licenceKeyHash (.select('+licenceKeyHash'))
4. Return masked key (never log full key)
5. Create AssetTransactionHistory (action='software-installed', notes='Key revealed')

---

### 2.4 Scanner Extension (`backend/routes/scanner.js`)

Add route:

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/scanner/workstations/:workstationId` | optionalAuth | Get workstation for scanner |

**Logic:**
1. Find Workstation by workstationId
2. Populate currentAssignee, WorkstationComponents (active), currentAllocation, SoftwareLicences (exclude hash)
3. Fetch recent AssetTransactionHistory (last 10)
4. Format response with assignee, components, software, allocation, history
5. Return scanner-formatted JSON

**Extend `backend/services/scannerPayloadService.js`:**
- Add `findWorkstation(query)` method
- Add `getWorkstationById(workstationId)` method
- Extend `resolve(query)` to handle type=workstation

---

### 2.5 Reports (`backend/routes/reports.js`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/reports/allocation-sheet` | auth, adminOrManager | Generate existing report format |

**Logic:**
1. Fetch WorkstationAllocations with populated workstation, components, assignee
2. For each allocation:
   - Extract employee: referenceCode, name, department
   - Find components by role (monitor, keyboard, mouse, cpu)
   - Extract brand, serialNumber, specifications
3. Build rows with existing columns:
   - Employee Code, Employee Name, Role
   - Monitor make, Monitor Serial No
   - Keyboard make, KB Serial No
   - Mouse make, Mouse Serial No
   - CPU Box, CPU Serial No
   - Processor, GPU, RAM, HDD
4. If includeWorkstationDetails=true: Add Workstation ID, Allocation ID, date, status, accessories/software summaries
5. Export as xlsx/csv
6. Return file download

---

## 3. Backend Services

### 3.1 Workstation ID Service (`backend/services/workstationIdService.js`)

```javascript
class WorkstationIdService {
  async generateWorkstationId() {
    const counterId = 'byl-ws';
    const counter = await SystemCounter.findByIdAndUpdate(
      counterId,
      { $inc: { sequence: 1 } },
      { new: true, upsert: true }
    );
    return `BYL-WS-${String(counter.sequence).padStart(4, '0')}`;
  }
  
  validateWorkstationId(id) {
    return /^BYL-WS-\d{4}$/.test(id);
  }
}
```

---

### 3.2 Transaction History Service (`backend/services/transactionHistoryService.js`)

```javascript
class TransactionHistoryService {
  async recordWorkstationCreated(workstation, actor) {
    return AssetTransactionHistory.create({
      entityType: 'workstation',
      entityId: workstation.workstationId,
      entityRef: workstation._id,
      entityModel: 'Workstation',
      action: 'created',
      actor: actor._id,
      actorName: actor.name,
      timestamp: new Date(),
    });
  }
  
  async recordWorkstationAllocated(workstation, allocation, actor) { /* ... */ }
  async recordComponentAdded(workstation, component, actor) { /* ... */ }
  async recordComponentRemoved(workstation, component, actor) { /* ... */ }
  // ... additional methods
}
```

Controllers call these methods after successful operations.

---

### 3.3 Workstation Sync Service (`backend/services/workstationSyncService.js`)

```javascript
class WorkstationSyncService {
  async syncWorkstationStatus(workstationId) { /* ... */ }
  async syncComponentStatuses(workstationId, allocationStatus) { /* ... */ }
  async validateComponentAvailability(workstationId) { /* ... */ }
}
```

---

### 3.4 QR Service Extension (`backend/services/qrCodeService.js`)

Add method:

```javascript
async generateWorkstationQRCode(workstation) {
  const qrData = `${this.baseURL}?id=${workstation.workstationId}&type=workstation`;
  const filename = `workstation-${workstation.workstationId}-${Date.now()}.png`;
  const filepath = path.join(this.qrCodesDir, filename);
  await this.ensureQRDirectory();
  await QRCode.toFile(filepath, qrData, { /* options */ });
  return {
    qrCode: `/uploads/qr-codes/${filename}`,
    qrCodeData: qrData,
  };
}
```

---

## 4. Frontend Implementation

### 4.1 API Services (`frontend/src/services/api.js`)

Add modules:

```javascript
export const workstationsAPI = {
  getAll: (params) => api.get('/workstations', { params }),
  getById: (id) => api.get(`/workstations/${id}`),
  create: (data) => api.post('/workstations', data),
  update: (id, data) => api.put(`/workstations/${id}`, data),
  delete: (id) => api.delete(`/workstations/${id}`),
  addComponent: (id, data) => api.post(`/workstations/${id}/components`, data),
  removeComponent: (id, cId) => api.delete(`/workstations/${id}/components/${cId}`),
  generateQR: (id) => api.post(`/workstations/${id}/generate-qr`),
  getHistory: (id) => api.get(`/workstations/${id}/history`),
  getQRSheet: () => api.get('/workstations/qr-sheet'),
};

export const workstationAllocationsAPI = {
  getAll: (params) => api.get('/workstation-allocations', { params }),
  getById: (id) => api.get(`/workstation-allocations/${id}`),
  create: (data) => api.post('/workstation-allocations', data),
  acknowledge: (id, data) => api.post(`/workstation-allocations/${id}/acknowledge`, data),
  return: (id, data) => api.post(`/workstation-allocations/${id}/return`, data),
  transfer: (id, data) => api.post(`/workstation-allocations/${id}/transfer`, data),
};

export const softwareLicencesAPI = {
  getAll: (params) => api.get('/software-licences', { params }),
  getByWorkstation: (wId) => api.get(`/software-licences/workstation/${wId}`),
  create: (data) => api.post('/software-licences', data),
  assign: (id, data) => api.post(`/software-licences/${id}/assign`, data),
  revealKey: (id, password) => api.post(`/software-licences/${id}/reveal-key`, { password }),
};
```

---

### 4.2 Pages

**4.2.1 WorkstationsPage (`frontend/src/pages/WorkstationsPage.jsx`)**

Structure: Follow SystemsPage.jsx pattern

Features:
- Card grid of workstations (ID, name, status badge, assignee, component count)
- Search by ID/name/assignee/location
- Filter by status (available, allocated, maintenance, retired)
- Sort by ID, name, status, allocationDate
- Bulk actions: QR sheet, export
- Create modal, view details (navigate to WorkstationDetailsPage)
- Download individual QR

Components: PageLayout, Card, Badge, Input, Select, SortControls, IntelligentBulkPanel, Modal

---

**4.2.2 WorkstationDetailsPage (`frontend/src/pages/WorkstationDetailsPage.jsx`)**

Sections:
1. **Overview:** ID (large), name, status, condition, location, assignee, master QR, actions (Edit, Allocate, Generate QR)
2. **Hardware:** Table (role, assetId, name, brand, model, serial, condition, actions: Remove)
3. **Accessories:** Table (role, itemCode, name, quantity, condition, actions: Edit qty, Remove)
4. **Software:** Table (product, edition, version, type, status, key hint, expiry, actions: Unassign)
5. **Allocation History:** Table (allocationId, employee, dates, status, condition, expandable for checklist/notes)
6. **Transaction History:** Timeline (timestamp, action, actor, notes)

Modals:
- Add Component (search assets, select role, verify availability)
- Add Accessory (search inventory, select role, enter quantity)
- Add Software (search licences or create new)
- Allocate Workstation (select employee, date, checklist)
- Return Workstation (condition, notes, mark missing/damaged)
- Transfer Workstation (select new employee, reason)

---

**4.2.3 WorkstationAllocationsPage (`frontend/src/pages/WorkstationAllocationsPage.jsx`)**

Features:
- Card list of allocations (allocationId, workstationId, employee, date, status badge)
- Search by ID/workstation/employee
- Filter by status (active, returned, transferred)
- Sort by date, workstation, employee
- Actions: View details, Acknowledge, Return, Transfer, Export checklist
- Staff see all; users see own

---

**4.2.4 SoftwareLicencesPage (`frontend/src/pages/SoftwareLicencesPage.jsx`)**

Features:
- Table (product, edition, type, assignment, status, expiry, actions)
- Search by product
- Filter by type/assignment/status
- Actions: View, Edit, Assign, Unassign, Install, Reveal Key (admin), Delete
- Create button (admin/manager)

---

### 4.3 Routing (`frontend/src/App.jsx`)

Add routes:

```javascript
<Route path="/workstations" element={<WorkstationsPage />} />
<Route path="/workstations/:id" element={<WorkstationDetailsPage />} />
<Route path="/workstation-allocations" element={<WorkstationAllocationsPage />} />
<Route
  path="/software-licences"
  element={
    <PrivateRoute requireStaff>
      <SoftwareLicencesPage />
    </PrivateRoute>
  }
/>
```

Update sidebar (Layout.jsx):
- Add menu item: Workstations (icon: Monitor)
- Add menu item: Workstation Allocations (icon: GitBranch)
- Add menu item: Software Licences (icon: Key, staff-only)

---

### 4.4 Components

**WorkstationCard (`frontend/src/components/workstations/WorkstationCard.jsx`)**
- Props: workstation, onView, onEdit, onDownloadQR
- UI: Card with ID, status badge, name, location, assignee, buttons

**ComponentList (`frontend/src/components/workstations/ComponentList.jsx`)**
- Props: components, onEdit, onRemove, readOnly
- UI: Table with role icons, asset details, actions

**AllocationTimeline (`frontend/src/components/workstations/AllocationTimeline.jsx`)**
- Props: allocations, workstationId
- UI: Vertical timeline with dates, employees, status, expandable details

---

## 5. Migration Plan

### Script 1: Create Collections (`backend/scripts/migrations/001_create_workstation_collections.js`)

```javascript
// Connect to MongoDB
// Create collections: workstations, workstationcomponents, workstationallocations, softwarelicences, assettransactionhistories
// Call Model.createIndexes() for each
// Seed SystemCounter: { _id: 'byl-ws', sequence: 0 }
// Close connection
```

---

### Script 2: Add Refs to Existing Models (`backend/scripts/migrations/002_add_workstation_refs.js`)

Add optional workstation field to Asset and ITSystem schemas:

```javascript
// Asset.js and ITSystem.js: Add workstation: ObjectId ref Workstation
// Run Asset.createIndexes(), ITSystem.createIndexes()
```

---

### Script 3: Backfill Transaction History (`backend/scripts/migrations/003_backfill_transaction_history.js`)

```javascript
// Find all Assets with assignedTo
// For each: Create AssetTransactionHistory (action='allocated', timestamp=assignedDate)
// Find all ITSystems with assignedTo
// For each: Create AssetTransactionHistory (action='allocated', timestamp=assignedDate)
// Log count
```

---

### Script 4 (Optional): Migrate ITSystems to Workstations (`backend/scripts/migrations/004_migrate_systems_to_workstations.js`)

```javascript
// Find ITSystems with type='desktop' or type='workstation'
// For each:
//   - Generate workstationId
//   - Create Workstation
//   - Create WorkstationComponent linking system
//   - If system.assignedTo: Create WorkstationAllocation
//   - Update ITSystem.workstation ref
// Log summary
```

---

**Execution Order:**
1. Run 001
2. Run 002
3. Run 003
4. (Optional) Run 004
5. Deploy backend
6. Deploy frontend

**Rollback:** Migrations 1-3 safe (new collections, no data loss). Migration 4 complex (backup recommended).

---

## 6. Security

### 6.1 Licence Key Protection

- Storage: bcrypt hash (cost 12) in licenceKeyHash, last 4 chars in licenceKeyHint
- API: Exclude hash from responses (select: false), never include in QR/exports/logs
- Reveal: Admin-only endpoint, requires password re-authentication, rate-limited (5/hour)
- Create AssetTransactionHistory on reveal

---

### 6.2 Backend Validation

- Workstation allocation: Validate status='available', no active allocation, components available
- Component assignment: Validate asset not assigned, status='available', inventory stock sufficient
- Status transitions: Enforce allowed transitions (available→allocated, allocated→returned)
- Authorization: Staff see all, users see own

---

### 6.3 Transaction Safety

Use Mongoose sessions for multi-record operations:

```javascript
const session = await mongoose.startSession();
session.startTransaction();
try {
  // 1. Create allocation
  // 2. Update workstation
  // 3. Update assets
  // 4. Update inventory
  // 5. Create history
  await session.commitTransaction();
} catch (error) {
  await session.abortTransaction();
  throw error;
} finally {
  session.endSession();
}
```

Operations requiring transactions: Allocate, Return, Transfer, Remove component

---

### 6.4 Authorization Matrix

| Operation | User | Technician | Manager | Admin |
|-----------|------|------------|---------|-------|
| View own workstation | ✓ | ✓ | ✓ | ✓ |
| View all workstations | ✗ | ✓ | ✓ | ✓ |
| Create/edit workstation | ✗ | ✗ | ✓ | ✓ |
| Delete workstation | ✗ | ✗ | ✗ | ✓ |
| Add/remove component | ✗ | ✗ | ✓ | ✓ |
| Allocate/return | ✗ | ✗ | ✓ | ✓ |
| Acknowledge allocation | ✓ (own) | ✓ | ✓ | ✓ |
| Manage software licences | ✗ | ✓ | ✓ | ✓ |
| Reveal licence key | ✗ | ✗ | ✗ | ✓ |

---

## 7. Error Handling

**Validation Errors (400):** Invalid format, missing fields, invalid status transition, quantity exceeds stock

**Not Found (404):** Workstation/component/allocation not found

**Conflict (409):** Duplicate active allocation, asset already assigned

**Authorization (403):** User not authorized

**Business Logic (422):** Cannot allocate unavailable workstation, cannot return non-active allocation

**Format:**
```json
{
  "success": false,
  "error": "Validation error",
  "msg": "Workstation already allocated",
  "details": { "workstationId": "BYL-WS-0001", "currentAssignee": "John Doe" }
}
```

---

## 8. Performance

### Indexes (Critical)

- Workstation: workstationId (unique), status, currentAssignee, department+status
- WorkstationComponent: workstation+isActive, component+componentModel
- WorkstationAllocation: workstation+status (unique partial), allocatedTo+status, allocationDate
- AssetTransactionHistory: entityRef+timestamp, relatedWorkstation+timestamp

### Query Optimization

- Pagination: 20 per page default
- Lean queries for lists
- Populate only required fields (name, email)
- Fetch active components only (isActive=true)
- Limit transaction history (last 50, cursor-based pagination)

### Caching

- Cache currentAssignee, currentAllocation in Workstation (denormalized)
- Store componentChecklist snapshot in WorkstationAllocation (avoid joins for historical data)
- Update cache on allocation/return

---

## 9. Implementation Sequence

**Phase 1 (Week 1): Backend Foundation**
1. Create 5 models
2. Create services (workstationIdService, transactionHistoryService)
3. Run migrations 001, 002

**Phase 2 (Week 1-2): Workstation CRUD**
4. Implement workstations routes
5. Implement component routes
6. Extend scannerPayloadService, qrCodeService
7. Test workstation creation, QR, component management

**Phase 3 (Week 2-3): Allocation Workflow**
8. Implement workstationAllocations routes
9. Implement workstationSyncService
10. Run migration 003
11. Test allocation with transactions

**Phase 4 (Week 3): Software Licences**
12. Implement softwareLicences routes
13. Test key hashing, reveal endpoint

**Phase 5 (Week 4-5): Frontend**
14. Create pages (Workstations, Details, Allocations, Licences)
15. Update App.jsx routes, Layout sidebar
16. Create components (Card, ComponentList, Timeline, Modals)

**Phase 6 (Week 5-6): Integration**
17. E2E testing (create→allocate→scan→return)
18. Test existing allocation report
19. QR sheet export
20. Bug fixes, optimization

**Phase 7 (Week 6): Deployment**
21. Backup production database
22. Run migrations
23. Deploy backend, frontend
24. Monitor

---

## 10. Deliverables Summary

**Backend Files (New):**
- Models: Workstation.js, WorkstationComponent.js, WorkstationAllocation.js, SoftwareLicence.js, AssetTransactionHistory.js
- Routes: workstations.js, workstationAllocations.js, softwareLicences.js, reports.js
- Services: workstationIdService.js, workstationSyncService.js, transactionHistoryService.js
- Migrations: 001_create_workstation_collections.js, 002_add_workstation_refs.js, 003_backfill_transaction_history.js, 004_migrate_systems_to_workstations.js

**Backend Files (Update):**
- models/Asset.js, models/ITSystem.js (add workstation field)
- routes/scanner.js (add workstation endpoint)
- services/scannerPayloadService.js (add workstation methods)
- services/qrCodeService.js (add generateWorkstationQRCode)
- server.js (register routes)

**Frontend Files (New):**
- Pages: WorkstationsPage.jsx, WorkstationDetailsPage.jsx, WorkstationAllocationsPage.jsx, SoftwareLicencesPage.jsx
- Components: WorkstationCard.jsx, ComponentList.jsx, AccessoryList.jsx, SoftwareList.jsx, AllocationTimeline.jsx, AddComponentModal.jsx, AllocateWorkstationModal.jsx, ReturnWorkstationModal.jsx, TransferWorkstationModal.jsx
- Bulk: workstationsBulkConfig.js

**Frontend Files (Update):**
- services/api.js (add workstationsAPI, workstationAllocationsAPI, softwareLicencesAPI)
- App.jsx (add routes)
- components/ui/Layout.jsx (add sidebar items)

---

## Design Complete

This technical design provides concrete, implementable specifications for the workstation-kit management layer. All schemas, routes, services, components defined with file paths, method signatures, business logic. Integrates with existing Byline IT patterns, preserves backward compatibility.

**Ready for implementation following phased sequence.**

# Byline IT Management System - Workstation Kit Feature Audit

**Date:** 2025-01-20  
**Project:** Byline IT Management System  
**Location:** `d:\Zip 4\IT`  
**Objective:** Audit existing architecture, models, patterns, and infrastructure to support workstation-kit management layer

---

## 1. Technology Stack

### Backend
- **Runtime:** Node.js 18+
- **Framework:** Express 4.18.2
- **Database:** MongoDB with Mongoose 7.6.3
- **Authentication:** JWT (jsonwebtoken 9.0.2), bcryptjs 2.4.3
- **File Upload:** Multer 1.4.5-lts.1
- **QR Generation:** qrcode 1.5.3
- **Real-time:** Socket.io 4.7.2
- **Data Export:** xlsx 0.18.5, json2csv 6.0.0-alpha.2, csv-stringify 6.4.4
- **Security:** helmet 7.0.0, express-mongo-sanitize 2.2.0, hpp 0.2.3, express-rate-limit 7.0.1
- **Utilities:** lodash 4.17.21, date-fns 2.30.0, slugify 1.6.6

### Frontend
- **Framework:** React 19.0.0
- **Routing:** react-router-dom 7.1.0
- **Build Tool:** Vite 6.0.0 (dev server on port 5174, proxies `/api` to `http://localhost:5001`)
- **Styling:** Tailwind CSS 4.0.0 with @tailwindcss/vite 4.0.0
- **Component Library:** Custom UI components in `frontend/src/components/ui/`
- **Icons:** lucide-react 0.309.0
- **HTTP Client:** axios 1.6.2
- **Real-time:** socket.io-client 4.7.2
- **Charts:** recharts 2.10.3, react-countup 6.5.0
- **Drag & Drop:** @hello-pangea/dnd 17.0.0
- **QR Scanning:** html5-qrcode 2.3.8 (used in scanner PWA)
- **Utilities:** date-fns 2.30.0

### Scanner PWA (Separate App)
- **Location:** `d:\Zip 4\IT\scanner`
- **Framework:** React 19.0.0 with Vite 6.0.0
- **QR Scanning:** html5-qrcode 2.3.8
- **PWA Support:** vite-plugin-pwa 0.17.4, workbox-window 7.0.0

### Component Library (Frontend)
**UI Components** (`frontend/src/components/ui/`):
- Badge.jsx, Button.jsx, Card.jsx, EmptyState.jsx, Input.jsx, Modal.jsx, Pagination.jsx, Select.jsx, Spinner.jsx, Textarea.jsx, Toast.jsx, Layout.jsx
- BulkActionBar.jsx, IntelligentBulkPanel.jsx, SortControls.jsx
- GroupedInventoryList.jsx

**Specialized Components:**
- `frontend/src/components/systems/` (empty - no existing system-specific components)
- `frontend/src/components/unified-modal/` (modal system)
- `frontend/src/components/lazy/` (lazy-loaded components)

### Test Setup
- **Status:** No test framework detected in backend or frontend package.json
- **Recommendation:** Add Jest + Supertest (backend) and Vitest + React Testing Library (frontend) if testing is required

---

## 2. Existing Data Models

### User Model (`backend/models/User.js`)
- **Fields:** name, email, password (bcrypt hashed), role (user/admin/manager/technician), department, phone, employeeId, referenceCode (unique employee code), ssoId, ssoProvider, isActive, isVerified, avatar, bio, shift
- **Indexes:** email, ssoId, employeeId, referenceCode, isActive+role
- **Virtuals:** assignedAssets, assignedSystems
- **Methods:** comparePassword, changedPasswordAfter
- **Reuse for Workstation:** User.referenceCode is the employee code; User._id is the allocation target

### Asset Model (`backend/models/Asset.js`)
- **Fields:** assetId (unique, uppercase), name, category (enum: computer/laptop/monitor/printer/network/mobile/peripheral/other), type, brand, model, serialNumber, specifications (Map), status (available/assigned/maintenance/retired/lost), condition (excellent/good/fair/poor), assignedTo (User ref), assignedDate, location, system (ITSystem ref), purchaseDate, purchasePrice, vendor, warrantyExpiry, qrCode (file path), qrCodeData (encoded string), notes, tags, createdBy, lastMaintenanceDate, nextMaintenanceDate
- **Indexes:** assetId, status+category, assignedTo, system, qrCodeData, serialNumber
- **Reuse for Workstation:** Assets can be linked as workstation components (monitor, keyboard, mouse, etc.)

### ITSystem Model (`backend/models/ITSystem.js`)
- **Fields:** systemId (unique, uppercase, format SYS-YYYYMMDD-NNNN), name, externalDeviceId, serialNumber, manufacturer, model, description, type (enum: desktop/laptop/server/workstation/mobile/tablet/other), assignedTo (User ref), assignedDate, department, location, status (active/inactive/maintenance/retired/pending), condition (excellent/good/fair/poor), components (array of { asset: Asset ref, componentType: String, addedDate }), specifications (processor, ram, storage, gpu, os, networkInterface), qrCode, qrCodeData, purchaseDate, purchasePrice, vendor, invoiceNumber, invoiceDate, warrantyYears, warrantyExpiry, lastMaintenanceDate, nextMaintenanceDate, maintenanceNotes, ipAddress, macAddress, hostname, notes, tags, sourceDetails (Map), importKey, importSource, sourceRow, createdBy
- **Indexes:** systemId, status+type, assignedTo, qrCodeData, externalDeviceId, importSource+sourceRow
- **Reuse for Workstation:** ITSystem represents desktop/laptop and already supports components. Could optionally link a Workstation to an ITSystem (CPU box) or treat Workstation as a higher-level aggregation

### Allocation Model (`backend/models/Allocation.js`)
- **Fields:** allocationId (auto-generated ALLOC-<12 chars>), itemType (enum: asset/system/inventory/hr-inventory), item (polymorphic ref via itemModel), itemModel (enum: Asset/ITSystem/InventoryItem/HRInventoryItem), itemName (cached), itemCode (cached), allocatedTo (User ref), allocatedToName (cached), allocationDate, expectedReturnDate, actualReturnDate, status (active/returned/overdue/cancelled), quantity, purpose, notes, returnNotes, condition (atAllocation, atReturn), requiresApproval, approvalStatus, approvedBy, approvalDate, createdBy, returnedBy, importKey, importSource, sourceRow
- **Indexes:** allocatedTo+status, item+itemModel, status+allocationDate, expectedReturnDate+status, importSource+sourceRow
- **Reuse for Workstation:** Existing Allocation could be extended to support itemType='workstation' or we create a separate WorkstationAllocation model for richer workstation-specific logic

### InventoryItem Model (`backend/models/InventoryItem.js`)
- **Fields:** itemCode (unique, uppercase), name, category, subcategory, componentType (ComponentType ref), description, quantity, minStockLevel, maxStockLevel, unit (piece/box/kg/meter/liter/set/pack), unitPrice, totalValue, warehouse, shelf, bin, supplier, supplierContact, status (in-stock/low-stock/out-of-stock/discontinued), brand, model, deviceId, serialNumber, invoiceNumber, invoiceDate, warrantyYears, warrantyExpiry, warrantyRegistered, specifications (Map), lastRestockDate, lastRestockQuantity, lastOrderDate, notes, tags, importSource, sourceRow, isActive, createdBy
- **Indexes:** itemCode, category+subcategory, status, componentType, importSource+sourceRow
- **Reuse for Workstation:** Non-serialized accessories (cables, adapters) can be tracked as InventoryItem with quantity-based allocation

### HRInventoryItem Model (`backend/models/HRInventoryItem.js`)
- **Fields:** Similar to InventoryItem but category enum (furniture/office-supplies/safety-equipment/uniforms/badges/documents/other), assignedQuantity, availableQuantity, condition (new/good/fair/needs-replacement), requiresApproval
- **Reuse for Workstation:** Not directly relevant to IT workstation kits

### ComponentType Model (`backend/models/ComponentType.js`)
- **Fields:** name (unique), category, description, icon, isActive, sortOrder, createdBy
- **Indexes:** category+sortOrder, isActive
- **Reuse for Workstation:** Can be used to classify non-serialized accessory types (e.g., "HDMI Cable", "LAN Cable")

### SystemAllocationHistory Model (`backend/models/SystemAllocationHistory.js`)
- **Fields:** system (ITSystem ref), systemId, action (assigned/unassigned/transferred/status-changed/component-added/component-removed), fromUser, toUser, fromStatus, toStatus, component (Asset ref), componentType, reason, notes, performedBy
- **Indexes:** system+createdAt, systemId, toUser+createdAt, fromUser+createdAt
- **Reuse for Workstation:** Demonstrates append-only audit pattern; similar AssetTransactionHistory needed for workstation events

### SystemCounter Model (referenced in systemIdService.js)
- **Purpose:** Auto-increment counter for generating sequential IDs (e.g., SYS-20260915-0001)
- **Fields:** _id (counter key), sequence (Number)
- **Reuse for Workstation:** Use systemIdService.generateCustomId('WS', true) to generate BYL-WS-NNNN format IDs

---

## 3. Existing Services

### qrCodeService (`backend/services/qrCodeService.js`)
- **Methods:**
  - `generateAssetQRCode(asset)` → returns { qrCode: '/uploads/qr-codes/asset-<ID>-<timestamp>.png', qrCodeData: '<SCANNER_URL>?id=<assetId>&type=asset' }
  - `generateSystemQRCode(system)` → returns { qrCode: '/uploads/qr-codes/system-<ID>-<timestamp>.png', qrCodeData: '<SCANNER_URL>?id=<systemId>&type=system' }
  - `generateCustomQRCode(data, prefix)` → custom QR generation
  - `generateQRCodeDataURL(data)` → base64 data URL
  - `deleteQRCode(qrCodePath)`, `qrCodeExists(qrCodePath)`
  - `parseQRData(qrData)` → extracts { id, type } from URL
- **QR Format:** `${process.env.SCANNER_URL}?id=<ID>&type=<type>` (e.g., `https://itmanagement.bylinelms.com/scanner?id=BYL-WS-001&type=workstation`)
- **Storage:** `backend/uploads/qr-codes/`
- **Reuse for Workstation:** Call `generateCustomQRCode()` with workstation URL or extend with `generateWorkstationQRCode(workstation)` method

### systemIdService (`backend/services/systemIdService.js`)
- **Methods:**
  - `generateSystemId()` → SYS-YYYYMMDD-NNNN format
  - `generateCustomId(prefix, includeDate)` → custom prefix, date-based or simple counter
  - `validateSystemId(systemId)`, `parseSystemId(systemId)`
  - `getCurrentCounter()`, `resetCounter(counterId)`
- **Counter Model:** Uses SystemCounter with `findByIdAndUpdate` and `$inc` for atomicity
- **Reuse for Workstation:** Use `generateCustomId('BYL-WS', false)` to generate BYL-WS-0001, BYL-WS-0002, etc., or implement `generateWorkstationId()` wrapper

### scannerPayloadService (`backend/services/scannerPayloadService.js`)
- **Methods:**
  - `resolve(query)` → resolves QR URL, asset ID, system ID, serial number to entity
  - `extractIdFromQRUrl(query)` → parses `?id=<ID>&type=<type>`
  - `findAsset(query)`, `findSystem(query)` → lookup by ID, serial, hostname, IP, QR data
  - `getSystemById(systemId)` → full system details with components and assignment
  - `formatForScanner(result)` → formats response for scanner PWA (includes user, system, components, asset)
- **Reuse for Workstation:** Extend `resolve()` to handle `type=workstation`, add `findWorkstation(query)` and `getWorkstationById(workstationId)` methods

### allocationSystemSync (referenced in routes)
- **Purpose:** Synchronizes Allocation records with ITSystem assignment fields
- **Reuse for Workstation:** Similar sync service may be needed to keep WorkstationAllocation and Workstation.status in sync

### inventoryAllocationSync (referenced in routes)
- **Purpose:** Synchronizes Allocation records with InventoryItem quantities
- **Reuse for Workstation:** Sync service to update InventoryItem.quantity when non-serialized accessories are added/removed from workstation kits

---

## 4. Authentication & Authorization

### Middleware (`backend/middleware/auth.js`)
- **auth:** Verifies JWT token, attaches `req.user`, checks isActive, handles password-changed-after-token
- **optionalAuth:** Attaches user if token valid, doesn't fail if no token
- **generateToken(userId):** Returns JWT with 7-day expiry
- **setAuthCookie(res, token)**, **clearAuthCookie(res)**

### Middleware (`backend/middleware/admin.js`)
- **adminOnly:** Requires role='admin'
- **adminOrManager:** Requires role='admin' or 'manager'
- **hasRole(...roles):** Checks if user has any of specified roles
- **ownerOrAdmin(resourceUserIdField):** Allows admin or resource owner
- **isStaff(user):** Returns true if role in ['admin', 'manager', 'technician']
- **ownsResource(user, ownerRef):** Utility to check resource ownership

### Authorization Pattern
- **Staff roles** (admin, manager, technician) can view all systems, allocations, tickets
- **Regular users** see only their own assigned systems and allocations
- **Workstation routes must:**
  - Use `auth` middleware for authenticated endpoints
  - Use `adminOrManager` for create/edit/delete workstation operations
  - Use `isStaff(req.user)` check for viewing all workstations vs. user's own workstation
  - Protect sensitive data (software licence keys) from non-staff users

---

## 5. Existing Routes & Controllers

### Backend Routes (`backend/routes/`)
- **auth.js:** Login, register, SSO, token refresh
- **users.js:** User CRUD, profile, role management
- **assets.js:** Asset CRUD, assignment, QR generation
- **systems.js:** ITSystem CRUD, assignment, component management, QR sheet export, allocation history
- **allocations.js:** Allocation CRUD, import from Excel, export to Excel, bulk operations
- **inventory.js:** InventoryItem CRUD, stock management
- **hrInventory.js:** HRInventoryItem CRUD
- **componentTypes.js:** ComponentType CRUD
- **tickets.js:** Ticket CRUD, assignment, status updates
- **scanner.js:** Public QR resolution endpoints (`/api/scanner/resolve`, `/api/scanner/systems/:id`)
- **dashboard.js:** Aggregated stats
- **admin.js:** Admin operations
- **upload.js:** File upload endpoints

### Scanner Routes (`backend/routes/scanner.js`)
- **GET /api/scanner/health:** Health check
- **GET /api/scanner/resolve?q=<query>:** Resolves QR code or manual query to asset/system
- **GET /api/scanner/systems/:id:** Get system details by system ID
- **Middleware:** scannerLimiter (rate limit), optionalApiKey
- **Reuse for Workstation:** Add `GET /api/scanner/workstations/:id` endpoint, extend `resolve()` to handle `type=workstation`

### Systems Routes Pattern (`backend/routes/systems.js`)
- **GET /api/systems:** List systems with pagination, search, filter, sort; staff see all, users see assigned
- **GET /api/systems/qr-sheet:** Generate QR sheet for printing (admin/manager only)
- **GET /api/systems/:id:** Get system details with components, allocation history (staff see all, users see own)
- **POST /api/systems:** Create system (admin/manager)
- **PUT /api/systems/:id:** Update system (admin/manager)
- **DELETE /api/systems/:id:** Delete system (admin)
- **POST /api/systems/:id/assign:** Assign system to user (admin/manager)
- **POST /api/systems/:id/unassign:** Unassign system (admin/manager)
- **POST /api/systems/:id/components:** Add component (admin/manager)
- **DELETE /api/systems/:id/components/:componentId:** Remove component (admin/manager)
- **Reuse for Workstation:** Create similar routes at `/api/workstations` with parallel structure

### Allocations Routes Pattern (`backend/routes/allocations.js`)
- **GET /api/allocations:** List allocations with filter by status, allocatedTo, sort
- **POST /api/allocations/import:** Import allocations from Excel (admin/manager)
- **GET /api/allocations/export:** Export allocations to Excel (admin/manager)
- **POST /api/allocations:** Create allocation (admin/manager)
- **PUT /api/allocations/:id:** Update allocation (admin/manager)
- **POST /api/allocations/:id/return:** Mark allocation returned (admin/manager)
- **DELETE /api/allocations/:id:** Delete allocation (admin)
- **Reuse for Workstation:** Create `/api/workstation-allocations` routes or extend existing Allocation model with itemType='workstation'

---

## 6. Frontend Architecture

### Directory Structure
- **src/components/ui/:** Reusable UI components (Button, Card, Modal, Input, Select, Badge, Spinner, EmptyState, Pagination, SortControls, IntelligentBulkPanel, etc.)
- **src/components/systems/:** Empty (no existing system-specific components)
- **src/components/unified-modal/:** Unified modal system
- **src/components/lazy/:** Lazy-loaded components
- **src/contexts/:** AuthContext (user state, login/logout, role checks)
- **src/hooks/:** useBulkSelection, custom hooks
- **src/pages/:** Page components (DashboardPage, SystemsPage, AllocationsPage, InventoryPage, etc.)
- **src/services/api.js:** API service layer (systemsAPI, allocationsAPI, usersAPI, inventoryAPI, etc.)
- **src/bulk/:** Bulk operation configurations (createSystemsBulkConfig, createAllocationsBulkConfig)
- **src/styles/:** Global styles
- **src/utils/:** Utility functions

### Routing
- **Protected Routes:** All routes under Layout require authentication via PrivateRoute
- **Role-Based Routes:** `/users` requires manager, `/admin` requires admin
- **Navigation:** Layout component provides sidebar navigation
- **Current Pages:**
  - `/dashboard` → DashboardPage
  - `/systems` → SystemsPage
  - `/allocations` → AllocationsPage
  - `/inventory` → InventoryPage
  - `/inventory/hr` → HRInventoryPage
  - `/tickets` → TicketsPage
  - `/users` → UsersPage (manager+)
  - `/admin` → AdminPage (admin only)

### API Service Pattern (`src/services/api.js`)
- **axios instance:** Configured with baseURL, auth token interceptor, error handling
- **API modules:** systemsAPI, allocationsAPI, usersAPI, inventoryAPI, assetsAPI, ticketsAPI
- **Methods:** getAll(params), getById(id), create(data), update(id, data), delete(id), custom actions (assign, unassign, return, etc.)
- **Reuse for Workstation:** Add `workstationsAPI` module with CRUD methods, `allocateWorkstation(workstationId, data)`, `returnWorkstation(allocationId, data)`

### Page Pattern (SystemsPage.jsx, AllocationsPage.jsx)
- **State:** useState for data list, loading, filters (search, status, sort), modals (create, edit, details)
- **Effects:** useEffect to loadData on mount and when filters change
- **Filtering/Sorting:** useMemo for client-side filtering (when backend doesn't support full-text search), SortControls component
- **Bulk Selection:** useBulkSelection hook, IntelligentBulkPanel for bulk actions
- **Modals:** Modal component with controlled open/close state
- **UI Components:** Card, Badge, Button, Input, Select, Pagination, EmptyState, Spinner
- **Reuse for Workstation:** Create WorkstationsPage.jsx following SystemsPage.jsx pattern; WorkstationDetailsPage.jsx for detailed view with sections (Overview, Hardware, Accessories, Software, History)

### AuthContext (`src/contexts/AuthContext.js`)
- **State:** user, token, isAuthenticated, isAdmin, isManager, isStaff
- **Methods:** login(email, password), logout(), refreshUser()
- **Reuse for Workstation:** Use `isStaff` to gate workstation management features

---

## 7. QR Code Implementation

### QR Generation
- **Backend Service:** qrCodeService.generateAssetQRCode(), generateSystemQRCode()
- **Format:** PNG image saved to `backend/uploads/qr-codes/`, returns file path and encoded data
- **Data Encoding:** `${SCANNER_URL}?id=<ID>&type=<type>` (e.g., `https://itmanagement.bylinelms.com/scanner?id=SYS-20260915-0001&type=system`)
- **QR Options:** Error correction level 'H', 300x300px, 2px margin, black on white

### QR Scanning
- **Scanner PWA:** Separate React app at `scanner/` with html5-qrcode library
- **Scanner Routes:** `/api/scanner/resolve?q=<query>` resolves QR data to entity
- **Frontend Integration:** SystemsPage has "Download QR" and "QR Sheet" features

### QR Sheet Export
- **Route:** GET /api/systems/qr-sheet (admin/manager only)
- **Frontend:** SystemsPage.jsx downloads QR images, generates canvas with 4 columns, system ID + assignee name per cell, exports as PNG
- **Reuse for Workstation:** Add GET /api/workstations/qr-sheet route, similar canvas generation in WorkstationsPage.jsx

---

## 8. Existing Allocation Report Columns

### Current Report Fields (from requirements)
- Employee Code
- Employee Name
- Role
- Monitor make, Monitor Serial No
- Keyboard make, KB Serial No
- Mouse make, Mouse Serial No
- CPU Box, CPU Serial No
- Processor, GPU, RAM, HDD

### Data Source
- **Current Implementation:** Likely from ITSystem.sourceDetails (Map) which stores imported data from Excel
- **Source Fields:** ITSystem.sourceDetails contains keys like 'monitor make', 'monitor serial no', 'keyboard make', etc.
- **Normalization Challenge:** sourceDetails is a Map of raw imported data, not normalized to Asset records

### Requirements
- **Preserve existing columns:** Keep current report format and column meanings
- **Generate from normalized data:** Use Asset and Workstation records instead of sourceDetails Map where feasible
- **Add optional columns:** Workstation ID, Allocation ID, allocation date, status, accessories summary, software summary
- **Handle multiple devices:** Do not silently overwrite when employee has multiple monitors or multiple workstations
- **Preserve existing IDs:** Do not rename asset IDs when employee changes

---

## 9. Migration Strategy

### Existing Migration Pattern
- **Script Location:** `backend/scripts/`
- **Example:** `migrateAllocationIndexes.js` demonstrates migration pattern:
  - Load dotenv config
  - Connect to MongoDB
  - Check existing indexes
  - Drop obsolete indexes
  - Create new indexes
  - Close connection
  - Handle errors with process.exitCode
- **Execution:** `node backend/scripts/<scriptName>.js`

### Migration Principles
- **Backward-compatible:** Add new fields, never remove existing fields in one migration
- **Idempotent:** Safe to run multiple times
- **No data deletion:** Never delete production data; use status flags (isActive, isDeleted) instead
- **Atomic operations:** Use MongoDB transactions where supported (replica set required)
- **Rollback guidance:** Document rollback steps or provide rollback script
- **Validation:** Validate data integrity after migration
- **Backups:** Recommend backup before running migration

### Workstation Migration Plan
1. **Phase 1:** Create new collections (Workstation, WorkstationComponent, WorkstationAllocation, SoftwareLicence, AssetTransactionHistory) with indexes
2. **Phase 2:** Add optional workstation reference to existing Asset, ITSystem models (backward-compatible)
3. **Phase 3:** Populate SystemCounter for workstation ID generation (counterId: 'byl-ws')
4. **Phase 4:** (Optional) Migrate existing ITSystem records with type='workstation' to new Workstation model, or link them
5. **Phase 5:** Create initial AssetTransactionHistory records for existing allocations (action='allocated', timestamp=allocation.allocationDate)
6. **Phase 6:** Add new routes and controllers (no data changes)
7. **Phase 7:** Deploy frontend with new workstation pages

---

## 10. Database Conventions

### Naming Conventions
- **Collections:** PascalCase model names (User, Asset, ITSystem, Allocation)
- **Fields:** camelCase (assetId, allocatedTo, createdAt)
- **Unique IDs:** Uppercase, hyphen-separated (SYS-20260915-0001, ALLOC-ABC123DEF456)
- **Enums:** lowercase, hyphen-separated ('in-stock', 'out-of-stock', 'low-stock')

### Common Patterns
- **Timestamps:** `{ timestamps: true }` adds createdAt, updatedAt
- **Soft Delete:** Use isActive or status field, not actual deletion
- **References:** ObjectId with ref to model name
- **Polymorphic Refs:** Use refPath with itemModel field pattern (see Allocation)
- **Caching:** Cache frequently accessed fields (allocatedToName, itemName) to reduce joins
- **Indexes:** Add indexes for foreign keys, status fields, commonly filtered/sorted fields
- **Virtuals:** Computed fields (isUnderWarranty, daysAssigned)
- **Pre-save Hooks:** Auto-generate IDs, update derived fields (status, totalValue)
- **Validation:** Use Mongoose validators (required, enum, min, max, match, unique)

### Workstation Schema Conventions
- Follow existing patterns: workstationId (String, unique, uppercase), status enum, condition enum, timestamps, indexes on foreign keys and status, pre-save hook for auto-ID generation
- Use ObjectId refs for User, Asset, ITSystem, Workstation
- Use refPath pattern for polymorphic refs if components can be Asset OR InventoryItem
- Store licence key hash (bcrypt) in SoftwareLicence, never plaintext
- Use Map type for flexible specifications (ITSystem.specifications pattern)
- Add createdBy, updatedBy fields for audit

---

## 11. Security & Data Protection

### Current Security Measures
- **Password Hashing:** bcrypt with cost 12 (User model)
- **JWT:** 7-day expiry, signed with JWT_SECRET
- **Middleware:** helmet (security headers), express-mongo-sanitize (NoSQL injection prevention), hpp (HTTP parameter pollution), express-rate-limit
- **CORS:** Configured to allow Vite dev servers (ports 5173-5180)
- **Input Sanitization:** express-mongo-sanitize removes $ and . from user input
- **Authentication:** JWT verified on every protected route
- **Authorization:** Role-based checks (adminOnly, adminOrManager, isStaff)
- **Password Reset:** Token stored hashed, expiry date checked

### Workstation Security Requirements
- **Licence Key Protection:**
  - Store bcrypt hash in SoftwareLicence.licenceKeyHash
  - Store last 4 chars in licenceKeyHint for identification
  - Never return full key in API responses, QR data, exports, or logs
  - Admin-only route to reveal full key (requires password re-authentication)
- **QR Data:** Encode stable workstation ID or URL, not employee PII or licence keys
- **Backend Validation:** Validate on backend not just UI (quantity >= 0, status transitions, duplicate assignment checks)
- **Transactions:** Use Mongoose sessions for multi-record operations (allocate workstation + update asset statuses + create history records)
- **Authorization:** Staff can view all workstations, users can view only their assigned workstation
- **Audit Trail:** AssetTransactionHistory is append-only, no updates or deletes
- **File Uploads:** Use existing multer middleware with file type and size validation

---

## 12. Reusable Components & Patterns

### Can Reuse As-Is
- **UI Components:** Button, Card, Modal, Input, Select, Badge, Spinner, EmptyState, Pagination, Textarea, SortControls, IntelligentBulkPanel
- **Auth Middleware:** auth, adminOrManager, hasRole, isStaff
- **QR Service:** generateCustomQRCode, parseQRData
- **System ID Service:** generateCustomId('BYL-WS', false) for workstation IDs
- **Scanner Service:** resolve(), formatForScanner() (extend with workstation support)
- **Layout & Navigation:** Layout component, AuthContext
- **Bulk Selection Hook:** useBulkSelection
- **API Pattern:** axios service modules (create workstationsAPI)
- **Page Pattern:** SystemsPage.jsx structure (list, filters, modals, bulk actions)

### Need to Extend
- **Allocation Model:** Add itemType='workstation' or create separate WorkstationAllocation model
- **Scanner Service:** Add findWorkstation(), getWorkstationById(), handle type=workstation
- **QR Service:** Add generateWorkstationQRCode() wrapper
- **API Service:** Add workstationsAPI, workstationAllocationsAPI, softwareLicencesAPI
- **Routes:** Add workstations.js, workstationAllocations.js, softwareLicences.js

### Need to Create
- **Models:** Workstation, WorkstationComponent, WorkstationAllocation, SoftwareLicence, AssetTransactionHistory
- **Controllers:** workstationController, workstationAllocationController, softwareLicenceController
- **Services:** workstationIdService (wrapper around systemIdService), workstationSyncService (keep allocation status in sync)
- **Frontend Pages:** WorkstationsPage, WorkstationDetailsPage, WorkstationAllocationModal, SoftwareLicenceModal
- **Frontend Components:** WorkstationCard, ComponentList, AccessoryList, SoftwareList, AllocationHistory, TransactionHistory
- **Migration Scripts:** createWorkstationCollections.js, migrateExistingAllocations.js

---

## 13. Testing Considerations

### Current Test Status
- No test framework detected in package.json files
- No test/ or __tests__/ directories found

### Recommended Test Setup
- **Backend:** Jest + Supertest for API integration tests
- **Frontend:** Vitest + React Testing Library for component tests
- **E2E:** Playwright or Cypress for critical flows (allocate workstation, scan QR, return workstation)

### Testable Units for Workstation Feature
- **Unit Tests:**
  - Model validation (Workstation schema, WorkstationAllocation schema)
  - Service methods (workstationIdService.generateWorkstationId())
  - Utility functions (licence key hashing, QR data parsing)
- **Integration Tests:**
  - POST /api/workstations → creates workstation with valid data
  - POST /api/workstations/:id/components → adds asset, prevents duplicate assignment
  - POST /api/workstation-allocations → allocates workstation, updates asset statuses, creates history
  - GET /api/scanner/resolve?q=BYL-WS-001&type=workstation → resolves to workstation details
- **E2E Tests:**
  - Create workstation → add components → generate QR → scan QR → verify details page
  - Allocate workstation → verify employee sees it → return workstation → verify status updated

---

## 14. Summary of Reusable Assets

| Asset | Location | Reuse Strategy |
|-------|----------|----------------|
| User model | `backend/models/User.js` | Use as allocatedTo reference |
| Asset model | `backend/models/Asset.js` | Link as workstation components (monitor, keyboard, mouse) |
| ITSystem model | `backend/models/ITSystem.js` | Optionally link as CPU box, or treat Workstation as higher-level container |
| Allocation model | `backend/models/Allocation.js` | Extend with itemType='workstation' OR create separate WorkstationAllocation |
| InventoryItem model | `backend/models/InventoryItem.js` | Track non-serialized accessories (cables, adapters) by quantity |
| ComponentType model | `backend/models/ComponentType.js` | Classify accessory types (HDMI Cable, LAN Cable) |
| SystemAllocationHistory | `backend/models/SystemAllocationHistory.js` | Pattern for AssetTransactionHistory (append-only audit log) |
| qrCodeService | `backend/services/qrCodeService.js` | Generate workstation master QR with generateCustomQRCode() |
| systemIdService | `backend/services/systemIdService.js` | Generate BYL-WS-NNNN IDs with generateCustomId('BYL-WS', false) |
| scannerPayloadService | `backend/services/scannerPayloadService.js` | Extend resolve() to handle type=workstation |
| auth middleware | `backend/middleware/auth.js` | Use auth, adminOrManager for workstation routes |
| admin middleware | `backend/middleware/admin.js` | Use isStaff() for staff-only features |
| scanner routes | `backend/routes/scanner.js` | Add /workstations/:id endpoint |
| systems routes | `backend/routes/systems.js` | Pattern for workstations routes (CRUD, assign, components) |
| allocations routes | `backend/routes/allocations.js` | Pattern for workstation-allocations routes (allocate, return, history) |
| UI components | `frontend/src/components/ui/` | Button, Card, Modal, Input, Select, Badge, Spinner, etc. |
| AuthContext | `frontend/src/contexts/AuthContext.js` | Use isStaff for role checks |
| useBulkSelection hook | `frontend/src/hooks/useBulkSelection.js` | Bulk workstation operations |
| API service pattern | `frontend/src/services/api.js` | Create workstationsAPI, workstationAllocationsAPI |
| SystemsPage pattern | `frontend/src/pages/SystemsPage.jsx` | Template for WorkstationsPage (list, filters, QR sheet) |
| AllocationsPage pattern | `frontend/src/pages/AllocationsPage.jsx` | Template for WorkstationAllocationsPage |
| Migration script pattern | `backend/scripts/migrateAllocationIndexes.js` | Template for workstation migrations |

---

## 15. Key Decisions for Design Phase

### Decision 1: Workstation Allocation Model
**Option A:** Extend existing Allocation model with itemType='workstation', itemModel='Workstation'  
**Option B:** Create separate WorkstationAllocation model with richer workstation-specific fields  
**Recommendation:** Option B (separate model) because workstation allocation has unique requirements (component checklist, acknowledgement, handover/return conditions per component, software associations) that would clutter the generic Allocation model.

### Decision 2: Workstation-ITSystem Relationship
**Option A:** Workstation is a container, ITSystem (desktop/laptop) is one component within it  
**Option B:** Workstation extends ITSystem, no separate Workstation model  
**Recommendation:** Option A (Workstation as container) because ITSystem already represents individual devices, and a workstation kit includes multiple devices + accessories. This avoids conflating device-level tracking with kit-level tracking.

### Decision 3: Non-Serialized Accessory Tracking
**Option A:** Create AccessoryType model and AccessoryInstance records (one per cable)  
**Option B:** Use InventoryItem for accessory types, WorkstationComponent with quantity field  
**Recommendation:** Option B (InventoryItem + quantity) because it aligns with existing inventory tracking patterns, avoids creating redundant serial numbers, and simplifies stock management.

### Decision 4: Software Licence Key Storage
**Option A:** Store plaintext key, restrict access via authorization  
**Option B:** Store bcrypt hash, provide admin-only reveal endpoint  
**Recommendation:** Option B (hash + admin reveal) because it follows defence-in-depth principle, prevents accidental exposure through logs/exports/QR codes, and aligns with existing password hashing pattern.

### Decision 5: Master QR Data Encoding
**Option A:** Encode full workstation inventory JSON payload  
**Option B:** Encode stable workstation ID with URL to details page  
**Recommendation:** Option B (ID + URL) because it keeps QR code size small, allows data to change without regenerating QR, prevents exposure of sensitive data, and follows existing asset/system QR pattern.

---

## Audit Complete

**Next Step:** Proceed to design phase with detailed schema definitions, API routes, frontend components, migration plan, and security implementation.

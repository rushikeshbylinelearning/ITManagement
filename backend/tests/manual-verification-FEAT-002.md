# FEAT-002 Manual Verification Guide

## Prerequisites
1. Start MongoDB (ensure connection to database)
2. Run seed scripts if not already done:
   ```bash
   npm run seed:device-types
   ```
3. Start backend server:
   ```bash
   npm run dev
   ```

## Step 1: Login to get Admin Token

```bash
curl -X POST http://localhost:5001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@bylinelms.com",
    "password": "Admin@123456"
  }'
```

**Expected Response**: 200 OK with token in response body
**Extract**: Copy the `token` value for use in subsequent requests

## Step 2: Test Device Types Routes

### 2.1 GET all device types (authenticated users)
```bash
curl -H "Authorization: Bearer <ADMIN_TOKEN>" \
  http://localhost:5001/api/settings/device-types
```

**Expected**: 200 OK with array of 15 device types sorted by sortOrder

### 2.2 POST new device type (admin+ only)
```bash
curl -X POST http://localhost:5001/api/settings/device-types \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Device",
    "description": "Test device type for verification",
    "icon": "🧪",
    "sortOrder": 100
  }'
```

**Expected**: 201 Created with new device type object

### 2.3 PUT update device type (admin+ only)
```bash
curl -X PUT http://localhost:5001/api/settings/device-types/<DEVICE_ID> \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Device Updated",
    "description": "Updated description"
  }'
```

**Expected**: 200 OK with updated device type

### 2.4 PATCH toggle device type active status (admin+ only)
```bash
curl -X PATCH http://localhost:5001/api/settings/device-types/<DEVICE_ID>/toggle \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```

**Expected**: 200 OK with toggled isActive status

### 2.5 PUT reorder device types (admin+ only)
```bash
curl -X PUT http://localhost:5001/api/settings/device-types/reorder \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [
      {"id": "<DEVICE_ID_1>", "sortOrder": 1},
      {"id": "<DEVICE_ID_2>", "sortOrder": 2}
    ]
  }'
```

**Expected**: 200 OK with success message

### 2.6 DELETE device type (admin+ only)

**Test Case A: Hard Delete (no assets reference it)**
```bash
curl -X DELETE http://localhost:5001/api/settings/device-types/<TEST_DEVICE_ID> \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```

**Expected**: 200 OK with `softDelete: false`

**Test Case B: Soft Delete (assets reference it)**
1. First create an asset referencing a device type
2. Then try to delete that device type
**Expected**: 200 OK with `softDelete: true` and `isActive: false`

## Step 3: Test General Settings Routes

### 3.1 GET general settings (admin+ only)
```bash
curl -H "Authorization: Bearer <ADMIN_TOKEN>" \
  http://localhost:5001/api/settings/general
```

**Expected**: 200 OK with hardcoded settings:
```json
{
  "success": true,
  "settings": {
    "appName": "Byline IT Management",
    "version": "2.0.0",
    "maintenanceMode": false
  }
}
```

### 3.2 PUT general settings (super_admin only)

**Test with admin token (should fail):**
```bash
curl -X PUT http://localhost:5001/api/settings/general \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "appName": "Updated Name"
  }'
```

**Expected**: 403 Forbidden (admin is level 4, super_admin is level 5)

**Test with super_admin token (should succeed):**
First update a user to super_admin role, login with that user, then:
```bash
curl -X PUT http://localhost:5001/api/settings/general \
  -H "Authorization: Bearer <SUPER_ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "appName": "Updated Name"
  }'
```

**Expected**: 200 OK with placeholder success message

## Step 4: Test Asset API Extensions

### 4.1 GET assets filtered by deviceType
```bash
curl -H "Authorization: Bearer <ADMIN_TOKEN>" \
  "http://localhost:5001/api/assets?deviceType=<DEVICE_TYPE_ID>"
```

**Expected**: 200 OK with assets array filtered by deviceTypeRef

### 4.2 POST asset with deviceType field
```bash
curl -X POST http://localhost:5001/api/assets \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "assetId": "TEST-001",
    "name": "Test Asset",
    "category": "computer",
    "deviceType": "<DEVICE_TYPE_ID>",
    "status": "available"
  }'
```

**Expected**: 201 Created with asset object including populated deviceTypeRef

### 4.3 GET single asset with deviceTypeRef populated
```bash
curl -H "Authorization: Bearer <ADMIN_TOKEN>" \
  http://localhost:5001/api/assets/<ASSET_ID>
```

**Expected**: 200 OK with asset object including populated deviceTypeRef with name and icon

### 4.4 PUT asset with deviceType field
```bash
curl -X PUT http://localhost:5001/api/assets/<ASSET_ID> \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "deviceType": "<DIFFERENT_DEVICE_TYPE_ID>"
  }'
```

**Expected**: 200 OK with updated asset including new deviceTypeRef

### 4.5 Backward Compatibility: GET assets with category filter (no deviceType)
```bash
curl -H "Authorization: Bearer <ADMIN_TOKEN>" \
  "http://localhost:5001/api/assets?category=computer"
```

**Expected**: 200 OK with assets filtered by category (old behavior still works)

## Step 5: Test Access Control

### 5.1 Test with user token (not admin)

First login as regular user, then:
```bash
curl -X POST http://localhost:5001/api/settings/device-types \
  -H "Authorization: Bearer <USER_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Should Fail"
  }'
```

**Expected**: 403 Forbidden (requireRoleLevel(4) blocks users, role level 1)

### 5.2 Test unauthenticated access
```bash
curl -X POST http://localhost:5001/api/settings/device-types \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Should Fail"
  }'
```

**Expected**: 401 Unauthorized

## Verification Checklist

- [ ] All device type CRUD routes work with admin+ access
- [ ] Device type DELETE performs soft delete when assets reference it
- [ ] Device type DELETE performs hard delete when no assets reference it
- [ ] Device type toggle route works
- [ ] Device type reorder bulk update works
- [ ] General settings GET returns hardcoded values
- [ ] General settings PUT requires super_admin (403 for admin)
- [ ] Asset GET filters by deviceType query parameter
- [ ] Asset POST accepts deviceType field and populates deviceTypeRef
- [ ] Asset PUT accepts deviceType field and updates deviceTypeRef
- [ ] Asset GET responses include populated deviceTypeRef with name and icon
- [ ] Backward compatibility maintained (category filter still works)
- [ ] Access control enforced (user role gets 403, no token gets 401)
- [ ] All existing tests pass (npm test)

## Implementation Summary

### Files Created:
- `backend/routes/settings.js` - 8 routes for device types and general settings

### Files Modified:
- `backend/routes/assets.js` - Added deviceType query support and deviceTypeRef population
- `backend/server.js` - Registered settings routes
- `.agents/tasks/rbac-settings/features/FEAT-002.json` - Updated status to completed

### Routes Implemented:
1. GET /api/settings/device-types (auth)
2. POST /api/settings/device-types (admin+)
3. PUT /api/settings/device-types/:id (admin+)
4. DELETE /api/settings/device-types/:id (admin+)
5. PATCH /api/settings/device-types/:id/toggle (admin+)
6. PUT /api/settings/device-types/reorder (admin+)
7. GET /api/settings/general (admin+)
8. PUT /api/settings/general (super_admin only)

### Asset API Extensions:
- GET /api/assets - Added deviceType query parameter
- GET /api/assets/:id - Populates deviceTypeRef
- POST /api/assets - Accepts deviceType field
- PUT /api/assets/:id - Accepts deviceType field

All routes use asyncHandler wrapper and follow existing code patterns.

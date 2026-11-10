# Database Seeding Scripts

Scripts to populate your database with initial data for development and testing.

---

## 📋 Available Seeding Scripts

### 1. `seedAdminUser.js` - Create Admin User Only
Creates a single admin user for system access.

**Default Credentials:**
```
Email: admin@bylinelms.com
Password: Admin@123456
Role: admin
```

**Run:**
```bash
cd backend
node scripts/seedAdminUser.js
```

**Use when:**
- ✅ Setting up the system for the first time
- ✅ You only need admin access
- ✅ Production setup (change password immediately)

---

### 2. `seedMultipleUsers.js` - Create Multiple Test Users
Creates 5 different users with various roles for testing.

**Default Users Created:**

| Name | Email | Password | Role | Department |
|------|-------|----------|------|------------|
| System Administrator | admin@bylinelms.com | Admin@123456 | admin | IT |
| IT Manager | manager@bylinelms.com | Manager@123456 | manager | IT |
| IT Technician | technician@bylinelms.com | Tech@123456 | technician | IT |
| Staff Member | staff@bylinelms.com | Staff@123456 | staff | Operations |
| Regular Employee | employee@bylinelms.com | Employee@123456 | employee | Marketing |

**Run:**
```bash
cd backend
node scripts/seedMultipleUsers.js
```

**Use when:**
- ✅ Setting up development environment
- ✅ Testing different user roles
- ✅ Need sample users for UI testing

---

## 🚀 Quick Start

### First Time Setup
1. Delete all existing data (optional):
   ```bash
   node scripts/deleteAllData.js
   ```

2. Seed admin user:
   ```bash
   node scripts/seedAdminUser.js
   ```

3. Login with:
   - Email: `admin@bylinelms.com`
   - Password: `Admin@123456`

4. **Change the password immediately!**

---

### Development Setup
1. Clear database:
   ```bash
   node scripts/deleteAllData.js
   ```

2. Seed multiple users:
   ```bash
   node scripts/seedMultipleUsers.js
   ```

3. Login with any of the provided credentials

---

## 📊 Example Output

### seedAdminUser.js
```
╔════════════════════════════════════════════════════════╗
║           SEED ADMIN USER                              ║
╚════════════════════════════════════════════════════════╝

🔌 Connecting to MongoDB...
✓ Connected to MongoDB

👤 Admin user details:
   Name: System Administrator
   Email: admin@bylinelms.com
   Password: Admin@123456
   Role: admin
   Employee ID: ADMIN001
   Reference Code: ADM001
   Status: Active

🔧 Creating admin user...

╔════════════════════════════════════════════════════════╗
║         ADMIN USER CREATED SUCCESSFULLY                ║
╚════════════════════════════════════════════════════════╝

✓ Admin user created:
   ID: 673abc123def456789012345
   Name: System Administrator
   Email: admin@bylinelms.com
   Role: admin
   Employee ID: ADMIN001

🔑 Login credentials:
   Email: admin@bylinelms.com
   Password: Admin@123456

⚠️  IMPORTANT SECURITY NOTES:
   1. Change the admin password immediately after first login
   2. Do not share these credentials
   3. Use strong passwords for production

🚀 You can now log in to the application!
```

---

## 🔐 Security Notes

### Development vs Production

**Development:**
- ✅ Use provided default passwords
- ✅ Seed multiple test users
- ✅ Keep passwords simple for convenience

**Production:**
- ⚠️ Change ALL default passwords immediately
- ⚠️ Use strong, unique passwords
- ⚠️ Only seed admin user, create others manually
- ⚠️ Enable two-factor authentication if available
- ⚠️ Never commit passwords to version control

---

## 🛡️ Password Requirements

The User model requires passwords to meet these criteria:
- Minimum 8 characters
- At least one uppercase letter
- At least one lowercase letter
- At least one number
- At least one special character (@$!%*?&)

All default passwords meet these requirements.

---

## ⚠️ Common Issues

### Issue: "Admin user already exists"
**Solution:**
```bash
# Option 1: Delete the existing admin
mongosh "your-mongodb-uri"
db.users.deleteOne({ email: "admin@bylinelms.com" })

# Option 2: Use a different email in the script
```

### Issue: "Duplicate key error"
**Solution:** The email, employeeId, or referenceCode already exists. Check existing users:
```bash
mongosh "your-mongodb-uri"
db.users.find({}, { name: 1, email: 1, employeeId: 1, referenceCode: 1 })
```

### Issue: "Password does not meet requirements"
**Solution:** Ensure password has:
- At least 8 characters
- Uppercase + lowercase + number + special character

---

## 🔄 Re-seeding

If you need to re-seed:

1. **Delete existing users:**
   ```bash
   node scripts/deleteAllData.js
   # OR delete specific users in MongoDB shell
   db.users.deleteMany({})
   ```

2. **Run seed script again:**
   ```bash
   node scripts/seedAdminUser.js
   # OR
   node scripts/seedMultipleUsers.js
   ```

---

## 📝 Customizing Seed Data

### Change Admin Credentials
Edit `seedAdminUser.js`:
```javascript
const adminData = {
  name: 'Your Name',
  email: 'your.email@company.com',
  password: 'YourSecurePassword@123',
  // ... rest of the fields
};
```

### Add More Users
Edit `seedMultipleUsers.js` and add to the `users` array:
```javascript
{
  name: 'New User',
  email: 'newuser@company.com',
  password: 'SecurePass@123',
  role: 'employee',
  department: 'Sales',
  employeeId: 'SALES001',
  referenceCode: 'SLS001',
  isActive: true,
  isVerified: true,
  shift: 'flexible',
}
```

---

## 🎯 User Roles Explained

| Role | Permissions | Use Case |
|------|-------------|----------|
| **admin** | Full system access, can manage everything | System administrators |
| **manager** | Manage users, assets, allocations, view reports | IT managers, department heads |
| **technician** | Manage assets, workstations, handle tickets | IT technicians, support staff |
| **staff** | View and manage own items, limited access | Office staff, team leads |
| **employee** | View assigned items only, minimal access | Regular employees |

---

## 📦 NPM Scripts (Optional)

Add to `backend/package.json`:
```json
"scripts": {
  "seed:admin": "node scripts/seedAdminUser.js",
  "seed:users": "node scripts/seedMultipleUsers.js",
  "seed:all": "node scripts/deleteAllData.js && node scripts/seedMultipleUsers.js"
}
```

Then run:
```bash
npm run seed:admin
npm run seed:users
npm run seed:all
```

---

## ✅ Verification

After seeding, verify users were created:

**Via MongoDB Shell:**
```bash
mongosh "your-mongodb-uri"
db.users.find({}, { name: 1, email: 1, role: 1, isActive: 1 })
```

**Via API:**
```bash
# Try logging in
curl -X POST http://localhost:5001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@bylinelms.com","password":"Admin@123456"}'
```

**Via Frontend:**
1. Start the application
2. Navigate to login page
3. Use seeded credentials
4. Should successfully log in

---

**Last Updated:** 2024  
**Status:** Ready to use

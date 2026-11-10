# 🚀 Quick Reference - Database Scripts

Fast commands for common database operations.

---

## 📦 NPM Commands (Recommended)

```bash
# Seed admin user only
npm run seed:admin

# Seed multiple test users
npm run seed:users

# Delete all data (keeps structure)
npm run db:delete

# Drop all collections (nuclear option)
npm run db:drop

# Run workstation migration
npm run migrate:workstations

# Run tests
npm test
```

---

## 🔧 Direct Node Commands

```bash
# Seed single admin user
node scripts/seedAdminUser.js

# Seed multiple users (admin, manager, technician, user)
node scripts/seedMultipleUsers.js

# Delete all data from all collections
node scripts/deleteAllData.js

# Drop all collections completely
node scripts/dropAllCollections.js

# Migrate workstations feature
node scripts/migrateWorkstationKits.js
```

---

## 🔑 Default Login Credentials

### Admin User
```
Email: admin@bylinelms.com
Password: Admin@123456
Role: admin
```

### Manager
```
Email: manager@bylinelms.com
Password: Manager@123456
Role: manager
```

### Technician
```
Email: technician@bylinelms.com
Password: Tech@123456
Role: technician
```

### Regular User
```
Email: user@bylinelms.com
Password: User@123456
Role: user
```

⚠️ **Change all passwords after first login!**

---

## 🎯 Common Workflows

### First Time Setup
```bash
npm run seed:admin
```
Then login with admin credentials and change password.

---

### Development Setup
```bash
npm run db:delete      # Clear existing data
npm run seed:users     # Create test users
npm start              # Start server
```

---

### Fresh Start (Nuclear)
```bash
npm run db:drop        # Drop everything
npm run seed:users     # Recreate users
npm start              # Start server
```

---

### Production Setup
```bash
npm run seed:admin     # Create admin only
# Login and change password
# Create other users via UI
```

---

## 📋 Script Details

| Script | What It Does | Destructive? | Confirmation? |
|--------|-------------|--------------|---------------|
| `seedAdminUser.js` | Creates 1 admin user | No | No |
| `seedMultipleUsers.js` | Creates 4 test users | No | No |
| `deleteAllData.js` | Deletes all documents | Yes | Yes |
| `dropAllCollections.js` | Drops all collections | Yes | Yes |
| `migrateWorkstationKits.js` | Adds workstation fields | No | No |

---

## ⚡ One-Liners

```bash
# Fresh database with test users
cd backend && npm run db:delete && npm run seed:users && npm start

# Just admin user
cd backend && npm run seed:admin

# Nuclear reset
cd backend && npm run db:drop && npm run seed:users

# Verify seeding worked
cd backend && node -e "require('dotenv').config(); const m=require('mongoose'); m.connect(process.env.MONGO_URI).then(()=>{m.connection.db.collection('users').find({},{name:1,email:1,role:1}).toArray().then(u=>{console.table(u);process.exit()})})"
```

---

## 🔍 Verification

### Check Users in Database
```bash
mongosh "your-mongodb-uri"
db.users.find({}, { name: 1, email: 1, role: 1, isActive: 1 }).pretty()
```

### Test Login via API
```bash
curl -X POST http://localhost:5001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@bylinelms.com","password":"Admin@123456"}'
```

### Count Documents
```bash
mongosh "your-mongodb-uri"
db.users.countDocuments()
db.itsystems.countDocuments()
db.allocations.countDocuments()
```

---

## 🚨 Emergency Commands

### Reset Admin Password (via MongoDB)
```javascript
// In mongosh
const bcrypt = require('bcryptjs');
const newPassword = bcrypt.hashSync('NewPassword@123', 12);
db.users.updateOne(
  { email: 'admin@bylinelms.com' },
  { $set: { password: newPassword } }
);
```

### Delete Specific User
```javascript
// In mongosh
db.users.deleteOne({ email: 'user@bylinelms.com' });
```

### Make User Admin
```javascript
// In mongosh
db.users.updateOne(
  { email: 'user@bylinelms.com' },
  { $set: { role: 'admin' } }
);
```

---

## 📖 Full Documentation

For detailed documentation, see:
- `README_SEEDING.md` - User seeding guide
- `README_DATA_DELETION.md` - Data deletion guide
- `WORKSTATION_FEATURE.md` - Workstation migration guide

---

**Last Updated:** 2024  
**Quick Reference Version:** 1.0

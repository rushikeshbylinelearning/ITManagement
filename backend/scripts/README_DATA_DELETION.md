# Data Deletion Scripts

⚠️ **WARNING: These scripts permanently delete data from your MongoDB database!**

## Available Scripts

### 1. `deleteAllData.js` - Delete all documents (RECOMMENDED)
**What it does:**
- Deletes ALL documents from ALL collections
- Preserves collection structure and indexes
- The application will work immediately after (with empty data)

**When to use:**
- You want to clear all data but keep the database structure
- Starting fresh with a clean slate
- Testing with empty database

**Run:**
```bash
cd backend
node scripts/deleteAllData.js
```

**Confirmation required:** Type `DELETE ALL DATA` exactly

---

### 2. `dropAllCollections.js` - Drop all collections (MORE DESTRUCTIVE)
**What it does:**
- Drops ALL collections completely
- Removes structure, data, and indexes
- Collections will be recreated when app restarts

**When to use:**
- You want to completely reset the database
- You've made schema changes and want a clean start
- Nuclear option

**Run:**
```bash
cd backend
node scripts/dropAllCollections.js
```

**Confirmation required:** Type `DROP EVERYTHING` exactly

---

## Comparison

| Feature | deleteAllData.js | dropAllCollections.js |
|---------|------------------|----------------------|
| Deletes data | ✅ Yes | ✅ Yes |
| Drops collections | ❌ No | ✅ Yes |
| Removes indexes | ❌ No | ✅ Yes |
| App works immediately | ✅ Yes | ⚠️ Restart needed |
| Speed | Fast | Faster |
| Reversible | ❌ No | ❌ No |

---

## Safety Features

Both scripts include:
- ✅ Confirmation prompt (must type exact phrase)
- ✅ Database URI display before action
- ✅ List of affected collections
- ✅ Ctrl+C to cancel anytime
- ✅ Summary of deleted items

---

## Example Output

### deleteAllData.js
```
╔════════════════════════════════════════════════════════╗
║  ⚠️  WARNING: DELETE ALL DATA FROM DATABASE  ⚠️       ║
╚════════════════════════════════════════════════════════╝

📋 This script will DELETE ALL DATA from:
   Database: mongodb://localhost:27017/byline-it

⚠️  ALL COLLECTIONS will be cleared:
   - users
   - assets
   - itsystems (including workstations)
   ...

🚨 THIS ACTION CANNOT BE UNDONE!

Type "DELETE ALL DATA" to confirm (case-sensitive): DELETE ALL DATA

🔌 Connecting to MongoDB...
✓ Connected to MongoDB

📊 Found 18 collections

🗑️  Deleting all data...

   ✓ users: 150 documents deleted
   ✓ assets: 500 documents deleted
   ✓ itsystems: 75 documents deleted
   ...

╔════════════════════════════════════════════════════════╗
║              DELETION COMPLETE                         ║
╚════════════════════════════════════════════════════════╝

📊 Summary:
   Collections cleared: 18/18
   Total documents deleted: 2,547

✓ All data has been permanently deleted from the database.

💡 The database structure (collections) remains intact.
   You can now start fresh with empty collections.
```

---

## After Deletion

### If you used deleteAllData.js:
1. ✅ Application will start normally
2. ✅ All collections still exist (empty)
3. ✅ Indexes still exist
4. ✅ Can immediately start using the app

### If you used dropAllCollections.js:
1. ⚠️ Restart the backend application
2. ⚠️ Collections will be recreated on first use
3. ⚠️ Indexes will be recreated
4. ✅ Can start using the app after restart

---

## Rollback / Recovery

⚠️ **THERE IS NO UNDO!**

Both scripts permanently delete data. The only way to recover is:
- Restore from a MongoDB backup (if you have one)
- Manually re-enter data
- Re-import from external sources

---

## Production Warning

🚨 **NEVER RUN THESE SCRIPTS IN PRODUCTION!**

These scripts are intended for:
- ✅ Development databases
- ✅ Testing environments
- ✅ Local development
- ❌ **NOT for production databases**

---

## Alternative: Selective Deletion

If you want to delete specific collections only, use MongoDB shell:

```bash
# Connect to MongoDB
mongosh "your-mongodb-uri"

# Delete specific collection data
db.users.deleteMany({})
db.assets.deleteMany({})

# Or drop specific collections
db.users.drop()
db.assets.drop()
```

---

## Questions?

**Q: Will this delete my entire database?**
A: No, only the data/collections. The database itself remains.

**Q: Can I cancel during execution?**
A: Yes, press Ctrl+C anytime before typing the confirmation.

**Q: Which script should I use?**
A: Use `deleteAllData.js` for most cases. It's cleaner and safer.

**Q: Will my application break after running these?**
A: With `deleteAllData.js` - No, app works immediately (with empty data)
   With `dropAllCollections.js` - Restart the backend first

**Q: Can I automate this (no confirmation)?**
A: No, by design. The confirmation is a safety feature.

---

**Last Updated:** 2024
**Status:** Ready to use

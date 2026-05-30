// routes/users.js

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const multer = require('multer');
const xlsx = require('xlsx');
const User = require('../models/User');
const Allocation = require('../models/Allocation');
const InventoryItem = require('../models/InventoryItem');
const { protect, authorize } = require('../middleware/auth');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const normalizeHeader = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');

const readAsRows = (fileBuffer) => {
  const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  return xlsx.utils.sheet_to_json(worksheet, { defval: '' });
};

const firstNonEmpty = (...values) => {
  for (const value of values) {
    const v = String(value || '').trim();
    if (v) return v;
  }
  return '';
};

const slugifyText = (text) =>
  String(text || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'EMP';

async function generateFallbackEmployeeId(name) {
  const base = `IMP-${slugifyText(name)}`;
  let candidate = base;
  let counter = 0;
  while (await User.findOne({ employeeId: candidate })) {
    counter += 1;
    candidate = `${base}-${counter}`;
  }
  return candidate;
}

// ✅ Apply 'protect' middleware globally. Specific routes will add 'authorize'.
router.use(protect);

// @route   GET /api/users
// @desc    Get all users
// @access  Private (Admin only)
router.get('/', authorize('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ name: 1 });
    res.json(users);
  } catch (err) {
    console.error('GET /api/users error:', err);
    res.status(500).send('Server Error');
  }
});

// @route   POST /api/users
// @desc    Create a new user
// @access  Private (Admin only)
router.post('/', authorize('admin'), async (req, res) => {
  const { name, email, password, role, employeeId, seatNumber, domain } = req.body;

  if (!name || !email || !password || !role || !employeeId) {
    return res.status(400).json({ msg: 'Please provide name, email, password, role, and employee ID.' });
  }

  try {
    const existingEmail = await User.findOne({ email });
    if (existingEmail) return res.status(400).json({ msg: 'User with this email already exists.' });

    const existingEmpId = await User.findOne({ employeeId });
    if (existingEmpId) return res.status(400).json({ msg: 'User with this Employee ID already exists.' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = new User({ name, email, password: hashedPassword, role, employeeId, seatNumber, domain });
    await user.save();

    const newUser = user.toObject();
    delete newUser.password;

    req.io?.emit('userAdded', newUser);
    res.status(201).json(newUser);
  } catch (err) {
    console.error('POST /api/users error:', err);
    res.status(500).send('Server Error');
  }
});

// @route   POST /api/users/bulk-upload
// @desc    Bulk upload users from Excel/CSV-like sheet
// @access  Private (Admin only)
router.post('/bulk-upload', authorize('admin'), upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ msg: 'Please upload a file.' });
  }

  try {
    const rows = readAsRows(req.file.buffer);
    if (!rows.length) {
      return res.status(400).json({ msg: 'Uploaded file is empty.' });
    }

    let created = 0;
    let skipped = 0;
    const skippedRows = [];
    const createdUsers = [];

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      const normalized = {};
      Object.keys(row).forEach((key) => {
        normalized[normalizeHeader(key)] = row[key];
      });

      const name = firstNonEmpty(
        normalized.name,
        normalized['employee name'],
        normalized.fullname,
        normalized['full name']
      );
      const employeeIdInput = firstNonEmpty(
        normalized.employeeid,
        normalized['employee id'],
        normalized['employee code'],
        normalized.code
      );
      const roleInput = firstNonEmpty(normalized.role).toLowerCase();
      const domain = firstNonEmpty(normalized.domain, normalized.department, normalized['domain / department']);
      const seatNumber = firstNonEmpty(normalized.seatnumber, normalized['seat number']);

      if (!name) {
        skipped += 1;
        skippedRows.push({ row: i + 2, reason: 'Missing name' });
        continue;
      }

      let employeeId = employeeIdInput || null;
      if (employeeId) {
        const existingByEmployeeId = await User.findOne({ employeeId });
        if (existingByEmployeeId) {
          employeeId = await generateFallbackEmployeeId(name);
        }
      } else {
        employeeId = await generateFallbackEmployeeId(name);
      }

      const validRoles = new Set(['admin', 'user', 'intern', 'employee', 'technician']);
      const role = validRoles.has(roleInput) ? roleInput : 'employee';

      const user = new User({
        name,
        email: undefined, // requested: keep email empty for bulk users
        password: null,
        employeeId,
        seatNumber: seatNumber || null,
        role,
        domain: domain || null,
      });

      try {
        await user.save();
        const plain = user.toObject();
        delete plain.password;
        createdUsers.push(plain);
        created += 1;
      } catch (err) {
        skipped += 1;
        skippedRows.push({ row: i + 2, reason: err.message });
      }
    }

    createdUsers.forEach((u) => req.io?.emit('userAdded', u));
    return res.status(201).json({
      msg: `Bulk upload completed. ${created} user(s) created, ${skipped} skipped.`,
      created,
      skipped,
      skippedRows: skippedRows.slice(0, 50),
    });
  } catch (err) {
    console.error('POST /api/users/bulk-upload error:', err);
    return res.status(500).json({ msg: 'Bulk upload failed.' });
  }
});

const deleteUserRecord = async (userId, requestingUserId) => {
  const user = await User.findById(userId);
  if (!user) return { deleted: false, reason: 'User not found' };
  if (user._id.toString() === requestingUserId.toString()) {
    return { deleted: false, reason: 'Cannot delete your own account' };
  }

  const allocation = await Allocation.findOne({ user: user._id });
  if (allocation) {
    const serialFields = ['monitorSerialNo', 'monitorSerialNo2', 'kbSerialNo', 'mouseSerialNo', 'upsSerialNo', 'cpuSerialNo', 'penTabSn', 'headphoneSn', 'laptopSerialNo'];
    const serialsToUnassign = serialFields.map((field) => allocation[field]).filter((sn) => sn && typeof sn === 'string' && sn.trim());
    if (serialsToUnassign.length > 0) {
      await InventoryItem.updateMany(
        { serialNumber: { $in: serialsToUnassign } },
        { $set: { status: 'Unassigned' }, $unset: { assignedTo: '' } }
      );
    }
    await Allocation.findByIdAndDelete(allocation._id);
  }

  await User.findByIdAndDelete(userId);
  return { deleted: true, userId: user._id.toString() };
};

const tokenizeName = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const scoreUserForKeeping = (user) => {
  const parts = tokenizeName(user.name);
  const hasSurname = parts.length >= 2;
  const hasEmployeeId = Boolean(String(user.employeeId || '').trim());
  const hasEmail = Boolean(String(user.email || '').trim());
  let score = 0;
  if (hasSurname) score += 100;
  if (hasEmployeeId) score += 20;
  if (hasEmail) score += 10;
  return score;
};

// @route   POST /api/users/bulk-delete
// @desc    Delete multiple users (and their allocations)
// @access  Private (Admin only)
router.post('/bulk-delete', authorize('admin'), async (req, res) => {
  const { ids } = req.body;
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ msg: 'User IDs must be provided as a non-empty array.' });
  }

  try {
    const deletedIds = [];
    const skipped = [];

    for (const id of ids) {
      const result = await deleteUserRecord(id, req.user.id);
      if (result.deleted) deletedIds.push(result.userId);
      else skipped.push({ id, reason: result.reason });
    }

    if (deletedIds.length > 0) {
      req.io?.emit('userDeleted', deletedIds);
    }

    res.json({
      msg: `${deletedIds.length} user(s) deleted.${skipped.length ? ` ${skipped.length} skipped.` : ''}`,
      deletedCount: deletedIds.length,
      skipped,
    });
  } catch (err) {
    console.error('POST /api/users/bulk-delete error:', err);
    res.status(500).json({ msg: 'Server error during bulk delete.' });
  }
});

// @route   POST /api/users/deduplicate-name-variants
// @desc    Remove name-only duplicates when full-name variant exists
// @access  Private (Admin only)
router.post('/deduplicate-name-variants', authorize('admin'), async (req, res) => {
  try {
    const users = await User.find().select('_id name email employeeId createdAt').lean();
    const byFirstToken = new Map();

    for (const user of users) {
      const tokens = tokenizeName(user.name);
      if (!tokens.length) continue;
      const first = tokens[0].toLowerCase();
      if (!byFirstToken.has(first)) byFirstToken.set(first, []);
      byFirstToken.get(first).push({ ...user, tokens });
    }

    const toDelete = [];
    const skipped = [];

    for (const [, group] of byFirstToken) {
      const fullNameUsers = group.filter((u) => u.tokens.length >= 2);
      const singleNameUsers = group.filter((u) => u.tokens.length === 1);
      if (!fullNameUsers.length || !singleNameUsers.length) continue;

      const keeper = [...fullNameUsers].sort((a, b) => {
        const scoreDiff = scoreUserForKeeping(b) - scoreUserForKeeping(a);
        if (scoreDiff !== 0) return scoreDiff;
        return new Date(a.createdAt) - new Date(b.createdAt);
      })[0];

      for (const candidate of singleNameUsers) {
        // If there are many full-name variants for same first token, keep only singular records that exactly
        // match one of the full-name users' normalized names (avoid aggressive deletions).
        const exactExists = fullNameUsers.some(
          (f) => String(f.name || '').trim().toLowerCase() === String(candidate.name || '').trim().toLowerCase()
        );
        if (exactExists) {
          skipped.push({ id: candidate._id.toString(), reason: 'Exact full-name match conflict' });
          continue;
        }

        if (candidate._id.toString() === keeper._id.toString()) continue;
        toDelete.push(candidate._id.toString());
      }
    }

    const deletedIds = [];
    for (const id of toDelete) {
      const result = await deleteUserRecord(id, req.user.id);
      if (result.deleted) deletedIds.push(result.userId);
      else skipped.push({ id, reason: result.reason });
    }

    if (deletedIds.length > 0) req.io?.emit('userDeleted', deletedIds);

    return res.json({
      msg: `${deletedIds.length} duplicate name-only user(s) removed.`,
      deletedCount: deletedIds.length,
      skipped,
    });
  } catch (err) {
    console.error('POST /api/users/deduplicate-name-variants error:', err);
    return res.status(500).json({ msg: 'Failed to deduplicate users.' });
  }
});

// @route   PUT /api/users/bulk-update
// @desc    Update a field on multiple users
// @access  Private (Admin only)
router.put('/bulk-update', authorize('admin'), async (req, res) => {
  const { ids, field, value } = req.body;
  const allowedFields = ['role', 'domain', 'seatNumber'];

  if (!allowedFields.includes(field)) {
    return res.status(400).json({ msg: `Bulk update for field '${field}' is not allowed.` });
  }
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ msg: 'User IDs must be provided as a non-empty array.' });
  }
  if (field === 'role' && !['user', 'technician', 'admin', 'employee', 'intern'].includes(value)) {
    return res.status(400).json({ msg: 'Invalid role specified.' });
  }

  try {
    const selfDemote = field === 'role' && value !== 'admin' && ids.includes(req.user.id);
    if (selfDemote) {
      return res.status(400).json({ msg: 'You cannot demote your own account via bulk update.' });
    }

    const result = await User.updateMany({ _id: { $in: ids } }, { $set: { [field]: value } });
    const updatedUsers = await User.find({ _id: { $in: ids } }).select('-password');
    updatedUsers.forEach((u) => req.io?.emit('userUpdated', u));

    res.json({
      msg: `${result.modifiedCount} user(s) updated successfully.`,
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    console.error('PUT /api/users/bulk-update error:', err);
    res.status(500).json({ msg: 'Server error during bulk update.' });
  }
});

// @route   DELETE /api/users/:id
// @desc    Delete a user and their allocations
// @access  Private (Admin only)
router.delete('/:id', authorize('admin'), async (req, res) => {
  try {
    const result = await deleteUserRecord(req.params.id, req.user.id);
    if (!result.deleted) {
      const status = result.reason === 'User not found' ? 404 : 400;
      return res.status(status).json({ msg: result.reason });
    }
    req.io?.emit('userDeleted', req.params.id);
    res.json({ msg: 'User and their allocations removed successfully.' });
  } catch (err) {
    console.error('DELETE /api/users/:id error:', err);
    res.status(500).send('Server Error');
  }
});

// @route   PUT /api/users/:id/role
// @desc    Update a user's role
// @access  Private (Admin only)
router.put('/:id/role', authorize('admin'), async (req, res) => {
  const { role } = req.body;
  if (!['user', 'technician', 'admin', 'employee', 'intern'].includes(role)) {
    return res.status(400).json({ msg: 'Invalid role specified.' });
  }
  try {
    const userToUpdate = await User.findById(req.params.id);
    if (!userToUpdate) return res.status(404).json({ msg: 'User not found.' });
    if (userToUpdate._id.toString() === req.user.id && role !== 'admin') {
      return res.status(400).json({ msg: 'You cannot demote your own account.' });
    }
    const updatedUser = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-password');
    req.io?.emit('userUpdated', updatedUser);
    res.json(updatedUser);
  } catch (err) {
    console.error('PUT /api/users/:id/role error:', err);
    res.status(500).send('Server Error');
  }
});

// @route   PUT /api/users/:id
// @desc    Update full user info
// @access  Private (Admin only)
router.put('/:id', authorize('admin'), async (req, res) => {
  const { name, email, seatNumber, employeeId, role, password, domain } = req.body;
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ msg: 'User not found' });

    if (email && email !== user.email) {
      const existingEmail = await User.findOne({ email });
      if (existingEmail) return res.status(400).json({ msg: 'User with this email already exists.' });
    }
    if (employeeId && employeeId !== user.employeeId) {
      const existingEmpId = await User.findOne({ employeeId });
      if (existingEmpId) return res.status(400).json({ msg: 'User with this Employee ID already exists.' });
    }

    const updatedFields = { name, email, seatNumber, employeeId, role, domain };
    if (password && password.trim().length > 0) {
      const salt = await bcrypt.genSalt(10);
      updatedFields.password = await bcrypt.hash(password, salt);
    }

    const updatedUser = await User.findByIdAndUpdate(req.params.id, updatedFields, { new: true }).select('-password');
    req.io?.emit('userUpdated', updatedUser);
    res.json(updatedUser);
  } catch (err) {
    console.error('PUT /api/users/:id error:', err);
    res.status(500).send('Server Error');
  }
});

// @route   GET /api/users/allocations
// @desc    Get all allocations (for user management context)
// @access  Private (Admin only)
router.get('/allocations', authorize('admin'), async (req, res) => {
  try {
    const allocations = await Allocation.find();
    res.json(allocations);
  } catch (err) {
    console.error('GET /api/users/allocations error:', err);
    res.status(500).send('Server Error');
  }
});

// @route   GET /api/users/my-assets
// @desc    Get assets assigned to the logged-in user
// @access  Private (All authenticated users)
router.get('/my-assets', async (req, res) => {
  try {
    const userAllocation = await Allocation.findOne({ user: req.user.id });
    res.json({
      profile: req.user,
      assets: userAllocation || {}
    });
  } catch (err) {
    console.error('GET /api/users/my-assets error:', err);
    res.status(500).send('Server Error');
  }
});

module.exports = router;
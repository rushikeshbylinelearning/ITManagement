const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const XLSX = require('xlsx');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const User = require('../models/User');
const ITSystem = require('../models/ITSystem');
const InventoryItem = require('../models/InventoryItem');
const Allocation = require('../models/Allocation');
const SystemAllocationHistory = require('../models/SystemAllocationHistory');
const SystemAuditEvent = require('../models/SystemAuditEvent');
const { generateToken } = require('../middleware');
const { errorHandler } = require('../utils');
const qrCodeService = require('../services/qrCodeService');

async function run() {
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const referenceCode = `VERIFY-${suffix}`.toUpperCase();
  const adminEmail = `verify-admin-${suffix}@example.test`;
  const itemCode = `VERIFY-ITEM-${suffix}`.toUpperCase();
  const secondItemCode = `VERIFY-ITEM-2-${suffix}`.toUpperCase();
  const workbookPath = path.join(os.tmpdir(), `allocation-verify-${suffix}.xlsx`);
  let server;

  try {
    await mongoose.connect(process.env.MONGO_URI);

    const admin = await User.create({
      name: 'Import Verification Admin',
      email: adminEmail,
      password: `Admin-${suffix}`,
      role: 'admin',
      isActive: true,
    });
    await InventoryItem.create({
      itemCode,
      name: 'Mapped Verification Inventory Item',
      category: 'Other',
      quantity: 1,
      minStockLevel: 0,
    });
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet([
      {
        'Reference Code': referenceCode,
        'User Name': 'Imported Verification User',
        Department: 'Verification',
        'Item Code': itemCode,
        'System Name': 'Verification Workstation',
        Processor: 'Verification CPU',
        RAM: '32 GB',
        Storage: '1 TB SSD',
      },
      {
        'Reference Code': `${referenceCode}-OTHER`,
        'User Name': 'Already Assigned Verification User',
        Department: 'Verification',
        'Item Code': itemCode,
      },
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Allocations');
    XLSX.writeFile(workbook, workbookPath);

    const app = express();
    app.use(express.json());
    app.use('/api/auth', require('../routes/auth'));
    app.use('/api/allocations', require('../routes/allocations'));
    app.use('/api/inventory', require('../routes/inventory'));
    app.use('/api/systems', require('../routes/systems'));
    app.use(errorHandler);

    server = await new Promise((resolve) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    const token = generateToken(admin._id);

    const upload = async () => {
      const formData = new FormData();
      formData.append(
        'file',
        new Blob([fs.readFileSync(workbookPath)], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        path.basename(workbookPath)
      );
      const response = await fetch(`${baseUrl}/allocations/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      return { status: response.status, body: await response.json() };
    };

    const firstImport = await upload();
    if (
      firstImport.status !== 200 ||
      firstImport.body.result?.usersCreated !== 1 ||
      firstImport.body.result?.allocationsCreated !== 1 ||
      firstImport.body.result?.systemsCreated !== 1 ||
      firstImport.body.result?.errors?.length !== 1
    ) {
      throw new Error(`First import failed: ${JSON.stringify(firstImport)}`);
    }

    const duplicateImport = await upload();
    if (
      duplicateImport.status !== 200 ||
      duplicateImport.body.result?.allocationsCreated !== 0 ||
      duplicateImport.body.result?.skipped?.length !== 1 ||
      duplicateImport.body.result?.errors?.length !== 1
    ) {
      throw new Error(`Duplicate protection failed: ${JSON.stringify(duplicateImport)}`);
    }

    const importedUser = await User.findOne({ referenceCode }).select('+password');
    const changedPassword = `Changed-${suffix}`;
    importedUser.password = changedPassword;
    await importedUser.save();

    const secondWorksheet = XLSX.utils.json_to_sheet([
      {
        'Reference Code': referenceCode,
        'User Name': 'Imported Verification User',
        Department: 'Updated Verification',
        'Item Code': secondItemCode,
        'System Name': 'Second Verification Workstation',
      },
    ]);
    const secondWorkbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(secondWorkbook, secondWorksheet, 'Allocations');
    XLSX.writeFile(secondWorkbook, workbookPath);
    const existingUserImport = await upload();
    if (
      existingUserImport.status !== 200 ||
      existingUserImport.body.result?.usersCreated !== 0 ||
      existingUserImport.body.result?.allocationsCreated !== 1
    ) {
      throw new Error(
        `Existing-user import failed: ${JSON.stringify(existingUserImport)}`
      );
    }

    const loginResponse = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: referenceCode, password: changedPassword }),
    });
    const loginBody = await loginResponse.json();
    if (loginResponse.status !== 200 || loginBody.user?.referenceCode !== referenceCode) {
      throw new Error(`Reference Code login failed: ${JSON.stringify(loginBody)}`);
    }

    const systemsResponse = await fetch(
      `${baseUrl}/systems?search=${encodeURIComponent(itemCode)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const systemsBody = await systemsResponse.json();
    const importedSystem = systemsBody.systems?.[0];
    if (
      systemsResponse.status !== 200 ||
      importedSystem?.assignedTo?.referenceCode !== referenceCode ||
      !importedSystem?.qrCode ||
      !importedSystem?.qrCodeData ||
      importedSystem?.specifications?.processor !== 'Verification CPU'
    ) {
      throw new Error(`System details or QR mapping failed: ${JSON.stringify(systemsBody)}`);
    }

    const secondSystem = await ITSystem.findOne({ externalDeviceId: secondItemCode });
    if (!secondSystem?.qrCodeData || secondSystem.qrCodeData === importedSystem.qrCodeData) {
      throw new Error('System QR codes are missing or not unique');
    }

    const inventoryResponse = await fetch(
      `${baseUrl}/inventory?search=${encodeURIComponent(itemCode)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const inventoryBody = await inventoryResponse.json();
    if (
      inventoryResponse.status !== 200 ||
      inventoryBody.items?.[0]?.assignment?.allocatedTo?.referenceCode !== referenceCode
    ) {
      throw new Error(
        `Inventory-to-system assignment mapping failed: ${JSON.stringify(inventoryBody)}`
      );
    }

    console.log({
      import: 'passed',
      duplicateProtection: 'passed',
      referenceCodeLogin: 'passed',
      existingPasswordPreserved: 'passed',
      alreadyAssignedRowsRejected: 'passed',
      systemDetails: 'passed',
      uniqueSystemQR: 'passed',
      inventoryAssignmentMapping: 'passed',
    });
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await Allocation.deleteMany({ importSource: path.basename(workbookPath) });
    const systems = await ITSystem.find({
      importSource: path.basename(workbookPath),
    }).lean();
    for (const system of systems) {
      if (system.qrCode) await qrCodeService.deleteQRCode(system.qrCode);
    }
    const systemIds = systems.map((system) => system._id);
    await SystemAllocationHistory.deleteMany({ system: { $in: systemIds } });
    await SystemAuditEvent.deleteMany({ system: { $in: systemIds } });
    await ITSystem.deleteMany({ _id: { $in: systemIds } });
    await InventoryItem.deleteMany({ itemCode });
    const testUser = await User.findOne({ referenceCode }).lean();
    if (testUser) await Allocation.deleteMany({ allocatedTo: testUser._id });
    await User.deleteMany({
      $or: [
        { email: adminEmail },
        { referenceCode: { $regex: `^${referenceCode}` } },
      ],
    });
    fs.promises.unlink(workbookPath).catch(() => {});
    await mongoose.connection.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

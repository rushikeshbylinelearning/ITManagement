const ITSystem = require('../models/ITSystem');
const Allocation = require('../models/Allocation');
const InventoryItem = require('../models/InventoryItem');
const User = require('../models/User');
const { allocationToSystemPayload } = require('../scripts/migrateSystems');
const { getNextSystemId } = require('./systemIdService');
const { generateQrForSystem } = require('./qrCodeService');
const systemAudit = require('./systemAuditService');

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function resolveAssigneeFromAllocation(allocation) {
    const userId = allocation.user?._id || allocation.user || null;
    if (!userId) {
        return { assignedTo: null, status: 'Available' };
    }
    return { assignedTo: userId, status: 'Assigned' };
}

function normalizeSystemIdCandidates(raw) {
    const t = String(raw || '').trim();
    if (!t) return [];
    const candidates = [t];
    if (/^\d+$/.test(t)) candidates.push(`BYL-System-${t}`);
    return [...new Set(candidates)];
}

async function findBySystemIdHint(systemIdHint) {
    const candidates = normalizeSystemIdCandidates(systemIdHint);
    for (const id of candidates) {
        const system = await ITSystem.findOne({
            systemId: { $regex: new RegExp(`^${escapeRegex(id)}$`, 'i') },
        });
        if (system) return system;
    }
    return null;
}

function scoreSystemForAllocation(system, allocation) {
    const userId = String(allocation.user?._id || allocation.user || '');
    let score = 0;
    if (system.allocation && String(system.allocation) === String(allocation._id)) score += 100;
    if (system.assignedTo && String(system.assignedTo) === userId) score += 50;
    if (system.status === 'Assigned' && system.assignedTo) score += 20;
    if (system.primarySerialNumber) score += 5;
    if (!system.allocation && !system.assignedTo) score -= 50;
    return score;
}

async function findSystemForAllocation(allocation, systemIdHint) {
    let system = await ITSystem.findOne({ allocation: allocation._id });
    if (system) return system;

    const userId = allocation.user?._id || allocation.user;
    if (!userId) return null;

    if (systemIdHint) {
        system = await findBySystemIdHint(systemIdHint);
        if (system) {
            const linkedAlloc = system.allocation ? String(system.allocation) : null;
            if (!linkedAlloc || linkedAlloc === String(allocation._id)) {
                return system;
            }
        }
    }

    const systemsForUser = await ITSystem.find({
        $or: [{ assignedTo: userId }, { allocation: allocation._id }],
    });

    if (systemsForUser.length > 0) {
        return systemsForUser.sort(
            (a, b) => scoreSystemForAllocation(b, allocation) - scoreSystemForAllocation(a, allocation)
        )[0];
    }

    return null;
}

async function createSystemFromAllocation(allocation, req, auditMeta = {}) {
    const userId = allocation.user?._id || allocation.user;
    if (!userId) return null;

    const basePayload = allocationToSystemPayload(allocation);
    const assignee = resolveAssigneeFromAllocation(allocation);
    const systemId = await getNextSystemId();
    const system = new ITSystem({
        ...basePayload,
        ...assignee,
        systemId,
        allocation: allocation._id,
        createdBy: req?.user?._id || req?.user?.id || null,
    });

    const qr = await generateQrForSystem(system);
    system.qrCode = {
        filePath: qr.filePath,
        detailUrl: qr.detailUrl,
        generatedAt: qr.generatedAt,
    };
    await system.save();

    if (req) {
        await systemAudit.logSystemCreated(system, req, {
            source: 'allocation_sync',
            employeeId: allocation.employeeId,
            employeeName: allocation.employeeName,
            ...auditMeta,
        });
        if (system.assignedTo) {
            const user = await User.findById(system.assignedTo);
            await systemAudit.logAssignmentChange(system, req, {
                newUser: user,
                action: 'assign',
            });
        }
    }

    return system;
}

function applyAllocationPayloadToSystem(system, allocation) {
    const basePayload = allocationToSystemPayload(allocation);
    const assignee = resolveAssigneeFromAllocation(allocation);
    const prevStatus = system.status;
    const prevAssignee = system.assignedTo?.toString();

    system.specifications = basePayload.specifications;
    system.peripherals = basePayload.peripherals;
    system.primarySerialNumber = basePayload.primarySerialNumber;
    system.assetType = basePayload.assetType;
    system.assignedTo = assignee.assignedTo;
    system.status = assignee.status;
    system.seatNo = basePayload.seatNo;
    system.department = basePayload.department;
    system.allocation = allocation._id;
    system.remark = basePayload.remark || system.remark;
    if (basePayload.assignmentStartDate && !system.assignmentStartDate) {
        system.assignmentStartDate = basePayload.assignmentStartDate;
    }

    return { prevStatus, prevAssignee };
}

/**
 * Fixes systems marked Assigned without a valid assignee (stale sync / migration).
 */
async function reconcileOrphanAssignedSystems() {
    const orphans = await ITSystem.find({
        status: 'Assigned',
        $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }],
    });

    const invalidAssignee = await ITSystem.find({ status: 'Assigned', assignedTo: { $ne: null } }).select('assignedTo');
    let brokenAssignee = 0;
    for (const sys of invalidAssignee) {
        const user = await User.findById(sys.assignedTo);
        if (!user) {
            sys.assignedTo = null;
            sys.status = 'Available';
            sys.allocation = undefined;
            await sys.save();
            brokenAssignee += 1;
        }
    }

    if (orphans.length > 0) {
        await ITSystem.updateMany(
            {
                status: 'Assigned',
                $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }],
            },
            { $set: { status: 'Available' }, $unset: { allocation: '' } }
        );
    }

    return { orphansFixed: orphans.length + brokenAssignee };
}

const ALLOCATION_MERGE_KEYS = [
    'seatNo', 'monitorMake', 'monitorSerialNo', 'monitorMake2', 'monitorSerialNo2',
    'keyboardMake', 'kbSerialNo', 'mouseMake', 'mouseSerialNo', 'upsMake', 'upsSerialNo',
    'cpuBox', 'cpuSerialNo', 'processor', 'gpu', 'ram', 'hdd', 'penTabMake', 'penTabSn',
    'headphoneMake', 'headphoneSn', 'laptopMake', 'laptopSerialNo', 'remark', 'role',
];

function mergeAllocationData(target, source) {
    for (const key of ALLOCATION_MERGE_KEYS) {
        const srcVal = source[key];
        const tgtVal = target[key];
        if ((!tgtVal || !String(tgtVal).trim()) && srcVal && String(srcVal).trim()) {
            target[key] = srcVal;
        }
    }
}

function pickCanonicalUser(users) {
    return [...users].sort((a, b) => {
        const aImp = /^IMP-/i.test(a.employeeId) ? 1 : 0;
        const bImp = /^IMP-/i.test(b.employeeId) ? 1 : 0;
        if (aImp !== bImp) return aImp - bImp;
        const aImport = /@import\./i.test(a.email) ? 1 : 0;
        const bImport = /@import\./i.test(b.email) ? 1 : 0;
        if (aImport !== bImport) return aImport - bImport;
        return a.createdAt - b.createdAt;
    })[0];
}

/**
 * Merges duplicate users (same name), duplicate allocations, and duplicate IT systems per employee.
 */
async function deduplicateDuplicateEmployeeRecords() {
    const result = {
        usersMerged: 0,
        allocationsRemoved: 0,
        systemsRemoved: 0,
        namesFixed: [],
    };

    const users = await User.find().lean();
    const byName = new Map();
    for (const u of users) {
        const key = String(u.name || '').trim().toLowerCase();
        if (!key) continue;
        if (!byName.has(key)) byName.set(key, []);
        byName.get(key).push(u);
    }

    for (const [, group] of byName) {
        if (group.length <= 1) continue;

        const canonical = pickCanonicalUser(group);
        const duplicates = group.filter((u) => String(u._id) !== String(canonical._id));

        for (const dup of duplicates) {
            const [dupAlloc, canonAlloc] = await Promise.all([
                Allocation.findOne({ user: dup._id }),
                Allocation.findOne({ user: canonical._id }),
            ]);

            if (dupAlloc && canonAlloc) {
                mergeAllocationData(canonAlloc, dupAlloc.toObject());
                await canonAlloc.save();
                await unlinkSystemOnAllocationDelete(dupAlloc);
                await Allocation.findByIdAndDelete(dupAlloc._id);
                result.allocationsRemoved += 1;
            } else if (dupAlloc && !canonAlloc) {
                dupAlloc.user = canonical._id;
                dupAlloc.employeeId = canonical.employeeId;
                dupAlloc.employeeName = canonical.name;
                await dupAlloc.save();
            }

            await ITSystem.updateMany({ assignedTo: dup._id }, { $set: { assignedTo: canonical._id } });
            await InventoryItem.updateMany({ assignedTo: dup._id }, { $set: { assignedTo: canonical._id } });
            await User.findByIdAndDelete(dup._id);
            result.usersMerged += 1;
        }

        result.namesFixed.push(canonical.name);
    }

    const allocations = await Allocation.find();
    for (const alloc of allocations) {
        const userId = alloc.user?._id || alloc.user;
        if (!userId) continue;

        const systems = await ITSystem.find({
            $or: [{ allocation: alloc._id }, { assignedTo: userId }],
        });

        if (systems.length <= 1) {
            const only = systems[0];
            if (only) {
                applyAllocationPayloadToSystem(only, alloc);
                await only.save();
            }
            continue;
        }

        const ranked = systems
            .map((s) => ({ system: s, score: scoreSystemForAllocation(s, alloc) }))
            .sort((a, b) => b.score - a.score);

        const keeper = ranked[0].system;
        applyAllocationPayloadToSystem(keeper, alloc);
        await keeper.save();

        for (let i = 1; i < ranked.length; i++) {
            await ITSystem.findByIdAndDelete(ranked[i].system._id);
            result.systemsRemoved += 1;
        }
    }

    return result;
}

/**
 * Keeps IT Systems in sync with allocation records (create if missing, update if linked).
 */
async function syncOrCreateSystemFromAllocation(allocation, req, options = {}) {
    const { systemIdHint, skipCreate } = options;
    const userId = allocation.user?._id || allocation.user;
    if (!userId) return null;

    let system = await findSystemForAllocation(allocation, systemIdHint);

    if (!system) {
        if (skipCreate) return null;
        return createSystemFromAllocation(allocation, req, { systemIdHint, created: true });
    }

    const { prevStatus, prevAssignee } = applyAllocationPayloadToSystem(system, allocation);
    await system.save();

    if (req && prevAssignee !== String(system.assignedTo || '')) {
        const [prevUser, newUser] = await Promise.all([
            prevAssignee ? User.findById(prevAssignee) : null,
            system.assignedTo ? User.findById(system.assignedTo) : null,
        ]);
        let action = 'assign';
        if (prevAssignee && system.assignedTo) action = 'reassign';
        else if (!system.assignedTo) action = 'unassign';
        await systemAudit.logAssignmentChange(system, req, { previousUser: prevUser, newUser, action });
    }

    if (req && prevStatus !== system.status) {
        await systemAudit.logStatusChange(system, req, {
            fromStatus: prevStatus,
            toStatus: system.status,
            reason: 'Synced from allocation update',
        });
    }

    return system;
}

async function unlinkSystemOnAllocationDelete(allocation) {
    const systems = await ITSystem.find({ allocation: allocation._id });
    await Promise.all(
        systems.map(async (system) => {
            system.allocation = undefined;
            system.assignedTo = null;
            system.status = 'Available';
            await system.save();
        })
    );
    return systems.length;
}

module.exports = {
    syncOrCreateSystemFromAllocation,
    syncLinkedSystemFromAllocation: syncOrCreateSystemFromAllocation,
    unlinkSystemOnAllocationDelete,
    reconcileOrphanAssignedSystems,
    deduplicateDuplicateEmployeeRecords,
    resolveAssigneeFromAllocation,
};

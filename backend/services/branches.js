const mongoose = require('mongoose');
const { Branch, Business, LoyaltyAccount, Redemption, Transaction, User } = require('../models');
const { AppError } = require('../middleware/errors');

const MAIN_BRANCH = 'Main branch';

// Only accept a real ObjectId string (blocks {"$gt": ""} and other operator objects)
function branchObjectId(value) {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value)) throw new AppError(400, 'A valid branch id is required');
  return new mongoose.Types.ObjectId(value);
}

function checkBranchName(value) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 60) throw new AppError(400, 'Enter a branch name (up to 60 characters), such as Kandy or Colombo 03.');
  return name;
}

function checkAddress(value) {
  const address = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (address.length > 160) throw new AppError(400, 'Keep the address to 160 characters.');
  return address;
}

const nameKey = (name) => name.toLowerCase();

// The business's first open branch. A business with no branch at all gets its "Main branch" here,
// so recording a sale never fails because a branch is missing.
async function defaultBranch(businessId) {
  const open = await Branch.findOne({ businessId, status: 'active' }).sort({ createdAt: 1 });
  if (open) return open;
  if (await Branch.exists({ businessId })) return null; // every branch switched off
  try {
    return await Branch.create({ businessId, name: MAIN_BRANCH, nameKey: nameKey(MAIN_BRANCH) });
  } catch (err) {
    if (err.code === 11000) return Branch.findOne({ businessId, nameKey: nameKey(MAIN_BRANCH) });
    throw err;
  }
}

/**
 * The branch a sale, redemption or new member is recorded at.
 *  - Cashier: ALWAYS their own branch, from their user record. Anything in the request is ignored,
 *    so a cashier cannot record sales against another branch.
 *  - Owner: belongs to the whole business, so they may pick a branch (checked to be one of THEIR
 *    business's open branches). Without a pick, the first open branch is used.
 */
async function workingBranch(req, requested) {
  if (req.user.role === 'cashier') {
    const branch = req.user.branchId ? await Branch.findOne({ _id: req.user.branchId, businessId: req.businessId }) : null;
    if (!branch) throw new AppError(403, 'You are not assigned to a branch yet. Ask the owner to add you to one in Settings, Team.', 'NO_BRANCH');
    if (branch.status !== 'active') throw new AppError(403, `${branch.name} is switched off. Ask the owner to move you to an open branch.`, 'BRANCH_INACTIVE');
    return branch;
  }
  if (requested !== undefined && requested !== null && requested !== '') {
    const branch = await Branch.findOne({ _id: branchObjectId(requested), businessId: req.businessId });
    if (!branch) throw new AppError(404, 'Branch not found');
    if (branch.status !== 'active') throw new AppError(400, `${branch.name} is switched off. Pick an open branch.`, 'BRANCH_INACTIVE');
    return branch;
  }
  const branch = await defaultBranch(req.businessId);
  if (!branch) throw new AppError(409, 'Every branch is switched off. Switch one on in Settings, Branches.', 'NO_BRANCH');
  return branch;
}

/**
 * Which branch a REPORT looks at.
 *  - Cashier: their own branch (they work at one branch).
 *  - Owner: every branch (null), or one branch they pick, after checking it belongs to their business.
 *    Switched-off branches can still be picked: their history stays readable.
 */
async function reportBranch(req, requested) {
  if (req.user.role === 'cashier') return req.user.branchId || null;
  if (requested === undefined || requested === null || requested === '' || requested === 'all') return null;
  const branch = await Branch.findOne({ _id: branchObjectId(String(requested)), businessId: req.businessId }).select('_id');
  if (!branch) throw new AppError(404, 'Branch not found');
  return branch._id;
}

// Plan limit: how many OPEN branches the shop may have (Free 1, Premium 3).
// A shop that drops to Free keeps the branches it has; it just cannot open more.
async function assertBranchRoom(businessId, limits) {
  const open = await Branch.countDocuments({ businessId, status: 'active' });
  if (open >= limits.branches) {
    const upgrade = limits.branches < 3 ? ' Upgrade to Premium for up to 3.' : '';
    throw new AppError(403, `Your plan allows ${limits.branches} open ${limits.branches === 1 ? 'branch' : 'branches'}.${upgrade}`, 'PLAN_LIMIT');
  }
}

/**
 * One-off update for data created before branches existed (runs at start-up, a no-op afterwards):
 *  1. every business without a branch gets a "Main branch"
 *  2. cashiers, purchases, counter redemptions and members with no branch are put in that business's first branch
 * Rewards redeemed on the phone and not yet handed over keep no branch until staff confirm them.
 */
async function migrateToBranches() {
  const withBranch = await Branch.distinct('businessId');
  const missing = await Business.find({ _id: { $nin: withBranch } }).select('_id');
  for (const b of missing) await defaultBranch(b._id);

  const needs = new Set(
    (
      await Promise.all([
        User.distinct('businessId', { role: 'cashier', branchId: null }),
        Transaction.distinct('businessId', { branchId: null }),
        Redemption.distinct('businessId', { branchId: null, collectedAt: { $ne: null } }),
        LoyaltyAccount.distinct('businessId', { joinedBranchId: null }),
      ])
    )
      .flat()
      .filter(Boolean)
      .map(String)
  );

  const moved = { businesses: missing.length, cashiers: 0, purchases: 0, redemptions: 0, members: 0 };
  for (const id of needs) {
    const businessId = new mongoose.Types.ObjectId(id);
    const main = await Branch.findOne({ businessId }).sort({ createdAt: 1 });
    if (!main) continue; // business was deleted meanwhile
    const [u, t, r, a] = await Promise.all([
      User.updateMany({ businessId, role: 'cashier', branchId: null }, { $set: { branchId: main._id } }),
      Transaction.updateMany({ businessId, branchId: null }, { $set: { branchId: main._id } }),
      Redemption.updateMany({ businessId, branchId: null, collectedAt: { $ne: null } }, { $set: { branchId: main._id } }),
      LoyaltyAccount.updateMany({ businessId, joinedBranchId: null }, { $set: { joinedBranchId: main._id } }),
    ]);
    moved.cashiers += u.modifiedCount;
    moved.purchases += t.modifiedCount;
    moved.redemptions += r.modifiedCount;
    moved.members += a.modifiedCount;
  }
  return moved;
}

module.exports = {
  MAIN_BRANCH,
  branchObjectId,
  checkBranchName,
  checkAddress,
  nameKey,
  defaultBranch,
  workingBranch,
  reportBranch,
  assertBranchRoom,
  migrateToBranches,
};

const express = require('express');
const { Branch, LoyaltyAccount, Redemption, Transaction, User } = require('../models');
const { requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errors');
const { getEntitlement } = require('../services/entitlement');
const { assertBranchRoom, branchObjectId, checkAddress, checkBranchName, nameKey } = require('../services/branches');

const router = express.Router();

// Every branch read or changed here belongs to req.businessId (from the login), so another shop's
// branch id is simply "not found".
async function loadBranch(req) {
  const branch = await Branch.findOne({ _id: branchObjectId(req.params.id), businessId: req.businessId });
  if (!branch) throw new AppError(404, 'Branch not found');
  return branch;
}

function duplicateName(err, name) {
  if (err.code === 11000) throw new AppError(409, `You already have a branch called ${name}.`, 'BRANCH_EXISTS');
  throw err;
}

// Staff: the branches of their business, open ones first. Owners also get each branch's team and
// whether it has history (a branch with history can be switched off but not deleted).
router.get('/', async (req, res) => {
  const owner = req.user.role === 'owner';
  const branches = await Branch.find({ businessId: req.businessId, ...(owner ? {} : { status: 'active' }) }).sort({ createdAt: 1 }).lean();
  const { limits } = await getEntitlement(req.businessId);
  if (!owner) return res.json({ branches, limit: limits.branches });

  const ids = branches.map((b) => b._id);
  const [cashiers, sales, handed] = await Promise.all([
    User.aggregate([{ $match: { businessId: req.businessId, role: 'cashier', branchId: { $in: ids } } }, { $group: { _id: '$branchId', names: { $push: '$name' } } }]),
    Transaction.aggregate([{ $match: { businessId: req.businessId, branchId: { $in: ids } } }, { $group: { _id: '$branchId', n: { $sum: 1 } } }]),
    Redemption.aggregate([{ $match: { businessId: req.businessId, branchId: { $in: ids } } }, { $group: { _id: '$branchId', n: { $sum: 1 } } }]),
  ]);
  const by = (rows, f) => new Map(rows.map((r) => [String(r._id), f(r)]));
  const team = by(cashiers, (r) => r.names);
  const tx = by(sales, (r) => r.n);
  const rd = by(handed, (r) => r.n);
  res.json({
    limit: limits.branches,
    open: branches.filter((b) => b.status === 'active').length,
    branches: branches.map((b) => {
      const id = String(b._id);
      return { ...b, cashiers: team.get(id) || [], purchases: tx.get(id) || 0, redemptions: rd.get(id) || 0, hasHistory: Boolean(tx.get(id) || rd.get(id)) };
    }),
  });
});

// Owner opens a branch. Body: { name, address? }. Plan limit: Free 1 open branch, Premium 3.
router.post('/', requireRole('owner'), async (req, res) => {
  const name = checkBranchName(req.body?.name);
  const address = checkAddress(req.body?.address);
  const { limits } = await getEntitlement(req.businessId);
  await assertBranchRoom(req.businessId, limits);
  const branch = await Branch.create({ businessId: req.businessId, name, nameKey: nameKey(name), address }).catch((e) => duplicateName(e, name));
  res.status(201).json({ branch });
});

// Owner renames a branch, changes its address, or switches it off / on. Body: { name?, address?, status? }
router.patch('/:id', requireRole('owner'), async (req, res) => {
  const branch = await loadBranch(req);
  if (req.body?.name !== undefined) {
    branch.name = checkBranchName(req.body.name);
    branch.nameKey = nameKey(branch.name);
  }
  if (req.body?.address !== undefined) branch.address = checkAddress(req.body.address);

  const status = req.body?.status;
  if (status !== undefined && status !== branch.status) {
    if (!['active', 'inactive'].includes(status)) throw new AppError(400, 'status must be "active" or "inactive"');
    if (status === 'active') {
      const { limits } = await getEntitlement(req.businessId);
      await assertBranchRoom(req.businessId, limits);
    } else {
      const others = await Branch.countDocuments({ businessId: req.businessId, status: 'active', _id: { $ne: branch._id } });
      if (!others) throw new AppError(409, 'Keep at least one branch open: sales are recorded at a branch.', 'LAST_BRANCH');
      const team = await User.find({ businessId: req.businessId, role: 'cashier', branchId: branch._id }).select('name');
      if (team.length) {
        const names = team.map((u) => u.name).join(', ');
        throw new AppError(409, `Move ${names} to another branch first, in Team.`, 'BRANCH_HAS_CASHIERS');
      }
    }
    branch.status = status;
  }
  await branch.save().catch((e) => duplicateName(e, branch.name));
  res.json({ branch });
});

// Owner deletes a branch that was never used. A branch with sales or redemptions keeps its history:
// it can only be switched off. Members who signed up there stay members of the business.
router.delete('/:id', requireRole('owner'), async (req, res) => {
  const branch = await loadBranch(req);
  const scope = { businessId: req.businessId, branchId: branch._id };
  const [sales, handed, cashiers, others] = await Promise.all([
    Transaction.exists(scope),
    Redemption.exists(scope),
    User.exists({ ...scope, role: 'cashier' }),
    Branch.countDocuments({ businessId: req.businessId, _id: { $ne: branch._id }, status: 'active' }),
  ]);
  if (sales || handed) throw new AppError(409, `${branch.name} has sales history, so it can be switched off but not deleted.`, 'BRANCH_HAS_HISTORY');
  if (cashiers) throw new AppError(409, `Move the cashiers at ${branch.name} to another branch first.`, 'BRANCH_HAS_CASHIERS');
  if (!others) throw new AppError(409, 'Keep at least one open branch.', 'LAST_BRANCH');
  const main = await Branch.findOne({ businessId: req.businessId, _id: { $ne: branch._id }, status: 'active' }).sort({ createdAt: 1 });
  await LoyaltyAccount.updateMany({ businessId: req.businessId, joinedBranchId: branch._id }, { $set: { joinedBranchId: main._id } });
  await branch.deleteOne();
  res.json({ deleted: true, name: branch.name });
});

module.exports = router;

const mongoose = require('mongoose');
const { Branch } = require('../models');
const br = require('../services/branches');

const id = () => new mongoose.Types.ObjectId();
const businessId = id();
const kandy = { _id: id(), businessId, name: 'Kandy', status: 'active' };
const galle = { _id: id(), businessId, name: 'Galle', status: 'active' };
const closed = { _id: id(), businessId, name: 'Matale', status: 'inactive' };
const all = [kandy, galle, closed];

// Branch.findOne stand-in: finds by _id AND businessId, like the real tenant-scoped query
function fakeFindOne(query) {
  const found = all.find((b) => String(b._id) === String(query._id) && String(b.businessId) === String(query.businessId)) || null;
  const result = Promise.resolve(found);
  result.select = () => result;
  result.sort = () => Promise.resolve(all.find((b) => b.status === 'active'));
  return result;
}

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(Branch, 'findOne').mockImplementation(fakeFindOne);
  jest.spyOn(Branch, 'exists').mockResolvedValue(true);
});

describe('Branch names', () => {
  test('tidies spaces and limits length', () => {
    expect(br.checkBranchName('  Kandy   City ')).toBe('Kandy City');
    expect(() => br.checkBranchName('')).toThrow();
    expect(() => br.checkBranchName('x'.repeat(61))).toThrow();
    expect(br.checkAddress(' 12, Main St ')).toBe('12, Main St');
  });
});

describe('Which branch a sale is recorded at', () => {
  test('a cashier always gets their OWN branch, whatever the request says', async () => {
    const req = { user: { role: 'cashier', branchId: kandy._id }, businessId };
    const branch = await br.workingBranch(req, String(galle._id));
    expect(branch.name).toBe('Kandy');
  });
  test('a cashier with no branch, or a switched-off one, cannot record', async () => {
    await expect(br.workingBranch({ user: { role: 'cashier', branchId: null }, businessId }, undefined)).rejects.toMatchObject({ status: 403, code: 'NO_BRANCH' });
    await expect(br.workingBranch({ user: { role: 'cashier', branchId: closed._id }, businessId }, undefined)).rejects.toMatchObject({ status: 403, code: 'BRANCH_INACTIVE' });
  });
  test('an owner may pick one of their open branches', async () => {
    const branch = await br.workingBranch({ user: { role: 'owner' }, businessId }, String(galle._id));
    expect(branch.name).toBe('Galle');
  });
  test("an owner cannot pick another business's branch, a closed one, or an operator object", async () => {
    const other = { user: { role: 'owner' }, businessId: id() };
    await expect(br.workingBranch(other, String(kandy._id))).rejects.toMatchObject({ status: 404 });
    await expect(br.workingBranch({ user: { role: 'owner' }, businessId }, String(closed._id))).rejects.toMatchObject({ code: 'BRANCH_INACTIVE' });
    await expect(br.workingBranch({ user: { role: 'owner' }, businessId }, { $gt: '' })).rejects.toMatchObject({ status: 400 });
  });
  test('an owner who picks nothing records at the first open branch', async () => {
    const branch = await br.workingBranch({ user: { role: 'owner' }, businessId }, undefined);
    expect(branch.name).toBe('Kandy');
  });
});

describe('Which branch a report looks at', () => {
  test('cashier: their own; owner: all, or a branch of their business', async () => {
    expect(await br.reportBranch({ user: { role: 'cashier', branchId: kandy._id }, businessId }, String(galle._id))).toBe(kandy._id);
    expect(await br.reportBranch({ user: { role: 'owner' }, businessId }, 'all')).toBeNull();
    expect(String(await br.reportBranch({ user: { role: 'owner' }, businessId }, String(closed._id)))).toBe(String(closed._id));
    await expect(br.reportBranch({ user: { role: 'owner' }, businessId: id() }, String(kandy._id))).rejects.toMatchObject({ status: 404 });
  });
});

describe('Plan limit on open branches', () => {
  test('Free: 1 open branch. Premium: 3', async () => {
    jest.spyOn(Branch, 'countDocuments').mockResolvedValue(1);
    await expect(br.assertBranchRoom(businessId, { branches: 1 })).rejects.toMatchObject({ status: 403, code: 'PLAN_LIMIT' });
    await expect(br.assertBranchRoom(businessId, { branches: 3 })).resolves.toBeUndefined();
    Branch.countDocuments.mockResolvedValue(3);
    await expect(br.assertBranchRoom(businessId, { branches: 3 })).rejects.toMatchObject({ code: 'PLAN_LIMIT' });
  });
});

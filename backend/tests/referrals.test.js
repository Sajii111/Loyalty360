const mongoose = require('mongoose');
const { Customer, LoyaltyAccount, PointBonus } = require('../models');
const r = require('../services/referrals');

const id = () => new mongoose.Types.ObjectId();
const q = (value) => {
  // a stand-in for a Mongoose query: awaitable, with .session() / .select() / .populate()
  const p = Promise.resolve(value);
  p.session = () => p;
  p.select = () => p;
  p.populate = () => p;
  return p;
};

beforeEach(() => jest.restoreAllMocks());

describe('Referral settings from the owner', () => {
  test('whole numbers in range', () => {
    expect(r.validateReferralSettings({ enabled: true, referrerPoints: '50', friendPoints: 0, maxPerMember: 10 })).toEqual({ enabled: true, referrerPoints: 50, friendPoints: 0, maxPerMember: 10 });
    expect(() => r.validateReferralSettings({ referrerPoints: 0 })).toThrow();
    expect(() => r.validateReferralSettings({ friendPoints: -1 })).toThrow();
    expect(() => r.validateReferralSettings({ maxPerMember: 101 })).toThrow();
    expect(() => r.validateReferralSettings({ enabled: 'on' })).toThrow();
  });
  test('the programme runs only when switched on AND on a plan that has it', () => {
    expect(r.programmeOn({ referralProgramme: { enabled: true } }, { referrals: true })).toBe(true);
    expect(r.programmeOn({ referralProgramme: { enabled: true } }, { referrals: false })).toBe(false);
    expect(r.programmeOn({ referralProgramme: { enabled: false } }, { referrals: true })).toBe(false);
  });
});

describe('A referral code typed at sign-up', () => {
  const business = { _id: id(), name: 'Royal Restaurant', referralProgramme: { enabled: true, maxPerMember: 2, referrerPoints: 50, friendPoints: 25 } };
  const premium = { referrals: true };
  const nimali = { _id: id(), customerId: id(), businessId: business._id, referralCode: 'K7Q2MX' };

  test('Free plan or programme off: refused', async () => {
    await expect(r.findReferrerForSignup({ business, limits: { referrals: false }, code: 'K7Q-2MX' })).rejects.toMatchObject({ status: 403, code: 'PREMIUM_REQUIRED' });
    const off = { ...business, referralProgramme: { ...business.referralProgramme, enabled: false } };
    await expect(r.findReferrerForSignup({ business: off, limits: premium, code: 'K7Q-2MX' })).rejects.toMatchObject({ status: 409, code: 'REFERRALS_OFF' });
  });

  test('malformed codes and operator objects never reach the database', async () => {
    const find = jest.spyOn(LoyaltyAccount, 'findOne');
    await expect(r.findReferrerForSignup({ business, limits: premium, code: 'ABC' })).rejects.toMatchObject({ code: 'BAD_REFERRAL_CODE' });
    await expect(r.findReferrerForSignup({ business, limits: premium, code: { $gt: '' } })).rejects.toMatchObject({ code: 'BAD_REFERRAL_CODE' });
    expect(find).not.toHaveBeenCalled();
  });

  test("only THIS shop's codes are searched", async () => {
    const find = jest.spyOn(LoyaltyAccount, 'findOne').mockReturnValue(q(null));
    await expect(r.findReferrerForSignup({ business, limits: premium, code: 'k7q-2mx' })).rejects.toMatchObject({ status: 404, code: 'REFERRAL_NOT_FOUND' });
    expect(find).toHaveBeenCalledWith({ businessId: business._id, referralCode: 'K7Q2MX' });
  });

  test('no referring yourself, and a member at the limit is refused', async () => {
    jest.spyOn(LoyaltyAccount, 'findOne').mockReturnValue(q(nimali));
    jest.spyOn(Customer, 'findById').mockReturnValue(q({ _id: nimali.customerId, name: 'Nimali Perera', phone: '+94770000001' }));
    const count = jest.spyOn(LoyaltyAccount, 'countDocuments').mockResolvedValue(0);
    await expect(r.findReferrerForSignup({ business, limits: premium, code: 'K7Q2MX', phone: '+94770000001' })).rejects.toMatchObject({ code: 'SELF_REFERRAL' });
    count.mockResolvedValue(2);
    await expect(r.findReferrerForSignup({ business, limits: premium, code: 'K7Q2MX', phone: '+94770000009' })).rejects.toMatchObject({ code: 'REFERRAL_LIMIT' });
    count.mockResolvedValue(1);
    const found = await r.findReferrerForSignup({ business, limits: premium, code: 'K7Q2MX', phone: '+94770000009' });
    expect(found.customer.name).toBe('Nimali Perera');
  });
});

describe('Paying the member who invited, on the friend\'s first purchase', () => {
  const businessId = id();
  const friend = { _id: id(), businessId, customerId: id(), referredBy: id(), referralPaidAt: null, referralReward: 50 };

  test('first purchase: marks the link paid, adds the points, writes the one-time bonus', async () => {
    const update = jest.spyOn(LoyaltyAccount, 'findOneAndUpdate')
      .mockResolvedValueOnce({ ...friend, referralPaidAt: new Date() }) // mark paid
      .mockResolvedValueOnce({ _id: friend.referredBy, customerId: id(), availablePoints: 470 }); // referrer +50
    jest.spyOn(PointBonus, 'exists').mockReturnValue(q(null));
    const create = jest.spyOn(PointBonus, 'create').mockResolvedValue([{ _id: 'b1' }]);
    const out = await r.payReferralOnPurchase({ friend, session: 's' });
    expect(out.points).toBe(50);
    expect(update.mock.calls[0][0]).toMatchObject({ _id: friend._id, referralPaidAt: null }); // only while unpaid
    expect(update.mock.calls[1][1]).toEqual({ $inc: { availablePoints: 50, totalEarned: 50 } });
    expect(create.mock.calls[0][0][0]).toMatchObject({ kind: 'referral', key: String(friend._id), points: 50 });
  });

  test('already paid (or a second purchase racing the first): nothing happens', async () => {
    const update = jest.spyOn(LoyaltyAccount, 'findOneAndUpdate').mockResolvedValueOnce(null);
    const create = jest.spyOn(PointBonus, 'create');
    expect(await r.payReferralOnPurchase({ friend, session: 's' })).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    expect(await r.payReferralOnPurchase({ friend: { ...friend, referralPaidAt: new Date() }, session: 's' })).toBeNull();
    expect(await r.payReferralOnPurchase({ friend: { ...friend, referredBy: null }, session: 's' })).toBeNull();
  });

  test('the member who invited them left the shop: link closed, no bonus', async () => {
    jest.spyOn(LoyaltyAccount, 'findOneAndUpdate').mockResolvedValueOnce({ ...friend, referralPaidAt: new Date() }).mockResolvedValueOnce(null);
    jest.spyOn(PointBonus, 'exists').mockReturnValue(q(null));
    const create = jest.spyOn(PointBonus, 'create');
    expect(await r.payReferralOnPurchase({ friend, session: 's' })).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });
});

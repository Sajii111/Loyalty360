jest.mock('../services/messaging', () => ({ notify: jest.fn(async () => ({ status: 'sent' })) }));

const mongoose = require('mongoose');
const { LoyaltyAccount, PointBonus } = require('../models');
const { notify } = require('../services/messaging');
const b = require('../services/birthdays');

describe('Birthday: day and month from a form', () => {
  test('accepts a real date, including 29 February', () => {
    expect(b.validateBirthday({ day: 14, month: 3 })).toEqual({ day: 14, month: 3 });
    expect(b.validateBirthday({ day: '29', month: '2' })).toEqual({ day: 29, month: 2 });
  });
  test('empty clears it', () => {
    expect(b.validateBirthday(null)).toBeNull();
    expect(b.validateBirthday({ day: '', month: '' })).toBeNull();
  });
  test.each([
    [{ day: 30, month: 2 }],
    [{ day: 31, month: 4 }],
    [{ day: 0, month: 1 }],
    [{ day: 10, month: 13 }],
    [{ day: 1.5, month: 1 }],
    [{ day: { $gt: '' }, month: 1 }],
    ['14 March'],
  ])('rejects %j', (input) => {
    expect(() => b.validateBirthday(input)).toThrow();
  });
  test('formats for people', () => {
    expect(b.formatBirthday({ day: 9, month: 11 })).toBe('9 November');
    expect(b.formatBirthday(null)).toBeNull();
  });
});

describe('Birthday: "today" is today in Colombo', () => {
  test('a UTC server is still on yesterday until 5:30 a.m. in Sri Lanka', () => {
    expect(b.colomboToday(new Date('2026-12-16T18:29:00Z')).iso).toBe('2026-12-16'); // 11:59 p.m. in Colombo
    expect(b.colomboToday(new Date('2026-12-16T18:31:00Z')).iso).toBe('2026-12-17'); // 12:01 a.m. next day
    expect(b.colomboToday(new Date('2026-12-31T19:00:00Z')).iso).toBe('2027-01-01');
  });
  test('29 February birthdays are celebrated on 28 February in other years', () => {
    expect(b.birthdaysCelebratedOn({ year: 2027, month: 2, day: 28 })).toEqual([{ month: 2, day: 28 }, { month: 2, day: 29 }]);
    expect(b.birthdaysCelebratedOn({ year: 2028, month: 2, day: 28 })).toEqual([{ month: 2, day: 28 }]);
    expect(b.birthdaysCelebratedOn({ year: 2028, month: 2, day: 29 })).toEqual([{ month: 2, day: 29 }]);
  });
  test('days until the next birthday', () => {
    const now = new Date('2026-12-16T03:00:00Z'); // 16 Dec, 8:30 a.m. Colombo
    expect(b.daysUntil({ day: 16, month: 12 }, now)).toBe(0);
    expect(b.daysUntil({ day: 20, month: 12 }, now)).toBe(4);
    expect(b.daysUntil({ day: 1, month: 1 }, now)).toBe(16);
    expect(b.daysUntil({ day: 15, month: 12 }, now)).toBe(364);
  });
  test('the morning run is at the set hour, Colombo time', () => {
    expect(b.msUntilNextRun(8, new Date('2026-12-16T01:30:00Z'))).toBe(60 * 60 * 1000); // 7:00 a.m. -> 1 hour
    expect(b.msUntilNextRun(8, new Date('2026-12-16T03:30:00Z'))).toBe(23 * 60 * 60 * 1000); // 9:00 a.m. -> tomorrow
  });
});

describe('Birthday: owner settings and the scheduler secret', () => {
  test('bonus must be a whole number from 1 to 10,000', () => {
    expect(b.validateCampaign({ enabled: true, bonusPoints: '50' })).toEqual({ enabled: true, bonusPoints: 50 });
    expect(() => b.validateCampaign({ bonusPoints: 0 })).toThrow();
    expect(() => b.validateCampaign({ bonusPoints: 10001 })).toThrow();
    expect(() => b.validateCampaign({ enabled: 'yes' })).toThrow();
  });
  test('only the right secret runs the scheduled check', () => {
    expect(b.cronAuthorised('Bearer s3cret-value', 's3cret-value')).toBe(true);
    expect(b.cronAuthorised('Bearer wrong', 's3cret-value')).toBe(false);
    expect(b.cronAuthorised(undefined, 's3cret-value')).toBe(false);
    expect(b.cronAuthorised('Bearer ', '')).toBe(false); // no secret configured = nobody can call it
  });
});

describe('Birthday bonus: paid once, points and record together', () => {
  const business = { _id: new mongoose.Types.ObjectId(), name: 'Royal Restaurant', birthdayCampaign: { bonusPoints: 50 } };
  const account = { _id: new mongoose.Types.ObjectId(), customerId: new mongoose.Types.ObjectId() };
  const customer = { _id: account.customerId, name: 'Nimali Perera', phone: '+94770000001' };

  beforeEach(() => {
    jest.restoreAllMocks();
    notify.mockClear();
    jest.spyOn(mongoose.connection, 'transaction').mockImplementation(async (fn) => fn('session'));
  });

  test('first run: bonus record + points, then the greeting', async () => {
    const create = jest.spyOn(PointBonus, 'create').mockResolvedValue([{ _id: 'bonus1' }]);
    const inc = jest.spyOn(LoyaltyAccount, 'findOneAndUpdate').mockResolvedValue({ availablePoints: 470 });
    const out = await b.payBirthdayBonus({ business, account, customer, year: 2026 });
    expect(out).toMatchObject({ result: 'rewarded', points: 50, balance: 470, message: 'sent' });
    expect(create.mock.calls[0][0][0]).toMatchObject({ kind: 'birthday', key: '2026', points: 50 });
    expect(inc.mock.calls[0][1]).toEqual({ $inc: { availablePoints: 50, totalEarned: 50 } });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'birthday', relatedId: 'bonus1' }));
  });

  test('second run the same year: the one-time key stops it, no points, no message', async () => {
    jest.spyOn(PointBonus, 'create').mockRejectedValue(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
    const inc = jest.spyOn(LoyaltyAccount, 'findOneAndUpdate');
    const out = await b.payBirthdayBonus({ business, account, customer, year: 2026 });
    expect(out.result).toBe('already');
    expect(inc).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });
});

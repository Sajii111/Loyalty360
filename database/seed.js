/*
 * Seeds synthetic classroom data (NO real people):
 *   1 platform admin, 2 businesses (owner + cashier each), 10 customers,
 *   5 rewards per business, sample purchases and redemptions.
 * Run from the backend folder:  npm run seed
 * WARNING: deletes existing data in the database named in MONGODB_URI.
 */
const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env'), quiet: true });
const mongoose = require(path.join(__dirname, '../backend/node_modules/mongoose'));
const bcrypt = require(path.join(__dirname, '../backend/node_modules/bcryptjs'));
const m = require('../backend/models');
const { calculatePoints } = require('../backend/services/points');

const PASSWORD = 'Password123!';

const businesses = [
  { name: 'ABC Supermarket', category: 'Supermarket', loyaltyRules: { purchaseAmount: 100, points: 1 }, owner: 'owner@abc.lk', cashier: 'cashier@abc.lk' },
  { name: 'Royal Restaurant', category: 'Restaurant', loyaltyRules: { purchaseAmount: 100, points: 2 }, owner: 'owner@royal.lk', cashier: 'cashier@royal.lk' },
];

// Birthdays are day and month only. Set one to today's date in the app to demo the birthday campaign.
const birthdays = [{ day: 14, month: 3 }, { day: 2, month: 8 }, { day: 29, month: 2 }];

const customers = [
  ['Nimali Perera', '+94770000001', 'nimali@example.com'],
  ['Kasun Fernando', '+94770000002', 'kasun@example.com'],
  ['Tharushi Silva', '+94770000003', 'tharushi@example.com'],
  ['Dinesh Jayawardena', '+94770000004', null],
  ['Ishara Bandara', '+94770000005', null],
  ['Ravindu Herath', '+94770000006', 'ravindu@example.com'],
  ['Sachini Wijesinghe', '+94770000007', null],
  ['Malith Rajapaksha', '+94770000008', null],
  ['Hiruni Gunasekara', '+94770000009', null],
  ['Chamod Dissanayake', '+94770000010', null],
];

const rewardSets = [
  [['Free coffee', 100], ['Rs. 250 discount', 250], ['Free lunch', 500], ['Reusable tote bag', 150], ['Birthday cake slice', 120]],
  [['Free dessert', 100], ['Rs. 250 discount', 250], ['Free lunch', 500], ['Welcome drink', 80], ['Dinner for two', 1500]],
];

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to', mongoose.connection.name);
  await Promise.all(Object.values(m).map((Model) => Model.deleteMany({})));
  await Promise.all(Object.values(m).map((Model) => Model.syncIndexes()));

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  await m.User.create({ name: 'Platform Admin', email: 'admin@loyalty360.lk', passwordHash, role: 'admin' });

  const customerDocs = await m.Customer.insertMany(customers.map(([name, phone, email], k) => ({ name, phone, email, birthday: birthdays[k] || null })));

  for (const [i, b] of businesses.entries()) {
    const business = await m.Business.create({ name: b.name, category: b.category, loyaltyRules: b.loyaltyRules });
    // Every business starts with one branch (Free plan: 1 open branch; Premium: up to 3)
    const branch = await m.Branch.create({ businessId: business._id, name: 'Main branch', nameKey: 'main branch' });
    await m.User.create([
      { name: `${b.name} Owner`, email: b.owner, passwordHash, role: 'owner', businessId: business._id },
      { name: `${b.name} Cashier`, email: b.cashier, passwordHash, role: 'cashier', businessId: business._id, branchId: branch._id },
    ]);
    await m.Subscription.create({ businessId: business._id, plan: 'free', status: 'none' });
    const rewards = await m.Reward.insertMany(rewardSets[i].map(([name, requiredPoints]) => ({ businessId: business._id, name, requiredPoints })));

    // ABC gets all 10 customers, Royal gets the first 6 -> some customers belong to BOTH (separate balances)
    const members = i === 0 ? customerDocs : customerDocs.slice(0, 6);
    for (const [k, c] of members.entries()) {
      let balance = 0;
      let earned = 0;
      const tx = [];
      for (let n = 0; n < 3 + (k % 4); n++) {
        const amountCents = (1500 + ((k * 7 + n * 13) % 40) * 250) * 100;
        const pts = calculatePoints(amountCents, b.loyaltyRules);
        earned += pts;
        tx.push({
          businessId: business._id,
          customerId: c._id,
          purchaseAmountCents: amountCents,
          pointsEarned: pts,
          requestId: `seed-${i}-${k}-${n}`,
          branchId: branch._id,
          createdAt: new Date(Date.now() - (n * 5 + k) * 86400000),
        });
      }
      await m.Transaction.insertMany(tx);
      balance = earned;

      let redeemed = 0;
      if (k < 3 && balance >= rewards[0].requiredPoints) {
        redeemed = rewards[0].requiredPoints;
        await m.Redemption.create({
          businessId: business._id, customerId: c._id, rewardId: rewards[0]._id, rewardName: rewards[0].name,
          pointsUsed: redeemed, requestId: `seed-red-${i}-${k}`, branchId: branch._id, collectedAt: new Date(),
        });
      }
      await m.LoyaltyAccount.create({
        businessId: business._id, customerId: c._id,
        availablePoints: balance - redeemed, totalEarned: earned, totalRedeemed: redeemed,
        consent: { whatsapp: k % 3 !== 2 },
        joinedBranchId: branch._id,
      });
    }
    console.log(`Seeded ${b.name}: ${members.length} members, ${rewards.length} rewards`);
  }

  // A customer portal login for the first customer
  await m.User.create({ name: customerDocs[0].name, email: customerDocs[0].email, passwordHash, role: 'customer', customerId: customerDocs[0]._id });

  console.log('\nLogins (password for all:', PASSWORD + ')');
  console.log('  admin@loyalty360.lk  | owner@abc.lk | cashier@abc.lk | owner@royal.lk | cashier@royal.lk | nimali@example.com');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

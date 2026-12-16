const mongoose = require('mongoose');
const { backfillCardCodes } = require('./services/cards');
const { migrateToBranches } = require('./services/branches');
const { backfillReferralCodes } = require('./services/referrals');

async function connectDB(uri) {
  if (!uri) throw new Error('MONGODB_URI is missing. Copy .env.example to .env and fill it in.');
  await mongoose.connect(uri);
  // Build the indexes declared in the models (unique loyalty account, transaction lookup, ...)
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  // Memberships created before QR cards existed get a card code (no-op once every membership has one)
  const filled = await backfillCardCodes(mongoose.model('LoyaltyAccount'));
  if (filled) console.log(`Gave ${filled} existing memberships a QR card code`);
  // Memberships from before the referral programme get their own referral code (no-op afterwards)
  const coded = await backfillReferralCodes();
  if (coded) console.log(`Gave ${coded} existing memberships a referral code`);
  // Data from before branches existed: a "Main branch" per business, old records assigned to it (no-op afterwards)
  const moved = await migrateToBranches();
  if (moved.businesses || moved.cashiers || moved.purchases || moved.redemptions || moved.members) {
    console.log(
      `Branches: ${moved.businesses} businesses got a Main branch; moved ${moved.cashiers} cashiers, ${moved.purchases} purchases, ${moved.redemptions} redemptions and ${moved.members} members to it`
    );
  }
  console.log('MongoDB connected:', mongoose.connection.name);
}

module.exports = { connectDB };

const mongoose = require('mongoose');
const { backfillCardCodes } = require('./services/cards');

async function connectDB(uri) {
  if (!uri) throw new Error('MONGODB_URI is missing. Copy .env.example to .env and fill it in.');
  await mongoose.connect(uri);
  // Build the indexes declared in the models (unique loyalty account, transaction lookup, ...)
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  // Memberships created before QR cards existed get a card code (no-op once every membership has one)
  const filled = await backfillCardCodes(mongoose.model('LoyaltyAccount'));
  if (filled) console.log(`Gave ${filled} existing memberships a QR card code`);
  console.log('MongoDB connected:', mongoose.connection.name);
}

module.exports = { connectDB };

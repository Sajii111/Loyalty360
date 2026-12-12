const mongoose = require('mongoose');

async function connectDB(uri) {
  if (!uri) throw new Error('MONGODB_URI is missing. Copy .env.example to .env and fill it in.');
  await mongoose.connect(uri);
  // Build the indexes declared in the models (unique loyalty account, transaction lookup, ...)
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  console.log('MongoDB connected:', mongoose.connection.name);
}

module.exports = { connectDB };

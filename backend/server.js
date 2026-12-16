const express = require('express');
const config = require('./config');
const { connectDB, connectOnce } = require('./db');
const app = require('./app');
const { startBirthdaySchedule } = require('./services/birthdays');

if (!config.jwtSecret) {
  console.error('JWT_SECRET is missing in .env');
  process.exit(1);
}

// Vercel sets VERCEL=1. There the app is not started with listen(): Vercel loads this
// file and sends each request to the exported app.
const onVercel = Boolean(process.env.VERCEL);

// Wrapper app: makes sure MongoDB is connected before any route runs, then hands over
// to the real app. The connection is made once per instance and reused afterwards.
const server = express();
server.set('trust proxy', 1); // Vercel sits in front as a proxy (needed by the rate limiter)
server.use(async (req, res, next) => {
  try {
    await connectOnce(config.mongoUri);
    next();
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    res.status(503).json({ error: 'Database unavailable, please try again.' });
  }
});
server.use(app);

if (!onVercel) {
  // On your own PC: same as before. Full setup (indexes and data backfills), then listen.
  connectDB(config.mongoUri)
    .then(() => {
      app.listen(config.port, () => console.log(`Loyalty360 API on http://localhost:${config.port}`));
      // Every morning: birthday bonuses for shops that switched the campaign on (BIRTHDAY_SCHEDULE=off stops it)
      if (config.birthdays.schedule) startBirthdaySchedule();
    })
    .catch((err) => {
      console.error('Startup failed:', err.message);
      process.exit(1);
    });
}

module.exports = server;

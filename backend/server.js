const config = require('./config');
const { connectDB } = require('./db');
const app = require('./app');
const { startBirthdaySchedule } = require('./services/birthdays');

if (!config.jwtSecret) {
  console.error('JWT_SECRET is missing in .env');
  process.exit(1);
}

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

const config = require('./config');
const { connectDB } = require('./db');
const app = require('./app');

if (!config.jwtSecret) {
  console.error('JWT_SECRET is missing in .env');
  process.exit(1);
}

connectDB(config.mongoUri)
  .then(() => app.listen(config.port, () => console.log(`Loyalty360 API on http://localhost:${config.port}`)))
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });

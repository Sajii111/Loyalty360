// Lets MONGODB_URI_TEST live in backend/.env (dotenv never overrides values already set in the shell)
require('dotenv').config({ path: require('path').join(__dirname, '../.env'), quiet: true });

// The integration tests DELETE the test database before they run. Refuse anything that is not clearly
// a separate test database (its name must contain "test", and it must not be the app's own MONGODB_URI).
if (process.env.MONGODB_URI_TEST) {
  const dbName = (process.env.MONGODB_URI_TEST.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/) || [])[1] || '';
  if (!/test/i.test(dbName) || process.env.MONGODB_URI_TEST === process.env.MONGODB_URI) {
    console.warn(`MONGODB_URI_TEST ignored: use a separate database whose name contains "test" (got "${dbName || 'none'}"). Integration tests skipped.`);
    delete process.env.MONGODB_URI_TEST;
  }
}

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.POLAR_ENVIRONMENT = 'sandbox';
process.env.POLAR_WEBHOOK_SECRET = process.env.POLAR_WEBHOOK_SECRET_TEST || 'whsec_' + Buffer.from('test-webhook-key-123456').toString('base64');
process.env.MESSAGING_PROVIDER = 'log';

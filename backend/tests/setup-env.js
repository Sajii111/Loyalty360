process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.POLAR_ENVIRONMENT = 'sandbox';
process.env.POLAR_WEBHOOK_SECRET = process.env.POLAR_WEBHOOK_SECRET_TEST || 'whsec_' + Buffer.from('test-webhook-key-123456').toString('base64');
process.env.MESSAGING_PROVIDER = 'log';

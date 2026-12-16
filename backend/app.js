const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config');
const { authenticate, requireRole, tenantScope } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errors');
const { polarWebhook } = require('./webhooks/polar');
const { twilioStatusWebhook } = require('./webhooks/twilio');

const app = express();
app.use(helmet());
app.use(cors({ origin: config.frontendUrl }));

// Webhooks first: Polar needs the RAW body to verify the signature
app.post('/api/webhooks/polar', express.raw({ type: '*/*' }), polarWebhook);
app.post('/api/webhooks/twilio/status', express.urlencoded({ extended: false }), twilioStatusWebhook);

app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));

// Business routes: login + owner/cashier role + tenant scope (businessId from the user record)
const staff = [authenticate, requireRole('owner', 'cashier'), tenantScope];
app.use('/api/business', staff, require('./routes/business'));
app.use('/api/customers', staff, require('./routes/customers'));
app.use('/api/purchases', staff, require('./routes/purchases'));
app.use('/api/rewards', staff, require('./routes/rewards'));
app.use('/api/redemptions', staff, require('./routes/redemptions'));
app.use('/api/analytics', staff, require('./routes/analytics'));
app.use('/api/billing', staff, require('./routes/billing'));
app.use('/api/notifications', staff, require('./routes/notifications'));
app.use('/api/branches', staff, require('./routes/branches'));

// Scheduled jobs (birthday check). Protected by CRON_SECRET, not by a user login.
app.use('/api/cron', require('./routes/cron'));

app.use('/api/admin', authenticate, requireRole('admin'), require('./routes/admin'));
app.use('/api/portal', authenticate, requireRole('customer'), require('./routes/portal'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;

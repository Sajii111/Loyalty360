require('dotenv').config({ quiet: true });

const config = {
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  publicBaseUrl: process.env.PUBLIC_BASE_URL || '', // ngrok https URL, used for Twilio status callbacks

  polar: {
    environment: process.env.POLAR_ENVIRONMENT || 'sandbox',
    accessToken: process.env.POLAR_ACCESS_TOKEN,
    webhookSecret: process.env.POLAR_WEBHOOK_SECRET,
    premiumProductId: process.env.POLAR_PREMIUM_PRODUCT_ID,
  },

  messaging: {
    // 'twilio'   = real WhatsApp messages through the Twilio sandbox
    // 'notifylk' = real SMS through Notify.lk (Twilio trials are not available in Sri Lanka)
    // 'log'      = local development only (prints to the console, nothing is sent)
    provider: process.env.MESSAGING_PROVIDER || 'twilio',
    twilioAccountSid: process.env.TWILIO_ACCOUNT_SID,
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN,
    twilioWhatsappFrom: process.env.TWILIO_WHATSAPP_FROM, // e.g. whatsapp:+14155238886
    notifyUserId: process.env.NOTIFY_USER_ID,
    notifyApiKey: process.env.NOTIFY_API_KEY,
    notifySenderId: process.env.NOTIFY_SENDER_ID || 'NotifyDEMO', // NotifyDEMO = Notify.lk test sender
  },

  plans: {
    free: { customerLimit: 50, messaging: false, advancedAnalytics: false, branches: 1, birthdayCampaign: false, referrals: false },
    premium: { customerLimit: 1000, messaging: true, advancedAnalytics: true, branches: 3, birthdayCampaign: true, referrals: true },
  },

  birthdays: {
    // The daily birthday check. On a normal server it runs every morning at this hour (Sri Lanka time).
    // On Vercel there is no always-on server: a Vercel cron job calls GET /api/cron/birthdays instead.
    schedule: (process.env.BIRTHDAY_SCHEDULE || 'on') !== 'off',
    hour: Number(process.env.BIRTHDAY_HOUR || 8),
    // Secret the scheduler sends as "Authorization: Bearer <CRON_SECRET>" (Vercel does this for you)
    cronSecret: process.env.CRON_SECRET || '',
  },
};

if (!['twilio', 'notifylk', 'log'].includes(config.messaging.provider)) {
  throw new Error('MESSAGING_PROVIDER must be "twilio", "notifylk" or "log".');
}

if (config.polar.environment !== 'sandbox') {
  throw new Error('POLAR_ENVIRONMENT must be "sandbox". Real payments are not permitted.');
}

module.exports = config;

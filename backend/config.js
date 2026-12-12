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
    // 'twilio' = real WhatsApp messages. 'log' = local development only (prints to console)
    provider: process.env.MESSAGING_PROVIDER || 'twilio',
    twilioAccountSid: process.env.TWILIO_ACCOUNT_SID,
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN,
    twilioWhatsappFrom: process.env.TWILIO_WHATSAPP_FROM, // e.g. whatsapp:+14155238886
  },

  plans: {
    free: { customerLimit: 50, messaging: false, advancedAnalytics: false },
    premium: { customerLimit: 1000, messaging: true, advancedAnalytics: true },
  },
};

if (config.polar.environment !== 'sandbox') {
  throw new Error('POLAR_ENVIRONMENT must be "sandbox". Real payments are not permitted.');
}

module.exports = config;

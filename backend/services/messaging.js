const twilio = require('twilio');
const config = require('../config');
const { Notification } = require('../models');
const { getEntitlement } = require('./entitlement');

let client;
function getTwilio() {
  if (!client) {
    const { twilioAccountSid, twilioAuthToken } = config.messaging;
    if (!twilioAccountSid || !twilioAuthToken) throw new Error('Twilio credentials are not configured');
    client = twilio(twilioAccountSid, twilioAuthToken);
  }
  return client;
}

const templates = {
  welcome: ({ businessName }) => `Welcome to ${businessName} Rewards! Your membership is active.`,
  purchase: ({ points, balance }) => `Thank you! You earned ${points} points. Your balance is ${balance}.`,
  redemption: ({ rewardName, balance }) => `Your reward "${rewardName}" was redeemed. Remaining balance: ${balance} points.`,
};

// Sends through the provider and records providerMessageId + status on the notification document.
async function deliver(notification) {
  notification.attempts += 1;
  try {
    if (config.messaging.provider === 'log') {
      // Local development only. Not accepted as messaging evidence in the demo.
      console.log(`[messaging:log] to ${notification.to}: ${notification.body}`);
      notification.provider = 'log';
      notification.providerMessageId = `log-${notification._id}`;
      notification.status = 'sent';
    } else {
      const params = {
        from: config.messaging.twilioWhatsappFrom,
        to: `whatsapp:${notification.to}`,
        body: notification.body,
      };
      if (config.publicBaseUrl) params.statusCallback = `${config.publicBaseUrl}/api/webhooks/twilio/status`;
      const msg = await getTwilio().messages.create(params);
      notification.provider = 'twilio';
      notification.providerMessageId = msg.sid;
      notification.status = msg.status; // usually "queued" - acceptance is NOT proof of delivery
    }
    notification.error = null;
  } catch (err) {
    notification.status = 'failed';
    notification.error = err.message;
  }
  await notification.save();
  return notification;
}

// Called AFTER the MongoDB write has committed. A messaging failure never undoes a purchase.
async function notify({ business, account, customer, eventType, relatedId, data }) {
  try {
    const channel = 'whatsapp';
    const base = {
      businessId: business._id,
      customerId: customer._id,
      eventType,
      relatedId: String(relatedId),
      channel,
      to: customer.phone,
      body: templates[eventType]({ businessName: business.name, ...data }),
    };

    // Unique (eventType, relatedId, channel) -> one notification per event, even if notify runs twice
    let notification = await Notification.findOne({ eventType, relatedId: base.relatedId, channel });
    if (notification) return notification;

    const { limits } = await getEntitlement(business._id);
    let skipReason = null;
    if (!limits.messaging) skipReason = 'Messaging requires the Premium plan';
    else if (!account.consent?.whatsapp || account.consent?.optedOutAt) skipReason = 'Customer has not consented / opted out';

    if (skipReason) {
      return await Notification.create({ ...base, status: 'skipped', error: skipReason, provider: 'none' });
    }

    notification = await Notification.create(base);
    return await deliver(notification);
  } catch (err) {
    if (err.code === 11000) return null; // another request already created it
    console.error('notify failed:', err.message);
    return null;
  }
}

// Controlled retry: re-sends the SAME notification document (no new purchase/reward).
async function retry(notification) {
  if (notification.status !== 'failed') throw new Error('Only failed notifications can be retried');
  return deliver(notification);
}

// Pull the latest status from Twilio (works even without a public status callback URL)
async function refreshStatus(notification) {
  if (notification.provider !== 'twilio' || !notification.providerMessageId) return notification;
  const msg = await getTwilio().messages(notification.providerMessageId).fetch();
  notification.status = msg.status;
  if (msg.errorMessage) notification.error = `${msg.errorCode}: ${msg.errorMessage}`;
  await notification.save();
  return notification;
}

module.exports = { notify, retry, refreshStatus, templates };

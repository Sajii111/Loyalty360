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
  welcome: ({ businessName, welcomePoints }) =>
    `Welcome to ${businessName} Rewards! Your membership is active.${welcomePoints ? ` You got ${welcomePoints} bonus points for joining with a friend's code.` : ''}`,
  purchase: ({ points, balance }) => `Thank you! You earned ${points} points. Your balance is ${balance}.`,
  redemption: ({ rewardName, balance }) => `Your reward "${rewardName}" was redeemed. Remaining balance: ${balance} points.`,
  referral: ({ businessName, friendName, points, balance }) =>
    `Your friend${friendName ? ` ${String(friendName).split(' ')[0]}` : ''} made their first purchase at ${businessName}, so you earned ${points} referral points. Your balance is ${balance}.`,
  birthday: ({ businessName, name, points, balance }) =>
    `Happy birthday${name ? `, ${String(name).split(' ')[0]}` : ''}! ${businessName} added ${points} bonus points to your card. Your balance is ${balance}.`,
};

// Which channel the configured provider uses. Twilio sends WhatsApp, Notify.lk sends SMS.
// 'log' pretends to be WhatsApp so local development behaves like the default setup.
function activeChannel() {
  return config.messaging.provider === 'notifylk' ? 'sms' : 'whatsapp';
}

// A customer can receive messages on a channel only if they agreed to it and have not opted out.
// The consent switch in the app is stored as consent.whatsapp; for SMS we also accept consent.sms.
function hasConsent(account, channel) {
  const c = account.consent || {};
  if (c.optedOutAt) return false;
  return channel === 'sms' ? Boolean(c.sms || c.whatsapp) : Boolean(c.whatsapp);
}

// Notify.lk expects the number without "+": +94771234567 -> 94771234567
const toNotifyNumber = (phone) => String(phone).replace(/^\+/, '');

// Notify.lk API: GET https://app.notify.lk/api/v1/send?user_id&api_key&sender_id&to&message
// Success: { "status": "success", "data": "Sent" }. Notify.lk returns no message id and has no
// delivery callback, so "sent" means the gateway accepted the SMS. Delivery is shown on the phone
// and in the Notify.lk dashboard (Logs).
async function sendNotifyLk(notification) {
  const { notifyUserId, notifyApiKey, notifySenderId } = config.messaging;
  if (!notifyUserId || !notifyApiKey) throw new Error('Notify.lk credentials are not configured');

  const url = new URL('https://app.notify.lk/api/v1/send');
  url.search = new URLSearchParams({
    user_id: notifyUserId,
    api_key: notifyApiKey,
    sender_id: notifySenderId,
    to: toNotifyNumber(notification.to),
    message: notification.body,
  }).toString();

  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status !== 'success') {
    const reason = data.errors ? JSON.stringify(data.errors) : data.message || data.data || `HTTP ${res.status}`;
    throw new Error(`Notify.lk: ${reason}`);
  }
  return data;
}

// Sends through the provider and records providerMessageId + status on the notification document.
async function deliver(notification) {
  notification.attempts += 1;
  try {
    const provider = config.messaging.provider;
    if (provider === 'log') {
      // Local development only. Not accepted as messaging evidence in the demo.
      console.log(`[messaging:log] to ${notification.to}: ${notification.body}`);
      notification.provider = 'log';
      notification.providerMessageId = `log-${notification._id}`;
      notification.status = 'sent';
    } else if (provider === 'notifylk') {
      await sendNotifyLk(notification);
      notification.provider = 'notifylk';
      notification.providerMessageId = null; // Notify.lk does not return one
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
    const channel = activeChannel();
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
    else if (!hasConsent(account, channel)) skipReason = 'Customer has not consented / opted out';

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

// Pull the latest status from Twilio (works even without a public status callback URL).
// Notify.lk has no status lookup, so its notifications are returned unchanged.
async function refreshStatus(notification) {
  if (notification.provider !== 'twilio' || !notification.providerMessageId) return notification;
  const msg = await getTwilio().messages(notification.providerMessageId).fetch();
  notification.status = msg.status;
  if (msg.errorMessage) notification.error = `${msg.errorCode}: ${msg.errorMessage}`;
  await notification.save();
  return notification;
}

module.exports = { notify, retry, refreshStatus, templates, activeChannel, hasConsent, toNotifyNumber, deliver };

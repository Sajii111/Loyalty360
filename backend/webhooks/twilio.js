const twilio = require('twilio');
const config = require('../config');
const { Notification } = require('../models');

// Twilio calls this URL when a message status changes (queued -> sent -> delivered / failed).
// Mounted with express.urlencoded(). Signature checked with the Twilio auth token.
async function twilioStatusWebhook(req, res) {
  const url = `${config.publicBaseUrl}/api/webhooks/twilio/status`;
  const valid = twilio.validateRequest(
    config.messaging.twilioAuthToken || '',
    req.header('x-twilio-signature') || '',
    url,
    req.body
  );
  if (!valid) return res.status(403).send('Invalid signature');

  const { MessageSid, MessageStatus, ErrorCode } = req.body;
  await Notification.updateOne(
    { providerMessageId: MessageSid },
    { $set: { status: MessageStatus, ...(ErrorCode ? { error: `Twilio error ${ErrorCode}` } : {}) } }
  );
  res.status(204).end();
}

module.exports = { twilioStatusWebhook };

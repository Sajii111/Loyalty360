const { Schema, model } = require('mongoose');

const notificationSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    eventType: { type: String, enum: ['welcome', 'purchase', 'redemption', 'birthday', 'referral'], required: true },
    relatedId: { type: String, required: true }, // account / transaction / redemption id
    channel: { type: String, enum: ['whatsapp', 'sms'], required: true },
    to: { type: String, required: true },
    body: { type: String, required: true },
    provider: { type: String, default: 'twilio' },
    providerMessageId: { type: String, default: null },
    status: { type: String, default: 'pending' }, // pending | queued | sent | delivered | read | failed | undelivered | skipped
    error: { type: String, default: null },
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'notifications' }
);

// One notification per event: retries update the same document, never duplicate it
notificationSchema.index({ eventType: 1, relatedId: 1, channel: 1 }, { unique: true });
notificationSchema.index({ businessId: 1, createdAt: -1 });
notificationSchema.index({ providerMessageId: 1 }, { sparse: true });

module.exports = model('Notification', notificationSchema);

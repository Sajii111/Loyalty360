const { Schema, model } = require('mongoose');

// webhook_events: remembers processed webhook ids so duplicates are ignored.
const webhookEventSchema = new Schema(
  {
    provider: { type: String, default: 'polar' },
    providerEventId: { type: String, required: true },
    eventType: { type: String, required: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null },
    processedAt: { type: Date, default: Date.now },
  },
  { collection: 'webhook_events' }
);

webhookEventSchema.index({ provider: 1, providerEventId: 1 }, { unique: true });

module.exports = model('WebhookEvent', webhookEventSchema);

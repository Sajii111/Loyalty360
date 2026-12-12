const { Schema, model } = require('mongoose');

// subscriptions: synced ONLY from verified Polar webhooks.
const subscriptionSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    plan: { type: String, enum: ['free', 'premium'], default: 'free' },
    status: { type: String, default: 'none' }, // none | incomplete | active | trialing | past_due | canceled | revoked ...
    polarSubscriptionId: { type: String, default: null },
    polarCustomerId: { type: String, default: null },
    periodEnd: { type: Date, default: null },
    cancelAtPeriodEnd: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'subscriptions' }
);

subscriptionSchema.index(
  { polarSubscriptionId: 1 },
  { unique: true, partialFilterExpression: { polarSubscriptionId: { $type: 'string' } } }
);

module.exports = model('Subscription', subscriptionSchema);

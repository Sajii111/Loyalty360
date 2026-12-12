const { Schema, model } = require('mongoose');

// loyalty_accounts: customer <-> business membership + points balance.
// Consent is stored per business and per channel.
const loyaltyAccountSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    availablePoints: { type: Number, default: 0, min: 0 },
    totalEarned: { type: Number, default: 0 },
    totalRedeemed: { type: Number, default: 0 },
    consent: {
      whatsapp: { type: Boolean, default: false },
      sms: { type: Boolean, default: false },
      optedOutAt: { type: Date, default: null },
    },
  },
  { timestamps: true, collection: 'loyalty_accounts' }
);

// One account per customer per business (required unique index)
loyaltyAccountSchema.index({ businessId: 1, customerId: 1 }, { unique: true });
loyaltyAccountSchema.index({ businessId: 1, availablePoints: -1 });

module.exports = model('LoyaltyAccount', loyaltyAccountSchema);

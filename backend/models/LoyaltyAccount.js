const { Schema, model } = require('mongoose');
const { generateCardCode } = require('../services/cards');
const { generateCode } = require('../services/codes');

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
    // Random code printed as a QR on the member's wallet card (one card per shop).
    // The cashier scans it to pick the member; the customer can replace it if the card is shared or lost.
    cardCode: { type: String, default: generateCardCode },
    // The branch where the member signed up (for "new members" per branch). Points are shared by every branch.
    joinedBranchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    // Referral programme. referralCode: this member's own code at this shop (6 characters, like K7Q-2MX).
    // referredBy: the membership whose code they joined with. referralReward: points promised to that member,
    // fixed at sign-up. referralPaidAt: when it was paid (the friend's first purchase). Paid once only.
    referralCode: { type: String, default: generateCode },
    referredBy: { type: Schema.Types.ObjectId, ref: 'LoyaltyAccount', default: null },
    referralReward: { type: Number, default: 0 },
    referralPaidAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'loyalty_accounts' }
);

// One account per customer per business (required unique index)
loyaltyAccountSchema.index({ businessId: 1, customerId: 1 }, { unique: true });
loyaltyAccountSchema.index({ businessId: 1, availablePoints: -1 });
// Card lookup at the counter: "which of MY shop's members has this card code?" (unique per shop)
loyaltyAccountSchema.index(
  { businessId: 1, cardCode: 1 },
  { unique: true, partialFilterExpression: { cardCode: { $type: 'string' } } }
);

// Referral code lookup at the counter: "whose code is this, in MY shop?" (unique per shop)
loyaltyAccountSchema.index(
  { businessId: 1, referralCode: 1 },
  { unique: true, partialFilterExpression: { referralCode: { $type: 'string' } } }
);
// "Which friends did this member bring?"
loyaltyAccountSchema.index({ businessId: 1, referredBy: 1 }, { partialFilterExpression: { referredBy: { $type: 'objectId' } } });

module.exports = model('LoyaltyAccount', loyaltyAccountSchema);

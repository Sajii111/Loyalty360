const { Schema, model } = require('mongoose');

const redemptionSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    rewardId: { type: Schema.Types.ObjectId, ref: 'Reward', required: true },
    rewardName: { type: String, required: true }, // snapshot, in case reward is renamed later
    pointsUsed: { type: Number, required: true, min: 1 },
    requestId: { type: String, required: true },
    // Short code the customer shows at the counter (e.g. "K7Q-2MX"), unique within the business
    code: { type: String, default: null },
    // 'counter' = staff redeemed it; 'portal' = the customer redeemed it on their phone
    source: { type: String, enum: ['counter', 'portal'], default: 'counter' },
    // When the reward was handed over. Counter redemptions are collected at once; portal ones when staff confirm the code
    collectedAt: { type: Date, default: null },
    collectedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // Branch where the reward was handed over (counter: at once; phone: when staff confirm the code)
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
  },
  { timestamps: true, collection: 'redemptions' }
);

redemptionSchema.index({ businessId: 1, requestId: 1 }, { unique: true });
redemptionSchema.index({ businessId: 1, createdAt: -1 });
redemptionSchema.index({ businessId: 1, rewardId: 1 });
redemptionSchema.index({ businessId: 1, code: 1 }, { unique: true, partialFilterExpression: { code: { $type: 'string' } } });
redemptionSchema.index({ businessId: 1, source: 1, collectedAt: 1 });
redemptionSchema.index({ businessId: 1, branchId: 1, createdAt: -1 });

module.exports = model('Redemption', redemptionSchema);

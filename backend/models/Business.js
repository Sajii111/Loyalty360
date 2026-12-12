const { Schema, model } = require('mongoose');

// businesses: one document per tenant. loyaltyRules is an EMBEDDED object
// because it always belongs to exactly one business and is read with it.
const loyaltyRulesSchema = new Schema(
  {
    purchaseAmount: { type: Number, required: true, min: 1 }, // rupees per unit, e.g. 100
    points: { type: Number, required: true, min: 1 }, // points per unit, e.g. 1
  },
  { _id: false }
);

// Tier thresholds in lifetime points earned at this shop. Bronze is everyone below Silver.
const tiersSchema = new Schema(
  {
    silver: { type: Number, min: 1, default: 250 },
    gold: { type: Number, min: 1, default: 1000 },
    platinum: { type: Number, min: 1, default: 2500 },
  },
  { _id: false }
);

const businessSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'Retail', trim: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    loyaltyRules: { type: loyaltyRulesSchema, default: () => ({ purchaseAmount: 100, points: 1 }) },
    tiers: { type: tiersSchema, default: () => ({ silver: 250, gold: 1000, platinum: 2500 }) },
  },
  { timestamps: true, collection: 'businesses' }
);

module.exports = model('Business', businessSchema);

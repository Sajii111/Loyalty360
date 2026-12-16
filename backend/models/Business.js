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

// Birthday campaign: on a member's birthday the shop gives bonus points (Premium, owner switches it on).
// lastRun is the short report of the latest check, shown in Settings.
const birthdayCampaignSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    bonusPoints: { type: Number, min: 1, max: 10000, default: 50 },
    lastRun: {
      at: { type: Date, default: null },
      date: { type: String, default: null }, // the Sri Lanka date that was checked, YYYY-MM-DD
      checked: { type: Number, default: 0 },
      rewarded: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
    },
  },
  { _id: false }
);

// Referral programme: members bring friends. The friend gets welcome points when they join with a member's code;
// the member who invited them gets points when the friend makes their FIRST purchase (Premium, owner switches it on).
const referralProgrammeSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    referrerPoints: { type: Number, min: 1, max: 10000, default: 50 },
    friendPoints: { type: Number, min: 0, max: 10000, default: 25 },
    maxPerMember: { type: Number, min: 1, max: 100, default: 10 }, // friends one member can be rewarded for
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
    birthdayCampaign: { type: birthdayCampaignSchema, default: () => ({}) },
    referralProgramme: { type: referralProgrammeSchema, default: () => ({}) },
  },
  { timestamps: true, collection: 'businesses' }
);

module.exports = model('Business', businessSchema);

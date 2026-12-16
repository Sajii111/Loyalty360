const { Schema, model } = require('mongoose');

// point_bonuses: points given WITHOUT a sale.
//   birthday         - the shop's birthday gift (key: the year)
//   referral_welcome - a friend joined with a member's code (key: 'joined')
//   referral         - the member who invited them, paid on the friend's first purchase (key: the friend's membership id)
// They are kept apart from transactions (purchases), so sales totals only ever count money taken.
// key makes each bonus a one-time event: a birthday bonus is keyed by the year, so the unique index
// {businessId, customerId, kind, key} pays a member once per year at each shop, however often the job runs.
const pointBonusSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    kind: { type: String, enum: ['birthday', 'referral', 'referral_welcome'], required: true },
    key: { type: String, required: true }, // birthday: the year, e.g. "2026"; referral: the friend's membership id
    points: { type: Number, required: true, min: 1 },
    // referral: the friend; referral_welcome: the member who invited them
    relatedCustomerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
  },
  { timestamps: true, collection: 'point_bonuses' }
);

pointBonusSchema.index({ businessId: 1, customerId: 1, kind: 1, key: 1 }, { unique: true });
pointBonusSchema.index({ businessId: 1, createdAt: -1 });

module.exports = model('PointBonus', pointBonusSchema);

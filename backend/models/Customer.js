const { Schema, model } = require('mongoose');

// customers: a person's profile. The SAME customer can join many businesses;
// each membership is a separate loyalty_accounts document (separate balance).
// Use synthetic classroom data only.
const customerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true }, // E.164, e.g. +9477xxxxxxx
    email: { type: String, lowercase: true, trim: true, default: null },
    // Day and month only (no year): enough for the birthday campaign, less personal data kept
    birthday: {
      type: new Schema({ day: { type: Number, min: 1, max: 31 }, month: { type: Number, min: 1, max: 12 } }, { _id: false }),
      default: null,
    },
    // Set when the person deleted their account: the profile is anonymised, purchase history stays with the shops
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'customers' }
);

customerSchema.index({ phone: 1 }, { unique: true });
// The daily birthday check: "who has a birthday on this day and month?"
customerSchema.index({ 'birthday.month': 1, 'birthday.day': 1 }, { partialFilterExpression: { 'birthday.month': { $exists: true } } });

module.exports = model('Customer', customerSchema);

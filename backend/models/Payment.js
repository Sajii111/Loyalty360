const { Schema, model } = require('mongoose');

const paymentSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    polarOrderId: { type: String, required: true },
    polarSubscriptionId: { type: String, default: null },
    amount: { type: Number, required: true }, // minor units (cents)
    currency: { type: String, required: true },
    status: { type: String, default: 'paid' },
  },
  { timestamps: true, collection: 'payments' }
);

paymentSchema.index({ polarOrderId: 1 }, { unique: true }); // record each order once

module.exports = model('Payment', paymentSchema);

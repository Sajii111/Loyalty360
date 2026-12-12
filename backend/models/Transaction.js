const { Schema, model } = require('mongoose');

// transactions: purchases. Money is stored in integer minor units (cents).
// requestId makes the request idempotent: the same requestId twice = one purchase.
const transactionSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    purchaseAmountCents: { type: Number, required: true, min: 1 },
    pointsEarned: { type: Number, required: true, min: 0 },
    requestId: { type: String, required: true },
    status: { type: String, enum: ['Completed'], default: 'Completed' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'transactions' }
);

transactionSchema.index({ businessId: 1, createdAt: -1 }); // transaction lookup index
transactionSchema.index({ businessId: 1, requestId: 1 }, { unique: true }); // duplicate guard
transactionSchema.index({ businessId: 1, customerId: 1, createdAt: -1 });

module.exports = model('Transaction', transactionSchema);

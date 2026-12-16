const { Schema, model } = require('mongoose');

// users: login accounts for every role.
// businessId -> owner / cashier belong to ONE business (tenant)
// customerId -> customer users link to a global customer profile
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'owner', 'cashier', 'customer'], required: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
    // Cashiers work at ONE branch of their business. Owners belong to the whole business (null).
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' }
);

userSchema.methods.toSafeJSON = function () {
  const { passwordHash, __v, ...rest } = this.toObject();
  return rest;
};

module.exports = model('User', userSchema);

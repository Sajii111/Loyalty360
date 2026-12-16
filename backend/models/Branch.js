const { Schema, model } = require('mongoose');

// branches: the outlets of one business (business -> branch). Every purchase and redemption records
// its branch; points stay ONE balance per customer per business, shared by every branch.
// A branch with history is switched off (inactive), never deleted, so reports stay complete.
const branchSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true }, // lower-case name, for "one name once per business"
    address: { type: String, default: '', trim: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true, collection: 'branches' }
);

branchSchema.index({ businessId: 1, nameKey: 1 }, { unique: true });
branchSchema.index({ businessId: 1, status: 1, createdAt: 1 });

module.exports = model('Branch', branchSchema);

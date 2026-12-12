const { Schema, model } = require('mongoose');

const rewardSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    requiredPoints: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true, collection: 'rewards' }
);

rewardSchema.index({ businessId: 1, status: 1, requiredPoints: 1 });

module.exports = model('Reward', rewardSchema);

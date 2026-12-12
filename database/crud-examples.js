// CRUD evidence for the viva. Run in mongosh:  load("database/crud-examples.js")
const B = db.businesses.findOne({ name: "ABC Supermarket" })._id;

// CREATE - a customer + their membership
const c = db.customers.insertOne({ name: "Demo Customer", phone: "+94770009999", email: null, createdAt: new Date(), updatedAt: new Date() });
db.loyalty_accounts.insertOne({ businessId: B, customerId: c.insertedId, availablePoints: 0, totalEarned: 0, totalRedeemed: 0,
  consent: { whatsapp: false, sms: false, optedOutAt: null }, createdAt: new Date(), updatedAt: new Date() });

// READ - search customers by name (case-insensitive) and sort by points, tenant-scoped
printjson(db.loyalty_accounts.aggregate([
  { $match: { businessId: B } },
  { $lookup: { from: "customers", localField: "customerId", foreignField: "_id", as: "c" } },
  { $unwind: "$c" },
  { $match: { "c.name": /demo/i } },
  { $sort: { availablePoints: -1 } },
  { $project: { _id: 0, name: "$c.name", availablePoints: 1 } }
]).toArray());

// UPDATE - atomic balance increase ($inc)
db.loyalty_accounts.updateOne({ businessId: B, customerId: c.insertedId }, { $inc: { availablePoints: 50, totalEarned: 50 } });

// UPDATE (conditional) - deduct 100 only if balance >= 100. matchedCount 0 = insufficient points
printjson(db.loyalty_accounts.updateOne(
  { businessId: B, customerId: c.insertedId, availablePoints: { $gte: 100 } },
  { $inc: { availablePoints: -100, totalRedeemed: 100 } }
)); // -> matchedCount: 0 (only 50 points)

// DELETE - an unused reward
const r = db.rewards.insertOne({ businessId: B, name: "Temporary reward", requiredPoints: 999, status: "active" });
printjson(db.rewards.deleteOne({ _id: r.insertedId, businessId: B }));

// Clean up the demo customer
db.loyalty_accounts.deleteOne({ customerId: c.insertedId });
db.customers.deleteOne({ _id: c.insertedId });

// Run in mongosh:   load("database/aggregations.js")
// Change the business name below to see another tenant's results.
const business = db.businesses.findOne({ name: "ABC Supermarket" });
const B = business._id;
print(`Analytics for ${business.name} (${B})`);

// ---------- Pipeline 1: Sales totals ----------
print("\n1) Sales totals");
printjson(db.transactions.aggregate([
  { $match: { businessId: B, status: "Completed" } },          // only this tenant
  { $group: {
      _id: null,
      totalSalesCents: { $sum: "$purchaseAmountCents" },
      purchaseCount:   { $sum: 1 },
      averageSaleCents:{ $avg: "$purchaseAmountCents" } } },
  { $project: { _id: 0, purchaseCount: 1,
      totalSalesRs: { $divide: ["$totalSalesCents", 100] },
      averageSaleRs: { $round: [{ $divide: ["$averageSaleCents", 100] }, 2] } } }
]).toArray());

// ---------- Pipeline 2: Points issued vs redeemed ----------
print("\n2) Points totals");
printjson(db.transactions.aggregate([
  { $match: { businessId: B, status: "Completed" } },
  { $project: { issued: "$pointsEarned", redeemed: { $literal: 0 } } },
  { $unionWith: {                                              // add redemptions into the same stream
      coll: "redemptions",
      pipeline: [ { $match: { businessId: B } },
                  { $project: { issued: { $literal: 0 }, redeemed: "$pointsUsed" } } ] } },
  { $group: { _id: null, pointsIssued: { $sum: "$issued" }, pointsRedeemed: { $sum: "$redeemed" } } },
  { $project: { _id: 0, pointsIssued: 1, pointsRedeemed: 1,
      outstandingPoints: { $subtract: ["$pointsIssued", "$pointsRedeemed"] } } }
]).toArray());

// ---------- Pipeline 3: Top 5 customers ----------
print("\n3) Top customers");
printjson(db.transactions.aggregate([
  { $match: { businessId: B, status: "Completed" } },
  { $group: { _id: "$customerId",
      totalSalesCents: { $sum: "$purchaseAmountCents" },
      totalPoints:     { $sum: "$pointsEarned" },
      visits:          { $sum: 1 } } },
  { $sort: { totalSalesCents: -1 } },
  { $limit: 5 },
  { $lookup: { from: "customers", localField: "_id", foreignField: "_id", as: "customer" } },  // join name
  { $unwind: "$customer" },
  { $project: { _id: 0, name: "$customer.name", visits: 1, totalPoints: 1,
      totalSalesRs: { $divide: ["$totalSalesCents", 100] } } }
]).toArray());

// ---------- Bonus (Premium): daily sales, last 30 days ----------
print("\n4) Daily sales (last 30 days)");
printjson(db.transactions.aggregate([
  { $match: { businessId: B, createdAt: { $gte: new Date(Date.now() - 30 * 864e5) } } },
  { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Colombo" } },
      salesRs: { $sum: { $divide: ["$purchaseAmountCents", 100] } }, purchases: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]).toArray());

// ---------- Explain: prove the index is used ----------
print("\nIndex used by the tenant transaction query:");
const plan = db.transactions.find({ businessId: B }).sort({ createdAt: -1 }).explain("queryPlanner");
printjson(plan.queryPlanner.winningPlan);

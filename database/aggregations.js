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

// ---------- Multi-branch: every branch side by side, last 30 days ----------
// $group by branchId, then $lookup the branch name. Points stay one balance per member, shared by all branches.
print("\n5) Sales per branch (last 30 days)");
printjson(db.transactions.aggregate([
  { $match: { businessId: B, status: "Completed", createdAt: { $gte: new Date(Date.now() - 30 * 864e5) } } },
  { $group: { _id: "$branchId", salesRs: { $sum: { $divide: ["$purchaseAmountCents", 100] } }, purchases: { $sum: 1 }, pointsIssued: { $sum: "$pointsEarned" } } },
  { $lookup: { from: "branches", localField: "_id", foreignField: "_id", as: "branch" } },
  { $project: { _id: 0, branch: { $first: "$branch.name" }, salesRs: 1, purchases: 1, averageBillRs: { $round: [{ $divide: ["$salesRs", "$purchases"] }, 0] }, pointsIssued: 1 } },
  { $sort: { salesRs: -1 } }
]).toArray());

// ---------- Points issued = purchase points + bonus points (birthdays), with $unionWith ----------
// Bonuses live in point_bonuses, not transactions, so sales totals never count a birthday as money taken.
print("\n6) Points issued by kind");
printjson(db.transactions.aggregate([
  { $match: { businessId: B, status: "Completed" } },
  { $project: { kind: "purchase", points: "$pointsEarned" } },
  { $unionWith: { coll: "point_bonuses", pipeline: [{ $match: { businessId: B } }, { $project: { kind: "$kind", points: "$points" } }] } },
  { $group: { _id: "$kind", points: { $sum: "$points" }, records: { $sum: 1 } } }
]).toArray());

// ---------- Birthday campaign: members of this shop with a birthday today (Sri Lanka date) ----------
const local = new Date(Date.now() + 330 * 60000);
const today = { day: local.getUTCDate(), month: local.getUTCMonth() + 1 };
print(`\n7) Birthdays today (${today.day}/${today.month}) at ${business.name}`);
printjson(db.loyalty_accounts.aggregate([
  { $match: { businessId: B } },
  { $lookup: { from: "customers", localField: "customerId", foreignField: "_id", as: "customer" } },
  { $unwind: "$customer" },
  { $match: { "customer.birthday.day": today.day, "customer.birthday.month": today.month, "customer.deletedAt": null } },
  { $project: { _id: 0, name: "$customer.name", availablePoints: 1 } }
]).toArray());

// ---------- Referral programme: the members who invite the most ----------
// $group friends by who invited them ($ifNull counts paid links), then $lookup the member and their name.
print("\n8) Top referrers");
printjson(db.loyalty_accounts.aggregate([
  { $match: { businessId: B, referredBy: { $ne: null } } },
  { $group: { _id: "$referredBy", friendsJoined: { $sum: 1 }, firstPurchaseMade: { $sum: { $cond: [{ $ifNull: ["$referralPaidAt", false] }, 1, 0] } } } },
  { $sort: { firstPurchaseMade: -1, friendsJoined: -1 } },
  { $limit: 5 },
  { $lookup: { from: "loyalty_accounts", localField: "_id", foreignField: "_id", as: "member" } },
  { $unwind: "$member" },
  { $lookup: { from: "customers", localField: "member.customerId", foreignField: "_id", as: "customer" } },
  { $project: { _id: 0, name: { $first: "$customer.name" }, code: "$member.referralCode", friendsJoined: 1, firstPurchaseMade: 1 } }
]).toArray());

// ---------- Explain: prove the index is used ----------
print("\nIndex used by the tenant transaction query:");
const plan = db.transactions.find({ businessId: B }).sort({ createdAt: -1 }).explain("queryPlanner");
printjson(plan.queryPlanner.winningPlan);

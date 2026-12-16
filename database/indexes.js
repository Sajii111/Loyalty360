// Run in mongosh (or Compass > _MONGOSH):   load("database/indexes.js")
// The same indexes are also declared in backend/models and created on server start.

// 1. One loyalty account per customer per business (REQUIRED unique index)
db.loyalty_accounts.createIndex({ businessId: 1, customerId: 1 }, { unique: true });
// Fast "customers of this business, highest points first"
db.loyalty_accounts.createIndex({ businessId: 1, availablePoints: -1 });
// QR member cards: "which of MY shop's members has this card code?" (unique per shop)
db.loyalty_accounts.createIndex(
  { businessId: 1, cardCode: 1 },
  { unique: true, partialFilterExpression: { cardCode: { $type: "string" } } }
);

// 2. Transaction lookup index: newest purchases of a business (REQUIRED)
db.transactions.createIndex({ businessId: 1, createdAt: -1 });
// Duplicate purchase guard: same requestId cannot be stored twice in a business
db.transactions.createIndex({ businessId: 1, requestId: 1 }, { unique: true });
// One customer's history inside one business
db.transactions.createIndex({ businessId: 1, customerId: 1, createdAt: -1 });

// 3. Redemptions
db.redemptions.createIndex({ businessId: 1, requestId: 1 }, { unique: true });
db.redemptions.createIndex({ businessId: 1, createdAt: -1 });
db.redemptions.createIndex({ businessId: 1, rewardId: 1 });

// 4. Rewards of a business by status / cost
db.rewards.createIndex({ businessId: 1, status: 1, requiredPoints: 1 });

// 5. Billing: each Polar order recorded once; one subscription per business
db.payments.createIndex({ polarOrderId: 1 }, { unique: true });
db.subscriptions.createIndex({ businessId: 1 }, { unique: true });
db.subscriptions.createIndex(
  { polarSubscriptionId: 1 },
  { unique: true, partialFilterExpression: { polarSubscriptionId: { $type: "string" } } }
);

// 6. Webhooks processed once
db.webhook_events.createIndex({ provider: 1, providerEventId: 1 }, { unique: true });

// 7. Notifications: one per event + channel; lookup by Twilio SID for status updates
db.notifications.createIndex({ eventType: 1, relatedId: 1, channel: 1 }, { unique: true });
db.notifications.createIndex({ businessId: 1, createdAt: -1 });
db.notifications.createIndex({ providerMessageId: 1 }, { sparse: true });

// 8. Users and customers
db.users.createIndex({ email: 1 }, { unique: true });
db.customers.createIndex({ phone: 1 }, { unique: true });
// Birthday campaign: "who has a birthday on this day and month?" (only profiles with a birthday)
db.customers.createIndex({ "birthday.month": 1, "birthday.day": 1 }, { partialFilterExpression: { "birthday.month": { $exists: true } } });

// Referral programme: "whose code is this, in MY shop?" (unique per shop) and "which friends did this member bring?"
db.loyalty_accounts.createIndex(
  { businessId: 1, referralCode: 1 },
  { unique: true, partialFilterExpression: { referralCode: { $type: "string" } } }
);
db.loyalty_accounts.createIndex({ businessId: 1, referredBy: 1 }, { partialFilterExpression: { referredBy: { $type: "objectId" } } });

// 9. Branches: one name once per business; reports for one branch
db.branches.createIndex({ businessId: 1, nameKey: 1 }, { unique: true });
db.branches.createIndex({ businessId: 1, status: 1, createdAt: 1 });
db.transactions.createIndex({ businessId: 1, branchId: 1, createdAt: -1 });
db.redemptions.createIndex({ businessId: 1, branchId: 1, createdAt: -1 });

// 10. Bonus points: the one-time key {businessId, customerId, kind, key}.
//     birthday: key = year (once a year); referral: key = the friend's membership (paid once); referral_welcome: key = "joined"
db.point_bonuses.createIndex({ businessId: 1, customerId: 1, kind: 1, key: 1 }, { unique: true });
db.point_bonuses.createIndex({ businessId: 1, createdAt: -1 });

// Show what exists (evidence for the demo)
["loyalty_accounts", "transactions", "redemptions", "payments", "notifications", "branches", "point_bonuses"].forEach((c) => {
  print(`\n== ${c}`);
  printjson(db[c].getIndexes().map((i) => ({ name: i.name, key: i.key, unique: !!i.unique })));
});

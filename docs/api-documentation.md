# Loyalty360 API

Base URL: `http://localhost:5000/api` · JSON in, JSON out · Auth: `Authorization: Bearer <token>`

Errors always look like `{ "error": "message", "code": "OPTIONAL_CODE" }`.

| Code | Meaning |
|---|---|
| 400 | Invalid input (negative amount, invalid id, inactive reward, insufficient points) |
| 401 | Not logged in / token expired |
| 403 | Wrong role, business deactivated, plan limit, invalid webhook signature |
| 404 | Not found **or belongs to another business** (we never reveal which) |
| 409 | Duplicate (email, loyalty account, reward already redeemed so cannot delete) |

## Tenant rule
For owner and cashier routes the business is taken from the logged-in user record (`middleware/auth.js → tenantScope`).
No route accepts a `businessId` from the URL, query or body.

## Auth – `/api/auth`
| Method | Path | Role | Body | Notes |
|---|---|---|---|---|
| POST | `/register-business` | public | `businessName, category, name, email, password, purchaseAmount, points` | Creates business + owner + free subscription in one MongoDB transaction |
| POST | `/register-customer` | public | `email, password` | Only for an email a business has already registered |
| POST | `/login` | public | `email, password` | Returns `{ token, user }`. Rate limited |
| GET | `/me` | any | – | User, business, plan entitlement |
| POST | `/staff` | owner | `name, email, password` | Adds a cashier to the owner's business |

## Business – `/api/business` (owner, cashier)
| GET | `/` | Business profile + staff |
|---|---|---|
| PUT | `/rules` | owner · `{ purchaseAmount: 100, points: 1 }` – whole numbers ≥ 1 |

## Customers – `/api/customers` (owner, cashier)
| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/?search=nim` | – | Members of this business only (`$lookup` loyalty_accounts → customers) |
| POST | `/` | `name, phone (+94…), email?, consentWhatsapp` | Re-uses an existing profile by phone. Free plan limit 50. Sends welcome message |
| GET | `/:id` | – | Account, purchases, redemptions, messages. 404 if not a member of this business |
| PATCH | `/:id/consent` | `{ whatsapp: true/false }` | Opt in / opt out |

## Purchases – `/api/purchases` (owner, cashier)
| POST | `/` | `{ customerId, amount: 5000, requestId: "<uuid>" }` |
|---|---|---|

- Points = `floor(amount / purchaseAmount) × points`
- Transaction insert + `$inc` balance run inside one MongoDB transaction
- Same `requestId` again → `200 { duplicate: true }`, no extra points
- Response `201 { transaction, balance, notification }`

`GET /?customerId=` – latest 100 purchases.

## Rewards – `/api/rewards`
| Method | Path | Role | Body |
|---|---|---|---|
| GET | `/?status=active` | owner, cashier | – |
| POST | `/` | owner | `name, description, requiredPoints` |
| PUT | `/:id` | owner | same |
| PATCH | `/:id/status` | owner | `{ status: "active" \| "inactive" }` |
| DELETE | `/:id` | owner | Only if never redeemed (otherwise 409, deactivate instead) |

## Redemptions – `/api/redemptions` (owner, cashier)
| POST | `/` | `{ customerId, rewardId, requestId }` |
|---|---|---|

Conditional atomic deduction `{ availablePoints: { $gte: cost } }` + redemption record in one transaction.
Errors: `INSUFFICIENT_POINTS`, `REWARD_INACTIVE`. `GET /` – history.

## Analytics – `GET /api/analytics/summary`
Live aggregation pipelines: `sales` (pipeline 1), `points` (pipeline 2, `$unionWith`), `topCustomers` (pipeline 3, `$lookup`).
Premium adds `advanced.salesByDay` and `advanced.popularRewards`.

## Billing – `/api/billing`
| GET | `/` | Plan, subscription record, payments |
|---|---|---|
| POST | `/checkout` | owner · returns `{ url }` of a Polar **sandbox** hosted checkout. Does NOT activate anything |

## Notifications – `/api/notifications` (owner, cashier)
| GET | `/` | Latest messages with provider status |
|---|---|---|
| POST | `/:id/retry` | Re-sends a **failed** message (same document, never a new purchase) |
| POST | `/:id/refresh` | Fetches the latest status from Twilio |

## Customer portal – `/api/portal` (customer)
| GET | `/me` | All memberships: balance, active rewards, purchases, redemptions |
|---|---|---|
| PATCH | `/consent/:businessId` | `{ whatsapp }` opt in / out |

## Admin – `/api/admin` (admin)
| GET | `/businesses` | All tenants with plan, subscription status, customer count |
|---|---|---|
| PATCH | `/businesses/:id/status` | `{ status: "active" \| "inactive" }` – inactive businesses cannot use the API |

## Webhooks
| POST | `/api/webhooks/polar` | Raw body, Standard Webhooks signature verified with `POLAR_WEBHOOK_SECRET`. Invalid → 403. Duplicate `webhook-id` → ignored |
|---|---|---|
| POST | `/api/webhooks/twilio/status` | Twilio signature verified. Updates notification status |

Handled Polar events: `subscription.created / active / updated / uncanceled / canceled / revoked`, `order.paid`.

## Added in December 2026

All routes keep the tenant rule: `businessId` always comes from the signed-in user, never from the request.

### Auth
- `PATCH /api/auth/password` `{ currentPassword, newPassword }`. New password 8 to 128 characters. Wrong current password: `400 WRONG_PASSWORD`.
- `PATCH /api/auth/me` `{ name?, email? }` (owner, cashier, admin): change your own name or sign-in email. Email already in use: `409`. Customers use `PATCH /api/portal/profile` instead (`403` here).
- `POST /api/auth/register-business` now refuses an email address as `businessName` (`400 NAME_IS_EMAIL`).

### Business – `/api/business`
- `GET /` returns the business and its team, now with each member's `createdAt` and `lastLoginAt`.
- `PATCH /` `{ name?, category? }` (owner): rename the business or change its category. Name up to 100 characters, not an email address (`400 NAME_IS_EMAIL`).
- `DELETE /staff/:id` `{ confirmName }` (owner): remove a cashier's login; `confirmName` must match their name. Owners cannot be removed here (`409 NOT_A_CASHIER`). Their past purchases stay.
- `PUT /tiers` `{ silver, gold, platinum }` (owner): where each tier starts, in lifetime points earned at this shop. Whole numbers from 1 to 10,000,000, each higher than the one before (`400 TIERS_ORDER`). New businesses start at 250, 1,000 and 2,500. `GET /` returns them as `business.tiers`.
- `DELETE /` `{ confirmName }` (owner): delete the business; `confirmName` must match its name. Revokes a live Polar subscription first, then deletes the business, its logins, members' balances, rewards, purchases, redemptions, messages and payments in one transaction. Returns `{ name, deleted: { logins, memberships, rewards, purchases, redemptions, messages, payments, subscriptions }, billing }`.

### Customers – `/api/customers` (owner, cashier)
- `GET /` adds each member's `tier` and the shop's `tiers`.
- `GET /:id` adds `tier`, `tiers` and `access`: `{ managedByCustomer, sharedWithOtherShops }`. `managedByCustomer` is true when the customer has a wallet login; `sharedWithOtherShops` when the same person is a member elsewhere.
- `PATCH /:id` `{ name?, phone?, email? }` (owner, cashier): edit a member's details, mainly to add the email of someone added without one so they can open their wallet. Phone in E.164 (spaces and dashes are removed); email optional. A member with a wallet login edits their own details: `409 MANAGED_BY_CUSTOMER`. A member who also belongs to another shop: only a missing email can be added (`409 SHARED_PROFILE`). Phone or email already used by someone else: `409`.
- `DELETE /:id` `{ confirmName }` (owner only; cashiers get `403`): remove a member from this shop's programme; `confirmName` must match their name. Their balance at this shop goes, the shop's purchases stay, and this shop's messages to them are kept as "deleted". If they belong to no other shop and have no wallet login, the profile is anonymised ("Deleted customer"). Returns `{ deleted, name, pointsRemoved, anonymised }`.

### Tiers
- Bronze, Silver, Gold and Platinum follow `totalEarned`, the points a member has earned at a shop over time, so spending points never moves anyone down.
- A `tier` object is `{ key, next, nextAt, toNext, progress }`: the current tier, the next one (null at Platinum), the points where it starts, how many are still needed, and progress towards it from 0 to 1.
- `POST /api/purchases` now also returns `totalEarned`, `tier` and `tierUp` (the new tier's key when this purchase moved the member up, otherwise null).
- `GET /api/portal/me` adds `tier` and `tiers` to each membership.

### Rewards and analytics
- `GET /api/rewards` adds `redeemedCount` to each reward: how many times it has been redeemed at this shop.
- Best customers in `GET /api/analytics/summary` list current members only (someone removed from the programme drops out) and include `totalEarned`.

### Customer portal – `/api/portal` (customer)
- `GET /me` now also returns `profile` (name, phone, email, loginEmail, createdAt), each membership's `visits`, the shop's `loyaltyRules`, and a formatted `code` on each redemption.
- `POST /redemptions` `{ businessId, rewardId, requestId }`. Points come off at once and the response carries a six-character code (`K7Q-2MX`) for the counter. A repeated `requestId` returns the first result (200) for the same customer only.
- `PATCH /profile` `{ name, phone, email }`. Phone in E.164 (`+94771234567`, spaces and dashes are removed). The login email changes with it. Conflicts: `409`.
- `DELETE /account` `{ confirmName }` must match the customer's name. Balances, cards and the login are deleted; the shops' purchases stay as "Deleted customer".

### Redemptions – `/api/redemptions` (owner, cashier)
- `GET /?waiting=1` lists rewards redeemed on a phone and not yet handed over.
- `GET /code/:code` finds a redemption by its code at this shop (`400` for a malformed code, `404` when not found).
- `POST /:id/collect` marks it handed over, once. A second collect: `409 ALREADY_COLLECTED` with when and by whom.
- Counter redemptions (`POST /`) are collected at once and also get a code.

### Analytics
- `GET /api/analytics/overview?period=today|7d|30d|all` (owner, cashier): the shop's sales, purchases, points issued and redeemed, rewards handed over and new members for the period, the period before for comparison (none for `all`), and, on Premium, a zero-filled series by hour, day or month.
- `GET /api/analytics/counter`: today against the same time yesterday, the signed-in user's shift, sales by hour, recent activity and rewards waiting at the counter.

### Billing (owner)
- `POST /api/billing/cancel` `{ reason?, comment? }`: Premium ends at the close of the paid period (`202`; Polar confirms by webhook). Without Premium: `400 NO_SUBSCRIPTION`; already cancelling: `409`.
- `POST /api/billing/resume`: undo the cancellation before the period ends (`202`).

### Admin – `/api/admin` (admin)
- `GET /overview?period=today|7d|30d|all`: sales, purchases, points issued and redeemed, new members, the previous period for comparison (none for `all`), a zero-filled series (hours, days or months, Asia/Colombo), top businesses, newest businesses and platform counts.
- `PATCH /businesses/:id` `{ name, category }`.
- `DELETE /businesses/:id` `{ confirmName }` must match the business name. Revokes a live Polar subscription first, then deletes the business and all of its data in one transaction.
- `GET /users?role=&search=&page=&limit=`, `POST /users` (admin, owner or cashier), `PATCH /users/:id` (name, email, password), `DELETE /users/:id` `{ confirmName }`. You cannot delete yourself, the last admin, or a business's only owner (`409 LAST_OWNER`). Deleting a customer user removes the person and keeps the shops' history.

### Tests
- `npm run test:endpoints` (Node's test runner, needs `MONGODB_URI_TEST` pointing at a replica set) covers every route above end to end: 17 tests.

## QR member cards (added 16 December 2026)

Every membership (one customer at one shop) has a random `cardCode` on `loyalty_accounts`: 8 characters from
`ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O, 1/I/L), shown as `K7QM-2XRP`. The wallet card shows it as a QR holding
`L360:K7QM2XRP`. The code is random: it contains no phone number, name or id. Unique index `{ businessId, cardCode }`.
Memberships created before this feature are given a code once, when the server starts (`backfillCardCodes`).

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/api/customers/card/:code` | owner, cashier | Accepts `L360:K7QM2XRP`, `K7QM-2XRP` or `k7qm2xrp`. The code is checked for length and alphabet **before** any search (400 `BAD_CARD_CODE`). Looks only inside the cashier's own shop: another shop's card is 404 `CARD_NOT_FOUND`. Returns `{ customer }` shaped like a row of `GET /api/customers` |
| POST | `/api/portal/card/:businessId/reset` | customer | Gives the customer a new card code at that shop. The old QR stops working at once. Points are not touched |

At the counter: **Scan card** opens the camera (works on `localhost` and `https`), and the search box also accepts a code
typed or "typed" by a USB scanner (`L360:` prefix, or the code followed by Enter).

## Multi-branch (added 16 December 2026)

A business has one or more branches (business → branch). Every purchase and redemption stores the `branchId` where it
happened, every cashier works at one branch, and members' points stay ONE balance per business, shared by every branch.

**Branch rule.** A cashier's branch always comes from their user record: a `branchId` they send is ignored.
An owner belongs to the whole business and may send `branchId`; the server checks it is one of *their* open branches
(another business's branch is 404). Without one, the first open branch is used.

Plan limit: Free 1 open branch, Premium 3 (`403 PLAN_LIMIT`). A shop that drops to Free keeps its branches but cannot open more.

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/branches` | owner, cashier | – | Cashier: open branches. Owner: all, with cashiers, purchase count, `hasHistory`, `limit`, `open` |
| POST | `/api/branches` | owner | `{ name, address? }` | 201. 409 `BRANCH_EXISTS` for a name already used |
| PATCH | `/api/branches/:id` | owner | `{ name?, address?, status? }` | `status: "inactive"` switches it off: refused for the last open branch (`LAST_BRANCH`) or while cashiers work there (`BRANCH_HAS_CASHIERS`) |
| DELETE | `/api/branches/:id` | owner | – | Only a branch with no sales, redemptions or cashiers. Otherwise 409 `BRANCH_HAS_HISTORY` (switch it off instead) |
| POST | `/api/auth/staff` | owner | `{ name, email, password, branchId? }` | The cashier works at `branchId` (one of the owner's open branches) |
| PATCH | `/api/business/staff/:id/branch` | owner | `{ branchId }` | Moves a cashier. Past sales stay where they happened |
| POST | `/api/purchases` | owner, cashier | `{ customerId, amount, requestId, branchId? }` | Response includes `branch: { _id, name }` |
| POST | `/api/redemptions` | owner, cashier | `{ customerId, rewardId, requestId, branchId? }` | Counter redemption, recorded at the branch |
| POST | `/api/redemptions/:id/collect` | owner, cashier | `{ branchId? }` | A reward redeemed on a phone gets its branch when it is handed over |
| POST | `/api/customers` | owner, cashier | `+ branchId?, birthday?` | The member's `joinedBranchId` (for "new members" per branch) |
| GET | `/api/analytics/overview` | owner, cashier | `?period=30d&branch=<id>` | Owner: one branch or all. Cashier: always their own branch |
| GET | `/api/analytics/branches` | owner | `?period=30d` | Every branch side by side: sales, previous-period sales, purchases, average bill, points given and redeemed, new members, cashiers, share of sales |
| GET | `/api/analytics/counter` | owner, cashier | – | Cashier: their branch's figures and activity |
| GET | `/api/auth/me` | cashier | – | Adds `branch: { name, address, status }` |

Existing data: on start-up `migrateToBranches()` gives every business without a branch a "Main branch" and moves cashiers,
purchases, handed-over redemptions and members with no branch into it. It does nothing once that is done.

## Birthday campaign (added 16 December 2026, Premium)

On a member's birthday (the date in Sri Lanka), every shop they belong to that switched the campaign on gives them bonus
points once a year and sends a greeting through the normal messaging path (after saving; consent and plan rules apply;
a failed message never takes the points back).

- **Stored:** `customers.birthday = { day, month }` (no year); `businesses.birthdayCampaign = { enabled, bonusPoints, lastRun }`;
  one `point_bonuses` document per bonus `{ businessId, customerId, kind: "birthday", key: "<year>", points }`.
- **One-time key:** unique index `{ businessId, customerId, kind, key }`. Running the check twice, or again after a crash,
  pays nobody twice.
- **Points, not sales:** bonus points count in "points issued" (and towards tiers), never in sales totals.
- **29 February** birthdays are celebrated on 28 February in years without a 29th.

| Method | Path | Role | Body | Notes |
|---|---|---|---|---|
| PATCH | `/api/portal/birthday` | customer | `{ day, month }` or `{ day: null, month: null }` | 400 `BAD_BIRTHDAY` for a date that does not exist (30 Feb, 31 Apr) |
| PATCH | `/api/customers/:id` | owner, cashier | `+ birthday` | Same rules as the other details; a shared profile can only get a missing birthday |
| GET | `/api/business/birthday-campaign` | owner | – | `{ campaign, premium, upcoming }` (members with a birthday in the next 30 days) |
| PUT | `/api/business/birthday-campaign` | owner | `{ enabled?, bonusPoints? }` | Switching on needs Premium (`403 PREMIUM_REQUIRED`). Bonus 1–10,000 |
| POST | `/api/business/birthday-campaign/run` | owner | – | "Run birthday check now" for this shop. Returns `{ report: { date, checked, rewarded, skipped, messages, members } }` |
| GET / POST | `/api/cron/birthdays` | scheduler | header `Authorization: Bearer <CRON_SECRET>` | The daily check for every shop. 401 without the secret. A Vercel cron job sends the header itself |

Schedule: an always-on server (`npm run dev`, `npm start`) runs the check every day at `BIRTHDAY_HOUR` (default 8),
and once at start-up if that hour has passed (safe: one-time keys). `BIRTHDAY_SCHEDULE=off` stops it.

## Referral programme (added 16 December 2026, Premium)

Members bring friends. Each membership has its own 6-character code (like `K7Q-2MX`), valid only at the shop that issued
it. A friend who joins with the code gets welcome points straight away; the member who invited them gets points when the
friend makes their **first purchase**. Cashier only: customers cannot join with a code by themselves online.

- **Stored on each membership (`loyalty_accounts`):** `referralCode`; `referredBy` (the inviting membership);
  `referralReward` (points promised, fixed when the friend joins); `referralPaidAt`.
- **Stored on each business:** `referralProgramme = { enabled, referrerPoints, friendPoints, maxPerMember }` (defaults 50, 25, 10).
- **Points records (`point_bonuses`):** `referral_welcome` for the friend (key `"joined"`), `referral` for the member who
  invited them (key = the friend's membership id).

**Rules that keep it safe**
- Paid on the first purchase, not on sign-up, so invented members earn the inviter nothing.
- Paid once: inside the purchase transaction, `findOneAndUpdate({ _id, referralPaidAt: null }, { $set: { referralPaidAt } })`
  marks the link paid only if it is still unpaid, and the bonus key is unique.
- A code is searched only in the cashier's own shop (`{ businessId, referralCode }`); another shop's code is 404.
- No referring yourself (`SELF_REFERRAL`); only a new member of this shop can join with a code (an existing member is 409);
  at most `maxPerMember` friends per member (`REFERRAL_LIMIT`).
- The code is checked for shape before any search (`BAD_REFERRAL_CODE`), so an operator object never reaches MongoDB.
- Switching the programme off stops new codes being accepted. Friends who already joined still pay their inviter on their first purchase.

| Method | Path | Role | Body / query | Notes |
|---|---|---|---|---|
| GET | `/api/customers/referral/:code` | owner, cashier | – | "Whose code is this?" `{ referrer: { firstName }, friendPoints, referrerPoints }`. 404 `REFERRAL_NOT_FOUND`, 409 `REFERRALS_OFF` / `REFERRAL_LIMIT` |
| POST | `/api/customers` | owner, cashier | `+ referralCode?` | New membership + welcome points in one transaction. Response `referral: { referrerName, welcomePoints, referrerPoints }` |
| POST | `/api/purchases` | owner, cashier | – | On a referred member's first purchase the response has `referral: { referrerName, points }` and the inviter gets a message |
| GET | `/api/customers/:id` | owner, cashier | – | `referral: { code, invitedBy: { name, paidAt, reward }, friends: { joined, paid, waiting, earned } }` |
| GET | `/api/business/referral-programme` | owner | – | `{ programme, premium, stats: { joined, paid, waiting, pointsGiven, top } }` |
| PUT | `/api/business/referral-programme` | owner | `{ enabled?, referrerPoints?, friendPoints?, maxPerMember? }` | Switching on needs Premium (`403 PREMIUM_REQUIRED`). Points 1–10,000 (friend 0–10,000), friends 1–100 |
| GET | `/api/portal/me` | customer | – | Each membership has `referral: { code, live, friendPoints, referrerPoints, maxPerMember, invitedBy, friends }` (other members by first name only) |

Memberships created before the programme get a code once, on start-up (`backfillReferralCodes`).


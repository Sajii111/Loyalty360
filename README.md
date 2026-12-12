# Loyalty360

A multi-tenant customer loyalty and rewards SaaS for small businesses, built for the NIBM NoSQL Hackathon 2026.
Shops give points for purchases, customers redeem rewards, owners see live analytics, and Premium is billed through Polar (sandbox), with WhatsApp updates sent through Twilio.

![Architecture](docs/architecture.png)

## Team

| Member | Role | Owns |
|---|---|---|
| Sewmini Dissanayake | Team lead, backend & integrations | `backend/routes`, `middleware`, `services` (except analytics), `webhooks`, README, AI_USAGE, test cases |
| Sajitha _(surname)_ | Frontend / UI | `frontend/`, screenshots |
| Sankha _(surname)_ | Database engineer | `backend/models`, `backend/services/analytics.js`, `database/`, Atlas setup, Compass evidence |

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, Framer Motion, Recharts |
| Backend | Node.js 20+, Express 5 |
| Database | MongoDB Atlas, Mongoose 9 (transactions need a replica set: Atlas has one) |
| Auth | JWT, bcrypt password hashes, role-based access (admin, owner, cashier, customer) |
| Billing | Polar **sandbox** checkout + signed webhooks (`@polar-sh/sdk`) |
| Messaging | Twilio WhatsApp Sandbox |
| Testing | Jest, Supertest, Postman |

## How multi-tenancy works

One shared database. Every tenant-owned document has a `businessId`.
`middleware/auth.js → tenantScope` loads the logged-in user from MongoDB and sets `req.businessId` from **their record**.
No route reads a business id from the URL, query or body, so changing an id in the URL returns `404`.
A customer can belong to many businesses; each membership is its own `loyalty_accounts` document with its own balance.

## Database design

| Collection | Purpose | Key indexes |
|---|---|---|
| `users` | Logins for all roles | `email` unique |
| `businesses` | Tenants, **embedded** `loyaltyRules` | – |
| `customers` | Person profile (synthetic data only) | `phone` unique |
| `loyalty_accounts` | Customer ↔ business membership, balance, consent | `{businessId, customerId}` **unique** |
| `transactions` | Purchases (money in integer cents) | `{businessId, createdAt:-1}`, `{businessId, requestId}` unique |
| `rewards` | Rewards per business | `{businessId, status, requiredPoints}` |
| `redemptions` | Redeemed rewards | `{businessId, requestId}` unique |
| `subscriptions` | Plan state, written only by verified webhooks | `businessId` unique |
| `payments` | Polar orders | `polarOrderId` unique |
| `notifications` | WhatsApp messages + provider status | `{eventType, relatedId, channel}` unique |
| `webhook_events` | Processed webhook ids | `{provider, providerEventId}` unique |

**Consistency**
- Purchase: insert transaction + `$inc` balance in one MongoDB transaction.
- Redemption: `updateOne({ availablePoints: { $gte: cost } }, { $inc: -cost })` + insert redemption in one transaction, so the balance can never go negative.
- Every purchase/redemption carries a `requestId` (UUID from the browser). A unique index stops double counting.

**Aggregation pipelines** (`backend/services/analytics.js`, runnable copy in `database/aggregations.js`)
1. Sales totals: `$match → $group → $project`
2. Points issued vs redeemed: `$unionWith` transactions + redemptions
3. Top customers: `$group → $sort → $limit → $lookup customers`
Premium adds daily sales (`$dateToString`) and most redeemed rewards.

## Run it locally

Requirements: Node.js 20+, a MongoDB Atlas cluster, and (for integrations) Polar sandbox, Twilio and ngrok accounts.

```bash
# 1. Backend
cd backend
npm install
cp ../.env.example .env        # then fill in MONGODB_URI and JWT_SECRET at least
npm run seed                   # 2 businesses, 10 customers, 5 rewards each
npm run dev                    # http://localhost:5000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                    # http://localhost:5173
```

Seed logins (password `Password123!`): `admin@loyalty360.lk`, `owner@abc.lk`, `cashier@abc.lk`, `owner@royal.lk`, `cashier@royal.lk`, `nimali@example.com` (customer).

Tip: for a quick local run without Twilio, set `MESSAGING_PROVIDER=log` (messages print to the console). Use `twilio` for the demo.

### Polar sandbox setup
1. Create an organization at [sandbox.polar.sh](https://sandbox.polar.sh).
2. Products → create **Premium**, recurring monthly, $9.99. Copy the product id → `POLAR_PREMIUM_PRODUCT_ID`.
3. Settings → Developers → create an organization access token (scopes: checkouts write) → `POLAR_ACCESS_TOKEN`.
4. Start ngrok: `ngrok http 5000`. Copy the https URL.
5. Settings → Webhooks → add endpoint `https://<ngrok>/api/webhooks/polar`, format **Raw**, events: `subscription.*` and `order.paid`. Copy the secret → `POLAR_WEBHOOK_SECRET`.
6. In the app: Plan & billing → Upgrade with Polar → pay with `4242 4242 4242 4242`, any future date, any CVC.
7. Premium turns on only after the signed `subscription.active` webhook arrives.

### Twilio WhatsApp sandbox setup
1. Twilio Console → Messaging → Try it out → Send a WhatsApp message.
2. From each test phone, send the `join <code>` message to the sandbox number.
3. Fill `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM=whatsapp:+14155238886`.
4. Set `PUBLIC_BASE_URL` to your ngrok URL so Twilio can report delivery status.
5. Messages are sent only when the business is Premium **and** the customer has consented.

## API
See [docs/api-documentation.md](docs/api-documentation.md) and the Postman collection in `docs/`.

## Tests
```bash
cd backend
npm test                                     # unit + webhook signature tests
MONGODB_URI_TEST="<atlas uri>/loyalty360_test" npm test   # + full integration flow
```
Manual checklist with expected results: [docs/test-cases.md](docs/test-cases.md).

## Project structure
```
loyalty360/
  frontend/            React app (owner/cashier dashboard, customer portal, admin)
  backend/
    models/            11 Mongoose schemas + indexes
    routes/            REST endpoints
    middleware/        auth, roles, tenant scope, errors
    services/          points, loyalty transactions, analytics, Polar, messaging
    webhooks/          Polar + Twilio handlers (signature verified)
    tests/
  database/            seed.js, sample-data.json, indexes.js, aggregations.js, crud-examples.js
  docs/                architecture, API docs, test cases, Postman collection, screenshots
```

## Security notes
- Passwords hashed with bcrypt; JWT expires after 8 hours; login is rate limited.
- All ids from clients are validated as ObjectIds (blocks `{"$gt": ""}` injection).
- Webhooks verified with the provider signature; duplicates ignored.
- `POLAR_ENVIRONMENT` must be `sandbox` or the server refuses to start.
- `.env` is git-ignored. Never commit tokens, passwords or real phone numbers.

## Known limitations
- SMS provider not implemented (WhatsApp only, which the brief allows).
- Twilio sandbox only delivers to numbers that joined the sandbox and may restrict free-form messages outside the 24-hour window.
- Enterprise plan and multiple branches are not implemented (optional in the brief).
- Customer portal accounts are created only for emails a business has already registered.

# Test cases

Automated: `cd backend && npm test` (unit + webhook tests always run; integration tests run when `MONGODB_URI_TEST` is set).
Manual: Postman collection `docs/Loyalty360.postman_collection.json` + the web app.

| # | Test (from the brief) | How | Expected | Automated test | Result |
|---|---|---|---|---|---|
| 1 | Two businesses registered | Register ABC + Royal | Independent tenant records | integration: *two businesses are independent tenants* | ☐ |
| 2 | Unauthorized tenant request | Royal token → `GET /customers/<ABC customer id>` | 404, no data | integration: *cannot read … changing the id* | ☐ |
| 3 | Purchase Rs. 5,000 at 1/100 | `POST /purchases` | 50 points | unit + integration | ☐ |
| 4 | Duplicate purchase request | Same `requestId` twice | `duplicate: true`, balance unchanged | integration | ☐ |
| 5 | Negative purchase amount | `amount: -100` | 400 rejected | unit + integration | ☐ |
| 6 | Valid reward redemption | Enough points | Balance reduced, history row | integration | ☐ |
| 7 | Insufficient points / inactive reward | | 400 `INSUFFICIENT_POINTS` / `REWARD_INACTIVE`, balance unchanged | integration | ☐ |
| 8 | Duplicate loyalty account | Add same phone twice | 409 (unique index) | integration | ☐ |
| 9 | Polar sandbox checkout | Upgrade → pay with 4242… | Premium only after verified webhook | manual | ☐ |
| 10 | Canceled checkout / invalid signature | Cancel on Polar page; forged signature | Plan unchanged; 403 | webhook test | ☐ |
| 11 | Duplicate webhook | Redeliver same event in Polar dashboard | No duplicate payment | webhook test | ☐ |
| 12 | Messaging test | Premium + consent → purchase | Twilio SID + status stored | manual | ☐ |
| 13 | Opt-out / messaging failure | Opt out, or wrong number | `skipped`/`failed`, purchase still valid | manual + integration | ☐ |
| 14 | Dashboard refresh | Add purchase → Refresh | Numbers change (live aggregation) | integration | ☐ |
| 15 | NoSQL injection | `customerId: {"$gt": ""}` | 400 | unit | ☐ |
| 16 | Deactivated tenant | Admin deactivates ABC → ABC owner calls API | 403 | manual | ☐ |
| 17 | Cashier permissions | Cashier → `POST /rewards` | 403 | manual | ☐ |

Tick ☐ → ☑ and add a screenshot to `docs/screenshots/` for each manual test.

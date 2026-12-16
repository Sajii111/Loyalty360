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
| 9 | Polar sandbox checkout | Upgrade → pay with 4242… | Premium only after verified webhook | manual | ☑ 13 Dec |
| 10 | Canceled checkout / invalid signature | Cancel on Polar page; forged signature | Plan unchanged; 403 | webhook test | ☑ 13 Dec |
| 11 | Duplicate webhook | Redeliver same event in Polar dashboard | No duplicate payment | webhook test | ☑ 13 Dec |
| 12 | Messaging test | Premium + consent → purchase | SMS received from Notify.lk, status `sent` stored (Twilio trials are unavailable in Sri Lanka) | manual + notifylk unit test | ☑ 13 Dec |
| 13 | Opt-out / messaging failure | Opt out, or wrong number | `skipped`/`failed`, purchase still valid; Retry re-sends the same message | manual + integration | ☑ 13 Dec |
| 14 | Dashboard refresh | Add purchase → Refresh | Numbers change (live aggregation) | integration | ☐ |
| 15 | NoSQL injection | `customerId: {"$gt": ""}` | 400 | unit | ☐ |
| 16 | Deactivated tenant | Admin deactivates ABC → ABC owner calls API | 403 | manual | ☐ |
| 17 | Cashier permissions | Cashier → `POST /rewards` | 403 | manual | ☐ |
| 18 | QR card: scan own member | Wallet → Show my card QR → New purchase → Scan card | Member selected, purchase continues as normal | integration + manual | ☐ |
| 19 | QR card: other shop's card | Royal cashier scans an ABC card (`GET /customers/card/<code>`) | 404 "No member of this shop has that card" | integration | ☐ |
| 20 | QR card: malformed / injected code | `GET /customers/card/not-a-code` | 400 `BAD_CARD_CODE`, no database search | unit + integration | ☐ |
| 21 | QR card: lost card | Wallet → Member card → New code → scan the old QR | Old code 404, new code works, points unchanged | manual | ☐ |
| 22 | USB scanner / typed code | Type `L360:<code>` or `K7QM-2XRP` + Enter in the search box | Member selected | manual | ☐ |

Tick ☐ → ☑ and add a screenshot to `docs/screenshots/` for each manual test.

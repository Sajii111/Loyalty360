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
| 23 | Branches: plan limit | Free shop → Settings → Branches → Add a branch | 403 "Your plan allows 1 open branch" | integration | ☐ |
| 24 | Branches: cashier's branch from the login | Kandy cashier records a sale while sending `branchId` of Main branch | Sale saved at Kandy | unit + integration | ☐ |
| 25 | Branches: tenant isolation | Royal owner sends ABC's `branchId` (sale or `?branch=` report) | 404 | unit + integration | ☐ |
| 26 | Branches: shared points | Earn at Main branch, redeem at Kandy | One balance; each record shows its branch | manual | ☐ |
| 27 | Branches: compare and filter | Overview → All branches / one branch | Per-branch sales, purchases, average bill, points | integration + manual | ☐ |
| 28 | Branches: history kept | Delete a branch with sales; switch off a branch with cashiers | 409 `BRANCH_HAS_HISTORY` / `BRANCH_HAS_CASHIERS` | integration | ☐ |
| 29 | Birthday: Free shop | Free owner switches birthday points on | 403 `PREMIUM_REQUIRED` | integration | ☐ |
| 30 | Birthday: bonus once a year | Member's birthday = today → Run birthday check now → run again | First run +50 points and greeting; second run "already rewarded", balance unchanged | unit + integration + manual | ☐ |
| 31 | Birthday: points, not sales | After the bonus, Overview | Points issued +50 ("from birthdays"), sales unchanged | integration | ☐ |
| 32 | Birthday: date checks | Birthday 30 February; server at 11:59 p.m. and 12:01 a.m. Sri Lanka time; 29 Feb in 2027 | 400; dates in Colombo time; celebrated 28 Feb | unit | ☐ |
| 33 | Birthday: consent | Member opted out of messages | Gets the points, message `skipped` | manual | ☐ |
| 34 | Birthday: scheduler secret | `GET /api/cron/birthdays` without the secret | 401 | integration | ☐ |
| 35 | Referral: friend joins with a code | Settings → Referral programme on → Add customer with Nimali's code | New member gets 25 welcome points; Nimali gets nothing yet | integration + manual | ☐ |
| 36 | Referral: paid on first purchase, once | Record the friend's first purchase, then a second | Nimali +50 once, message sent; second purchase pays nothing | unit + integration | ☐ |
| 37 | Referral: another shop's code | Royal signs up someone with an ABC code | 404 `REFERRAL_NOT_FOUND` | integration | ☐ |
| 38 | Referral: own code / limit | Use a member's own code; use a code past "friends per member" | 400 `SELF_REFERRAL`; 409 `REFERRAL_LIMIT` | unit + integration | ☐ |
| 39 | Referral: malformed or injected code | `referralCode: {"$gt": ""}` or `ABC` | 400 `BAD_REFERRAL_CODE`, no database search | unit | ☐ |
| 40 | Referral: wallet | Customer wallet → Invite friends | Code, Copy code, Share on WhatsApp, friends joined and points earned | manual | ☐ |

Tick ☐ → ☑ and add a screenshot to `docs/screenshots/` for each manual test.

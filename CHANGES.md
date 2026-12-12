# Changes: dashboards, landing page and dark mode (December 2026)

Run `npm install` in `frontend` after pulling: new packages are `gsap`, `@gsap/react`, `canvas-confetti`, `@base-ui/react`, `@number-flow/react`, `sonner`, and (12 December, afternoon) the self-hosted fonts `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` and `@fontsource-variable/archivo`. The backend needs no new packages.

## Backend, for review

**Sewmini (routes and services)**
- `routes/portal.js`: profile, visits and codes in `/me`; redeem from the phone; edit profile; delete account with a typed name.
- `routes/redemptions.js`: codes, find by code, hand over once, waiting list.
- `routes/admin.js`: overview by period; rename and delete businesses; users list, add, edit, delete with guards.
- `routes/billing.js`: cancel and resume Premium (Polar `cancel_at_period_end`).
- `routes/auth.js`: change password; records the last sign-in; `PATCH /me` lets owners, cashiers and admins change their name and sign-in email; sign-up refuses an email address as the business name.
- `routes/business.js`: owners rename the business or change its category (`PATCH /`), remove a cashier (`DELETE /staff/:id`) and delete the business (`DELETE /`), each delete with a typed name.
- `routes/analytics.js`: `GET /counter`, and `GET /overview?period=` for the owner's dashboard.
- `services/codes.js` (new): six-character redeem codes.
- `services/accounts.js` (new): typed-name check, business name and category checks (an email address is refused as a name), delete a customer (keeps history), delete a business (revokes Polar first).
- `services/loyalty.js`: redeem creates a code, counter redemptions are collected at once, clearer "not enough points" message.
- `services/polar.js`: `setCancelAtPeriodEnd`, `revokeSubscription`.
- `tests/new-endpoints.check.js` (new) and `npm run test:endpoints` in `package.json`.

**Sankha (models and analytics)**
- `models/Redemption.js`: `code`, `source`, `collectedAt`, `collectedBy` and two indexes.
- `models/Customer.js`: `deletedAt`. `models/User.js`: `lastLoginAt`.
- `services/reports.js` (new): totals, series, top businesses, platform overview, counter summary.
- `services/periods.js` (new): Today, 7 days, 30 days and All time in Sri Lanka time.

Run `npm run seed` once after pulling, so the new indexes are built.

## Frontend

- Landing page at `/`: 3D member cards in the hero, a pinned scroll film of one purchase (GSAP ScrollTrigger), the three roles, pricing and questions.
- Customer wallet (`/portal`) and account (`/portal/account`): redeem rewards with a code, edit details, change password, delete the account by typing your name.
- Cashier counter (`/dashboard` for cashiers, `/dashboard/counter` for owners): today against yesterday, hand over rewards by code, your shift, quick customer search.
- Admin console (`/admin`): overview by period, businesses (rename, switch off, delete by typed name), users (add, edit, delete).
- Plan & billing: cancel Premium at period end, or keep it.
- Dark mode everywhere, with the toggle in every header.
- Smooth scrolling across the app (Lenis): mouse and trackpad glide, touch and reduced motion keep native scrolling.
- Owner overview by period (Today, 7 days, 30 days, All time) with comparisons; a refreshed sidebar, page headers, sign-in, customers and settings.
- `src/pages/admin/Admin.jsx` and `src/pages/portal/Portal.jsx` are no longer used and can be deleted.

### 12 December
- One layout for the dashboard, the admin console and the wallet: a dark frame with the page on a light sheet. Sections sit on the sheet with space and hairlines between them instead of a white box each (`Section`, `StatRow`, `Well`, `RowMenu` in `components/ui.jsx`; `Sheet`, `PhoneMenu` in `components/AppShell.jsx`).
- Settings for owners: rename the business, change its category, the points rule as a sentence, the team with sign-in times and "Remove from team", your own name and sign-in email, change password, and "Delete business" with the typed name. Cashiers get "Your account" with their own details and password.
- Counter: the two jobs first (start a purchase, collect a reward code); the waiting list only appears when something waits; recent activity shows six items with "Show all".
- Rewards: a menu-style list (name, dotted leader, points) with Redeem and a "…" menu for Edit, Switch off and Delete.
- Customers: a one-line summary, a WhatsApp filter, an open table, and the member drawer on Base UI (focus stays inside, Escape and a swipe close it).
- Wallet: a larger hero on the dark frame with the next reward's progress, rewards as tickets in a grid, activity and "Your numbers" on the sheet.
- Every page change settles in from a few pixels below (`components/PageTransition.jsx`); switching light and dark crossfades (View Transitions, where the browser has them).
- The sign-up form marks its fields for autofill (`organization`, `name`, `username`), so browsers stop putting an email address into "Business name".
- New file `components/settings.jsx` (settings rows and the password form, shared by Settings and the wallet's account page).

### 12 December, afternoon

**Backend, for review**
- Sewmini: `routes/customers.js`: edit a member (`PATCH /:id`, mainly to add a missing email) and remove a member from the programme (`DELETE /:id`, owners, typed name); tiers on the list and the member view. `routes/business.js`: `PUT /tiers`. `routes/purchases.js`: the response says when a purchase moves someone up a tier. `routes/portal.js`: each membership carries its tier. `routes/rewards.js`: `redeemedCount` on each reward. `services/tiers.js` (new): the tier rules. `services/accounts.js`: `removeMember` (one transaction; anonymises a walk-in customer who belongs to no other shop).
- Sankha: `models/Business.js`: `tiers` (Silver 250, Gold 1,000, Platinum 2,500 by default). `services/analytics.js`: best customers are current members only, with `totalEarned`.
- `tests/new-endpoints.check.js`: test 17 covers editing, removing and tiers; test 11 now expects a removed customer to drop out of best customers. 17 of 17 pass.

**Frontend**
- Customers: "Edit details or add email" in each row's menu and in the member drawer (locked when the customer has their own wallet, email only when they also belong to another shop), "Remove from programme" for owners with the typed name, a tier column and a filter by tier.
- Tiers: Bronze, Silver, Gold and Platinum on lifetime points. Owners set where each starts in Settings. The wallet card takes the tier's metal and says how many points to the next tier; the checkout receipt says when a customer has just moved up.
- Rewards for owners and cashiers are voucher cards in a grid, each with how many times it has been redeemed.
- New logo: a U-turn with a point (the customer coming back), in the header, the rail and the favicon.
- The dashboard and admin sidebar is a glass rail: icons only until you point at it or reach it with the keyboard, then it opens over the page. "Keep it open" pins it.
- Landing page rebuilt: a new hero ("Rewards that bring them back") with the four tier cards standing in a hole in the page. They climb out of it when the page opens; as you scroll they sink back in, and the hole opens into the film of one purchase, which now fills the screen. Then the sections alternate white and green (how it works, why shops choose it, tiers, pricing, questions, the closing call) and the footer sets the name large. The header tucks away while you read down and comes back when you scroll up.
- The hero's four tier cards stand in front of the dark green card, which has a thin light outline like the cut edge of a hole. When you scroll, they go into it one after another, front card first, each starting soon after the one ahead: a card straightens over the middle of the green card, slides down inside it while keeping its place in front, and is gone past its bottom edge, with no fading. The last card is in before the headline has faded, then the green card itself opens into the film. The headline lines stay aligned at every screen size, and the floating objects show from 1280 pixels wide.
- Smoother scrolling: Lenis now follows the wheel (lerp) instead of a fixed glide, and on the landing page it runs on GSAP's frame so the pinned scenes and the page move together.
- Fonts are installed with the app instead of loaded from Google: Geist for text and headings, Archivo Condensed for the big landing lines, Geist Mono for codes.


# GatedPulse: an invitation-only marketplace

[![CI](https://github.com/anujranadshala-dev/gated-market-place/actions/workflows/ci.yml/badge.svg)](https://github.com/anujranadshala-dev/gated-market-place/actions/workflows/ci.yml)

GatedPulse is a full-stack marketplace for **private, invite-only stores**. Merchants invite their best customers, gate premium products behind loyalty tiers, and run every order from packing to delivery. Shoppers see only the stores that invited them. As their spend grows, rarer products unlock.

| | Live demo | Stack |
|---|---|---|
| 🛍️ **Shopper portal** | [gated-market-place-client-portal.vercel.app](https://gated-market-place-client-portal.vercel.app) | React 19 · Redux Toolkit · React Router 7 · Motion |
| 🧭 **Merchant & admin console** | [gated-market-place-admin-portal.vercel.app](https://gated-market-place-admin-portal.vercel.app) | Angular 22 · Signals · zoneless · standalone components |
| ⚙️ **API** | [gated-market-place-backend.vercel.app/api/meta](https://gated-market-place-backend.vercel.app/api/meta) | Node · Express · MongoDB/Mongoose · Zod · Vitest |

Both portals use Tailwind CSS 4, support light and dark mode, and work on mobile.

> **Try it in 10 seconds.** Every login screen has one-click demo accounts, so you never have to type a password. Demo data resets automatically every day, so feel free to change anything.

<p align="center">
  <img src="docs/screenshots/shop-store.png" alt="Shopper portal: a store catalogue with tier-locked products" width="49%" />
  <img src="docs/screenshots/admin-dashboard.png" alt="Merchant console: dashboard" width="49%" />
</p>

---

## A two-minute tour

1. **Open the shopper portal and choose _Aanya_ (Bronze).** She was invited to two stores. Some products are blurred and locked, with a note saying which tier unlocks them. Open one to see how much more she needs to spend.
2. **Sign out and choose _Meera_ (VIP Black).** Every product is unlocked and her prices are 15% lower. Add something to the bag and check out. The server reprices the bag, applies her discount, GST and shipping, and splits a multi-store bag into one order per store.
3. **Open the console and choose _Store owner_.** You're Kabir from Maison Noir. Meera's order is waiting under **Orders → To pack**. Mark it packed.
4. **Sign out and choose _Platform admin_.** The packed order now sits on the **Logistics board**. Dispatch it with a carrier and tracking number, then confirm delivery.
5. **Back in the shopper portal**, Meera's order shows each step with its tracking details, and her lifetime spend has gone up.

<p align="center">
  <img src="docs/screenshots/admin-logistics.png" alt="Platform admin: logistics board" width="49%" />
  <img src="docs/screenshots/shop-orders.png" alt="Shopper portal: order tracking" width="49%" />
</p>

## Features

**Shoppers** (React)
- Invitation-only access: a shopper sees only the stores that invited them, and a suspended store disappears.
- Four tiers: Bronze → Silver (₹2.5L lifetime spend) → Gold (₹10L) → VIP Black (by invitation). Tiers bring 0/5/10/15% member pricing, free shipping from Gold, and access to locked products. Promotions happen automatically and tiers never go down.
- A bag that spans several stores, with checkout totals computed by the server, saved addresses and order notes.
- **Razorpay payments** (UPI, cards, netbanking) in test or live mode, or cash on delivery. Without Razorpay keys, UPI and card payments are simulated so the demo works with zero setup.
- Order tracking with a progress bar, carrier and tracking number, and full status history. Online orders show their payment state (*Awaiting payment*, *Paid*, *Refunded*, *Not paid*) and Razorpay payment ID. Shoppers can cancel until an order is packed; cancelling restores stock and lifetime spend, and refunds online payments.
- First sign-in forces a password change away from the one-time password. Shoppers can edit their profile, manage addresses and use dark mode.

**Store owners** (Angular)
- Dashboard with revenue over the last 14 days, order pipeline, tier mix, top products and action cards ("1 order to pack").
- Product catalogue with a live shopper preview, tier gating, stock and low-stock alerts, auto-generated SKUs and featured items.
- Customer invitations that show one-time credentials (and email them when SMTP is configured), plus tier upgrades, revoke/restore, password reset and removal.
- Packing station: mark orders packed or cancel them. Online orders can't be packed until they're paid, and the order drawer shows the Razorpay payment and refund IDs. Store branding (banner, logo, accent colour) has a live preview.

**Platform admin** (Angular)
- Platform analytics with a per-store filter.
- **Logistics board**, a kanban from merchant → ready to dispatch → out for delivery → delivered.
- Store onboarding: creating a store also creates its owner's login and shows the credentials once. Admins also set the plan, suspend stores and delete them.
- An accounts overview of every admin, owner and shopper.

## Architecture

```mermaid
flowchart LR
    subgraph Vercel
      S["Shopper portal<br/>React · Vite"]
      A["Merchant console<br/>Angular · Vite"]
      API["Express API<br/>serverless function"]
      C(("Daily cron<br/>demo reset"))
    end
    S -- "/api/* rewrite<br/>(first-party cookies)" --> API
    A -- "/api/* rewrite<br/>(first-party cookies)" --> API
    C -- "GET /api/demo/reset" --> API
    API --> DB[("MongoDB Atlas")]
    S -. "Checkout.js" .-> RZP["Razorpay"]
    API -- "orders · refunds" --> RZP
    RZP -- "webhook" --> API
```

**Decisions worth noting**

- **Same-origin API.** Each portal proxies `/api/*` to the backend: Vercel rewrites in production, the Vite proxy in development. Auth cookies are therefore first-party, which matters now that browsers block third-party cookies. Sessions use httpOnly JWT cookies: a 15-minute access token and a 7-day refresh token. Tokens are typed, so a refresh token can't be used as an access token, and both frontends refresh silently and replay the failed request.
- **The server is the source of truth for money.** The browser sends only product IDs and quantities. Prices, tier discounts, 18% GST and shipping are computed server-side. Stock is reserved atomically and rolled back if any line fails.
- **Role and tenant isolation is enforced on every query.** Store owners are scoped to their own store. Shoppers see only their invited stores and their own orders. Each order transition is limited to the role that owns that step (owner: pack; platform: dispatch and deliver).
- **A safe public demo.** Demo accounts can't be locked out, can't change their passwords, and can't be deleted. The demo admin sees only demo stores, never real data. Anything a visitor creates is flagged as sandbox data, and a daily Vercel Cron job wipes it and reseeds.
- **Payments are verified on the server.** Checkout places the store orders with stock held and payment pending, then opens one Razorpay order for the total. An order only becomes *Paid* when the server verifies Razorpay's HMAC signature, and only then does it count toward lifetime spend and tier promotion. A webhook confirms payments even if the browser closes mid-payment. Closed or failed checkouts release their stock immediately, and unpaid ones expire after 30 minutes. Cancelling a paid order refunds that order's share through Razorpay. Stores can't pack an order until it's paid.
- **Security basics.** Helmet, CSRF tokens on console mutations, login rate limiting with account lockout, bcrypt hashing (legacy hashes upgrade on login), Zod validation on every input, and a clean JSON error shape.

## Run it locally

You need Node 22+. **You don't need a database:** `npm run demo` starts the API against an in-memory MongoDB that is already seeded.

```bash
npm install
npm run demo
```

| App | URL |
|---|---|
| Shopper portal | http://localhost:3001 |
| Merchant console | http://localhost:3000 |
| API | http://localhost:5000/api/meta |

To use your own MongoDB instead, copy `backend/.env.example` to `backend/.env`, fill in `MONGO_DB` and `JWT_SECRET`, then run:

```bash
npm run seed   # creates or refreshes the demo accounts and stores; other data is untouched
npm run dev    # API + both portals with hot reload
```

## Test credentials

`npm run seed` (and `npm run demo`) creates the accounts below. **All of them use the password `Demo@1234`.** Both login pages also have one-click buttons for them.

### Merchant & admin console: http://localhost:3000

Sign in with the email address.

| Role | Email | Store | Use it to test |
|---|---|---|---|
| Platform admin | `admin@gatedpulse.example` | All demo stores | Logistics board (dispatch → deliver), store onboarding, plans and suspension, accounts, platform analytics |
| Store owner | `owner@maisonnoir.example` | Maison Noir (fashion) | Packing orders, products and tier gating, inviting customers, store branding |
| Store owner | `owner@aurumaudio.example` | Aurum Audio (audio) | Store isolation: they see only their own products, orders and customers |
| Store owner | `owner@terraandco.example` | Terra & Co. (home) | Same as above, for a third store |

### Shopper portal: http://localhost:3001

Sign in with the username (or the email in brackets).

| Shopper | Username | Tier | Invited to | Use it to test |
|---|---|---|---|---|
| Aanya Iyer | `aanya` (`aanya@shopper.example`) | 🥉 Bronze | Maison Noir, Aurum Audio | Locked products, "spend ₹X more to unlock", an uninvited store staying hidden, no discount + ₹199 shipping under ₹5,000 |
| Kavya Reddy | `kavya` (`kavya@shopper.example`) | 🥈 Silver | Maison Noir, Terra & Co. | 5% member price. **Automatic promotion:** she is ₹40,000 short of Gold, so buying the *Aviator Leather Jacket* makes her Gold and unlocks Gold products straight away |
| Rohan Mehta | `rohan` (`rohan@shopper.example`) | 🥇 Gold | All three stores | 10% off, free shipping, Gold-only products |
| Meera Nair | `meera` (`meera@shopper.example`) | 🖤 VIP Black | All three stores | 15% off, every product unlocked, the longest order history |

### What's in the test data

| | |
|---|---|
| **Stores** | 3 active stores, each with its own owner, branding and 8 products |
| **Products** | 24 in total: open to everyone, Silver, Gold and VIP Black tiers. Includes one sold-out item (*Noir Polarised Sunglasses*) and several low-stock items |
| **Orders** | 19 across the last two weeks, covering every status: Pending, Packed, Out for delivery (with carrier and tracking number), Delivered and Cancelled. Payments are a mix of UPI, card and cash on delivery |
| **Dashboards** | Two weeks of revenue for the charts. Each owner has orders to pack, and the admin's logistics board has cards in every column |

### Razorpay test payments

Online payments switch on when the backend has Razorpay **test** keys (see [Payments](#payments-razorpay)). Checkout then offers **Pay online** and shows these details in a test-mode box, where each card can be copied with one tap. No real money moves.

**Indian test cards** (from [Razorpay's test card list](https://razorpay.com/docs/payments/payments/test-card-details/)). Use any future expiry date and any CVV. If an OTP is asked for, any 4–10 digits work.

| Network | Card number | Type |
|---|---|---|
| Visa | `4100 2800 0000 1007` | Debit |
| Mastercard | `5555 5100 0008 1006` | Credit |
| RuPay | `6527 6589 0000 1005` | Credit |
| Mastercard | `5180 2872 0009 1001` | Prepaid |

After you enter the card, Razorpay may offer to save it (choose either option). A demo bank page then opens: click **Success** to pay, or **Failure** to see a failed payment.

| Other methods | Test details |
|---|---|
| UPI | `success@razorpay` (pays) · `failure@razorpay` (fails) |
| Netbanking | Pick any bank, then click **Success** or **Failure** on the demo bank page |
| Declined card | `4100 2800 0006 0003` (Visa), then choose **Failure**: Razorpay reports *card declined* |

> Older guides use `4111 1111 1111 1111`, which is no longer on Razorpay's test card list. Use the Indian cards above. The Visa debit card was used to check this project's checkout end to end.

### Good test runs

1. **Full order lifecycle:** order as `meera` → pack it as `owner@maisonnoir.example` (Orders → To pack) → dispatch and deliver it as `admin@gatedpulse.example` (Logistics) → watch the tracker update in Meera's Orders tab.
2. **Tier gating:** open Maison Noir as `aanya` (Gold items locked) and then as `rohan` (unlocked, 10% off).
3. **Auto-promotion:** as `kavya`, buy the Aviator Leather Jacket. Her badge changes to Gold and the Meridian watch unlocks.
4. **Cancellation:** cancel a *Placed* order as a shopper. Stock returns and lifetime spend goes back down. Orders that are already packed can't be cancelled.
5. **Invitations:** as a store owner, invite a customer (Customers → Invite). The one-time credentials it shows work in the shopper portal, which then asks the new customer to set their own password.
6. **Store isolation:** sign in as `owner@aurumaudio.example` and confirm Maison Noir's orders and customers never appear.
7. **Online payment (Razorpay test mode):** as `meera`, choose **Pay online** and pay with the Visa test card `4100 2800 0000 1007` (or Netbanking → any bank → **Success**). The order shows *Paid* with its payment ID in both portals. Try again and close the payment window, and the order is cancelled with nothing charged. Cancel a paid order, and the refund appears in your Razorpay test dashboard.

**Notes**
- Demo accounts can't change their password or be deleted, so the shared logins keep working for everyone.
- Re-running `npm run seed` resets the demo data to this exact state. It only replaces demo records, so real stores and accounts are never touched.
- Use a **dedicated database** for this app, e.g. `.../gatedpulse?...` in `MONGO_DB`. Its collections (`products`, `orders`, …) have common names that could clash with another project in the same database.

## Quality checks

```bash
npm test            # 59 API tests: Vitest + Supertest against in-memory MongoDB
npm run typecheck   # strict TS everywhere, plus strict Angular template checking
npm run lint
npm run build
```

The tests cover what matters most: shoppers can't see another customer's orders, the server ignores prices sent by the browser, tier gating, overselling, splitting a cart by store, automatic promotion, cancellation and restocking, the full fulfilment pipeline, store-owner isolation, the demo admin's sandbox, and cron authentication. The 16 payment tests run against a fake Razorpay API and cover signature checks (forged signatures rejected), idempotent confirmation, webhooks, closed and expired checkouts, late payments being refunded, refunds on cancellation, and promotion only after payment.

**CI:** [GitHub Actions](.github/workflows/ci.yml) runs on every push and pull request. Three jobs run in parallel, one per app:

| Job | Steps |
|---|---|
| API | type-check, lint, 59 tests (in-memory MongoDB), build |
| Admin portal | strict Angular template type-check, lint, build |
| Shopper portal | type-check, lint, build |

Each job uploads its build output as an artifact. A final **CI passed** check succeeds only when all three do, so it is the one status to require before merging.

## Payments (Razorpay)

1. Create a free account at [razorpay.com](https://razorpay.com), switch the dashboard to **Test mode**, and generate keys under *Account & Settings → API Keys*.
2. Add them to `backend/.env` (and to the backend's Vercel environment variables):
   ```
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   ```
3. Restart the API. Checkout now shows **Pay online**. The key secret never leaves the server; the shop only receives the public key ID.
4. **On Vercel:** add the same two variables to the **backend** project (Settings → Environment Variables), then **redeploy**. New variables only apply to new deployments. The portals need no changes.
5. *Optional, recommended for production:* add a webhook in the Razorpay dashboard pointing to `https://<your-backend>/api/payments/razorpay/webhook`, with the events `payment.captured` and `order.paid`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`.

**Don't see *Pay online* at checkout?** Open `<your-backend>/api/meta`. If it shows `"payments": {"razorpay": null}`, the API has no Razorpay keys, so checkout falls back to simulated UPI/card payments. Add the keys and restart (locally) or redeploy (Vercel). With keys, it shows the public key ID and `"testMode": true`.

**How a payment flows:** checkout places the orders with stock held → the API creates one Razorpay order for the total → the shopper pays in Razorpay Checkout → the API verifies the signature and marks the orders *Paid*. If the window is closed or the payment fails, the orders are cancelled and stock is released. Unpaid orders expire after 30 minutes, but the API first asks Razorpay whether a payment went through.

Going live means swapping in `rzp_live_` keys after Razorpay activates your account. No code changes are needed.

## Deploying (Vercel)

There are three Vercel projects from this one repository, with root directories `backend`, `admin-portal` and `client-portal`.

**Backend environment variables:** `MONGO_DB`, `JWT_SECRET`, `ADMIN_PORTAL_URL`, `CLIENT_PORTAL_URL`, `CRON_SECRET` (Vercel Cron sends it automatically), and optionally `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET`, `DEMO_MODE`, `ALLOW_PUBLIC_REGISTRATION` and `SMTP_*`. `backend/vercel.json` schedules the daily demo reset.

**Portal environment variables:** leave `VITE_API_BASE_URL` unset, or set it to `/api`. Each portal's `vercel.json` already forwards `/api/*` to the backend. If you deploy the backend under a different URL, update that rewrite destination. Optionally set `VITE_CLIENT_PORTAL_URL` (console) and `VITE_ADMIN_PORTAL_URL` (shop) for the cross-links.

After the first deploy, run `npm run seed` once against the production database to create the demo data.

## Repository layout

```
backend/         Express API: routes → controllers → services, Mongoose models, Zod schemas, tests
  seed/          Test dataset: 3 stores, 24 products, 4 shoppers (one per tier), 19 orders
  scripts/       seed.ts, dev-demo.ts (in-memory MongoDB)
admin-portal/    Angular console: core/ (auth, HTTP, API), ui/ (design system), pages/
client-portal/   React shop: store/ (Redux), lib/ (API client, types, Razorpay Checkout), components/, pages/
.github/         GitHub Actions CI: typecheck, lint, test and build for all three apps
```

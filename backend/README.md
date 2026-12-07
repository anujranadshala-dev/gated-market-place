# GatedPulse: API

Express 4 + Mongoose 8 + Zod, written in TypeScript (ESM). Deployed as a single Vercel serverless function (`api/index.js` → `dist/app.js`).

```bash
npm run dev:demo   # no setup: in-memory MongoDB, seeded, on :5000
npm run dev        # uses MONGO_DB from .env (copy .env.example)
npm run seed       # create or refresh demo data in the configured database
npm test           # Vitest + Supertest against in-memory MongoDB (59 tests)
npm run typecheck
npm run lint
npm run build
```

| Area | Routes |
|---|---|
| Public | `GET /api/meta`, `GET /api/csrf-token`, `POST /api/login`, `/refresh`, `/logout`, `/register`, `/verify-email` |
| Console (admins & owners) | `/api/me`, `/api/analytics`, `/api/stores`, `/api/products`, `/api/orders/:id/status`, `/api/admin/clients`, `/api/admin/users` |
| Shoppers | `/api/client/login`, `/me`, `/profile`, `/password`, `/addresses`, `/stores`, `/products`, `/orders`, `/orders/quote`, `/orders/:id/cancel` |
| Payments | `POST /api/client/payments/razorpay/verify`, `/cancel` (shopper); `POST /api/payments/razorpay/webhook` (Razorpay, signature-checked) |
| Cron | `GET /api/demo/reset` (requires `Authorization: Bearer $CRON_SECRET`; also expires unpaid checkouts) |

Business rules live in:
- `services/orders.ts`: quote, place, transition, cancel.
- `services/payments.ts`: Razorpay checkout, confirmation, expiry.
- `utils/razorpay.ts`: API client and signature checks.
- `utils/tiers.ts`: thresholds, discounts, GST and shipping.

## Environment

Copy `.env.example` to `.env`. The essentials are `MONGO_DB` (use a dedicated database such as `/gatedpulse`) and `JWT_SECRET`.

Razorpay is optional:

| Variable | Purpose |
|---|---|
| `RAZORPAY_KEY_ID` | `rzp_test_…` for test mode, `rzp_live_…` for real payments. Exposed to the shop through `/api/meta`. |
| `RAZORPAY_KEY_SECRET` | Signs API calls and verifies checkout signatures. Never sent to the browser. |
| `RAZORPAY_WEBHOOK_SECRET` | Verifies webhook calls. Without it, the webhook route answers 503. |

Without both keys, `/api/meta` reports `"payments": {"razorpay": null}` and checkout uses simulated UPI/card payments. After changing keys, restart locally or redeploy on Vercel.

**How payments work**
- An online order starts *Pending*, with its stock held. It counts toward lifetime spend and tier promotion only after the payment signature is verified.
- Closed or failed checkouts release their stock straight away.
- Unpaid orders expire after 30 minutes. Before expiring one, the API asks Razorpay whether a payment went through.
- A payment that arrives after its order was cancelled is refunded.
- Cancelling a paid order refunds that order's share through Razorpay.

## Tests

Tests run against `mongodb-memory-server` and a fake Razorpay API (`fetch` is stubbed), so they need no database, network or keys. The 16 tests in `tests/payments.test.ts` cover:
- signature verification;
- idempotent confirmation;
- webhooks;
- abandoned and expired checkouts;
- late-payment refunds;
- refunds on cancel;
- owners not being able to pack unpaid orders.

GitHub Actions (`.github/workflows/ci.yml`) runs type-check, lint, tests and build on every push and pull request.

See the [root README](../README.md) for the architecture overview.

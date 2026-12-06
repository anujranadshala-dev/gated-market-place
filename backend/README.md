# GatedPulse: API

Express 4 + Mongoose 8 + Zod, written in TypeScript (ESM). Deployed as a single Vercel serverless function (`api/index.js` → `dist/app.js`).

```bash
npm run dev:demo  # no setup: in-memory MongoDB, seeded, on :5000
npm run dev       # uses MONGO_DB from .env (copy .env.example)
npm run seed      # create or refresh demo data in the configured database
npm test          # Vitest + Supertest against in-memory MongoDB
```

| Area | Routes |
|---|---|
| Public | `GET /api/meta`, `GET /api/csrf-token`, `POST /api/login`, `/refresh`, `/logout`, `/register`, `/verify-email` |
| Console (admins & owners) | `/api/me`, `/api/analytics`, `/api/stores`, `/api/products`, `/api/orders/:id/status`, `/api/admin/clients`, `/api/admin/users` |
| Shoppers | `/api/client/login`, `/me`, `/profile`, `/password`, `/addresses`, `/stores`, `/products`, `/orders`, `/orders/quote`, `/orders/:id/cancel` |
| Payments | `POST /api/client/payments/razorpay/verify`, `/cancel` (shopper); `POST /api/payments/razorpay/webhook` (Razorpay, signature-checked) |
| Cron | `GET /api/demo/reset` (requires `Authorization: Bearer $CRON_SECRET`; also expires unpaid checkouts) |

Business rules live in `services/orders.ts` (quote, place, transition, cancel), `services/payments.ts` (Razorpay checkout, confirmation, expiry), `utils/razorpay.ts` (API client and signature checks) and `utils/tiers.ts` (thresholds, discounts, GST, shipping). See the [root README](../README.md) for the architecture overview.

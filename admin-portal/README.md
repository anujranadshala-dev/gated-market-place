# GatedPulse: Admin Portal

Angular 22 (standalone components, signals, zoneless change detection) + Tailwind CSS 4, built with Vite through Analog's Angular plugin.

Used by two roles:

- **Store owners**: dashboard, product catalogue with tier gating, customer invitations, packing station, store branding.
- **Platform admin**: platform dashboard, store onboarding and approval, logistics board (dispatch → delivery), all accounts.

```bash
npm run dev        # http://localhost:3000 (expects the API on :5000)
npm run typecheck  # strict Angular template checking
npm run lint
npm run build
```

## Online payments in the console

Orders paid through Razorpay show their payment details in the order drawer: payment state, Razorpay payment ID, refund ID and, for failed checkouts, the reason. An online order that hasn't been paid yet is marked *Waiting for the online payment*, and the only action offered is to cancel it. Stores can't pack it until the shopper pays. Cancelling a paid order refunds the shopper through Razorpay automatically.

No environment variables are needed. `VITE_API_BASE_URL` defaults to `/api`, and `VITE_CLIENT_PORTAL_URL` sets the link to the shop.

On Windows, `vite.config.ts` normalises a lowercase drive letter in the working directory (`c:\` → `C:\`). Without it, the Angular plugin fails with "Invalid or unexpected token" in the browser.

See the [root README](../README.md) for the full project overview and test accounts.

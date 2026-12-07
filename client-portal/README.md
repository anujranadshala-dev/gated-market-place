# GatedPulse: Shopper Portal

React 19 + Redux Toolkit + React Router 7 + Tailwind CSS 4, with Motion for animation and Vite for the build.

Shoppers sign in with the username from their invitation and browse only the stores that invited them. Products above their tier are blurred and locked. They check out with prices computed by the server, pay online through Razorpay or with cash on delivery, and track each order to delivery.

```bash
npm run dev        # http://localhost:3001 (proxies /api to the API on :5000)
npm run typecheck
npm run lint
npm run build      # type-checks, then builds
```

- `src/store`: Redux slices for the session, a cart that persists per shopper, and UI state (toasts, theme).
- `src/lib/api.ts`: typed API client. It refreshes the session once on a 401 and replays the request.
- `src/lib/razorpay.ts`: loads Razorpay Checkout on demand and resolves with the payment (or tells the caller the window was closed).
- `src/pages`: Login, first-login password, Home, Store, Checkout, Orders, Account.

## Payments at checkout

The shop asks the API (`GET /api/meta`) whether Razorpay is configured, then shows one of two sets of options:

| API has Razorpay keys? | Checkout shows |
|---|---|
| Yes | **Pay online** (UPI, cards, netbanking via Razorpay) and **Cash on delivery** |
| No | Simulated **UPI** and **Card** (marked paid instantly) and **Cash on delivery** |

When paying online, the shop never decides whether a payment succeeded. It sends Razorpay's response to `POST /api/client/payments/razorpay/verify`, and the server checks the signature. If the shopper closes the window, the shop calls `/cancel` so the held stock is released, and the bag is kept so they can try again.

With **test** keys, checkout shows a test-mode box with Razorpay's Indian test cards, which copy with one tap. Use any future expiry date and any CVV; if an OTP is asked for, any 4–10 digits work.

| Network | Card number |
|---|---|
| Visa (debit) | `4100 2800 0000 1007` |
| Mastercard (credit) | `5555 5100 0008 1006` |
| RuPay (credit) | `6527 6589 0000 1005` |
| Mastercard (prepaid) | `5180 2872 0009 1001` |

UPI `success@razorpay` and Netbanking (any bank → **Success**) also work. The Orders page shows each online order's payment state and Razorpay payment ID.

No environment variables are needed. `VITE_API_BASE_URL` defaults to `/api`, and `VITE_ADMIN_PORTAL_URL` sets the link to the console.

See the [root README](../README.md) for the full project overview, test accounts and Razorpay setup.

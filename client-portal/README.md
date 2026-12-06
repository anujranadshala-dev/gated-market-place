# GatedPulse: Shopper Portal

React 19 + Redux Toolkit + React Router 7 + Tailwind CSS 4, with Motion for animation and Vite for the build.

Shoppers sign in with the username from their invitation and browse only the stores that invited them. Products above their tier are blurred and locked. They check out with prices computed by the server and track each order to delivery.

```bash
npm run dev     # http://localhost:3001 (proxies /api to the API on :5000)
npm run build   # type-checks, then builds
```

- `src/store`: Redux slices for the session, a cart that persists per shopper, and UI state (toasts, theme).
- `src/lib/api.ts`: typed API client. It refreshes the session once on a 401 and replays the request.
- `src/pages`: Login, first-login password, Home, Store, Checkout, Orders, Account.

See the [root README](../README.md) for the full project overview.

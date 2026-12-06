import type { Address, AddressInput, Order, PaymentMethod, PlatformMeta, Product, Quote, RazorpayCheckout, Store, User } from './types';

/** "/api" is proxied to the backend by Vite (dev) and by a Vercel rewrite (prod), so cookies stay first-party. */
const BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export const ADMIN_PORTAL_URL = (import.meta.env.VITE_ADMIN_PORTAL_URL || 'https://gated-market-place-admin-portal.vercel.app').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Paths that must never trigger a token refresh (they are the auth flow itself). */
const NO_REFRESH = ['/client/login', '/client/refresh', '/client/logout', '/meta'];

let refreshing: Promise<boolean> | null = null;
let onSessionExpired: () => void = () => undefined;

/** Registered by the store so an unrecoverable 401 signs the user out everywhere. */
export function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

function refreshSession(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/client/refresh`, { method: 'POST', credentials: 'include' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (refreshing = null), 0);
    });
  return refreshing;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  // Access tokens live 15 minutes: refresh once silently, then replay the request.
  if (res.status === 401 && retry && !NO_REFRESH.includes(path)) {
    if (await refreshSession()) return request<T>(path, init, false);
    onSessionExpired();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { message?: string }).message || `Request failed (${res.status}).`, res.status);
  return data as T;
}

const body = (value: unknown) => JSON.stringify(value);
type WithUser = { message: string; user: User };

export const api = {
  meta: () => request<PlatformMeta>('/meta'),

  // Session
  login: (usernameOrEmail: string, password: string) => request<WithUser>('/client/login', { method: 'POST', body: body({ usernameOrEmail, password }) }),
  logout: () => request<{ message: string }>('/client/logout', { method: 'POST' }),
  me: () => request<{ user: User }>('/client/me'),

  // Account
  updateProfile: (input: { fullName?: string; mobileNumber?: string }) => request<WithUser>('/client/profile', { method: 'PUT', body: body(input) }),
  changePassword: (newPassword: string, currentPassword?: string) => request<WithUser>('/client/password', { method: 'PUT', body: body({ newPassword, currentPassword }) }),
  addAddress: (input: AddressInput) => request<WithUser>('/client/addresses', { method: 'POST', body: body(input) }),
  updateAddress: (id: string, input: Partial<AddressInput>) => request<WithUser>(`/client/addresses/${id}`, { method: 'PUT', body: body(input) }),
  deleteAddress: (id: string) => request<WithUser>(`/client/addresses/${id}`, { method: 'DELETE' }),
  setDefaultAddress: (id: string) => request<WithUser>(`/client/addresses/${id}/default`, { method: 'PUT' }),

  // Shopping
  stores: () => request<{ stores: Store[] }>('/client/stores').then((r) => r.stores),
  products: (storeId?: string) => request<{ products: Product[] }>(`/client/products${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`).then((r) => r.products),
  orders: () => request<{ orders: Order[] }>('/client/orders').then((r) => r.orders),
  quote: (items: { productId: string; quantity: number }[]) => request<{ quote: Quote }>('/client/orders/quote', { method: 'POST', body: body({ items }) }).then((r) => r.quote),
  placeOrder: (input: {
    items: { productId: string; quantity: number }[];
    addressId?: string;
    address?: AddressInput;
    saveAddress?: boolean;
    paymentMethod: PaymentMethod;
    notes?: string;
  }) => request<{ message: string; orders: Order[]; user?: User; payment?: RazorpayCheckout }>('/client/orders', { method: 'POST', body: body(input) }),
  cancelOrder: (id: string, reason?: string) => request<{ message: string; order: Order }>(`/client/orders/${id}/cancel`, { method: 'POST', body: body({ reason }) }),

  // Online payments (Razorpay)
  verifyRazorpay: (input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }) =>
    request<{ message: string; orders: Order[]; user?: User }>('/client/payments/razorpay/verify', { method: 'POST', body: body(input) }),
  cancelRazorpay: (razorpayOrderId: string, reason: 'dismissed' | 'failed', description?: string) =>
    request<{ message: string; orders: Order[] }>('/client/payments/razorpay/cancel', { method: 'POST', body: body({ razorpayOrderId, reason, description }) }),
};

export type { Address };

import type { OrderStatus, Tier } from './types';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPrecise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (value: number, precise = false) => (precise ? inrPrecise : inr).format(value || 0);

export const compactMoney = (value: number) => {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(2)}Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(1)}L`;
  return money(value);
};

export const formatDate = (iso?: string, withTime = false) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) })
    : '—';

export const TIER_LABEL: Record<Tier, string> = { BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold', VIP_BLACK: 'VIP Black' };

export const TIER_PERKS: Record<Tier, string[]> = {
  BRONZE: ['Access to member catalogues', 'Order tracking & easy cancellation'],
  SILVER: ['5% off every order', 'Unlocks Silver-tier drops'],
  GOLD: ['10% off every order', 'Free shipping on everything', 'Unlocks Gold-tier collections'],
  VIP_BLACK: ['15% off every order', 'Free shipping', 'Every product, including Black-only pieces'],
};

/** Visual identity for each tier: card gradient + chip style. */
export const TIER_STYLE: Record<Tier, { card: string; chip: string; ring: string }> = {
  BRONZE: { card: 'from-[#5b3a29] via-[#8a5a3c] to-[#c08457]', chip: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300', ring: 'ring-orange-300' },
  SILVER: { card: 'from-[#4b5563] via-[#9ca3af] to-[#e5e7eb]', chip: 'bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-200', ring: 'ring-slate-300' },
  GOLD: { card: 'from-[#7a5a12] via-[#c99a2e] to-[#f3d58a]', chip: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300', ring: 'ring-amber-300' },
  VIP_BLACK: { card: 'from-[#050507] via-[#1d1d27] to-[#3a3226]', chip: 'bg-ink-950 text-gold-300 ring-1 ring-gold-500/40 dark:bg-black', ring: 'ring-gold-400' },
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  Pending: 'Order placed',
  Packed: 'Packed',
  'On the way': 'On the way',
  Out_for_Delivery: 'Out for delivery',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
};

export const PAYMENT_LABEL = { CARD: 'Card', UPI: 'UPI', CASH_ON_DELIVERY: 'Cash on delivery', RAZORPAY: 'Online · Razorpay' } as const;

/** How the payment of an order reads to the shopper. */
export function paymentStatusText(order: { paymentMethod: keyof typeof PAYMENT_LABEL; paymentStatus: string }): string {
  if (order.paymentStatus === 'PAID') return 'Paid';
  if (order.paymentStatus === 'REFUNDED') return 'Refunded';
  if (order.paymentStatus === 'FAILED') return 'Not paid · nothing charged';
  return order.paymentMethod === 'RAZORPAY' ? 'Awaiting payment' : 'Due on delivery';
}

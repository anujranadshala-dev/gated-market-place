export type Tier = 'BRONZE' | 'SILVER' | 'GOLD' | 'VIP_BLACK';
export type OrderStatus = 'Pending' | 'Packed' | 'On the way' | 'Out_for_Delivery' | 'Delivered' | 'Cancelled';
export type PaymentMethod = 'CARD' | 'UPI' | 'CASH_ON_DELIVERY' | 'RAZORPAY';

export interface Address {
  id: string;
  label: string;
  isDefault: boolean;
  recipientName: string;
  street: string;
  apartment: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone: string;
}

export type AddressInput = Omit<Address, 'id' | 'isDefault'> & { isDefault?: boolean };

export interface User {
  id: string;
  username: string;
  email: string;
  fullName: string;
  mobileNumber: string;
  avatarUrl: string;
  tier: Tier;
  totalSpent: number;
  discountPercent: number;
  tierProgress: { nextTier: Tier | null; nextTierThreshold: number | null; remaining: number; progressPercent: number };
  status: string;
  mustChangePassword: boolean;
  accessibleStores: string[];
  addresses: Address[];
  isDemo: boolean;
  createdAt?: string;
}

export interface Store {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  logoUrl: string;
  bannerUrl: string;
  accentColor: string;
  currency: string;
  contactEmail: string;
  productCount: number;
}

export interface Product {
  id: string;
  storeId: string;
  storeName: string;
  name: string;
  description: string;
  category: string;
  price: number;
  memberPrice: number;
  compareAtPrice: number | null;
  stock: number;
  inStock: boolean;
  imageUrl: string;
  images: string[];
  tags: string[];
  sku: string;
  isFeatured: boolean;
  requiredTier: Tier | null;
  isLocked: boolean;
}

export interface PriceBreakdown {
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxAmount: number;
  shippingFee: number;
  totalAmount: number;
}

export interface Quote {
  tier: Tier;
  stores: (PriceBreakdown & {
    storeId: string;
    storeName: string;
    items: { productId: string; name: string; sku: string; imageUrl: string; quantity: number; unitPrice: number; lineTotal: number }[];
  })[];
  totals: PriceBreakdown;
}

export interface Order extends PriceBreakdown {
  id: string;
  orderNumber: string;
  storeId: string;
  storeName: string;
  shippingAddress: { recipientName: string; street: string; suite?: string; city: string; state: string; postalCode: string; country: string; phone?: string };
  items: { productId: string; productName: string; sku: string; quantity: number; unitPrice: number; totalPrice: number; isGatedExclusive: boolean; imageUrl?: string }[];
  currency: string;
  status: OrderStatus;
  paymentStatus: 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED';
  paymentMethod: PaymentMethod;
  payment: {
    provider: 'RAZORPAY';
    razorpayOrderId: string | null;
    razorpayPaymentId: string | null;
    refundId: string | null;
    paidAt: string | null;
    failureReason: string | null;
    testMode: boolean;
  } | null;
  notes: string;
  logistics: {
    carrierName?: string;
    trackingNumber?: string;
    driverName?: string;
    driverPhone?: string;
    dispatchedAt?: string;
    estimatedDeliveryDate?: string;
    deliveredAt?: string;
  };
  statusHistory: { status: OrderStatus; at: string; note: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformMeta {
  demoMode: boolean;
  demoAccounts: { password: string; shoppers: { username: string; name: string; tier: Tier }[] } | null;
  /** Present when the server has Razorpay keys; `null` means payments are simulated. */
  payments?: { razorpay: { keyId: string; testMode: boolean } | null };
}

/** What the server returns to open Razorpay Checkout for a placed order. */
export interface RazorpayCheckout {
  provider: 'razorpay';
  keyId: string;
  razorpayOrderId: string;
  amount: number; // paise
  currency: 'INR';
  testMode: boolean;
  prefill: { name: string; email: string; contact?: string };
}

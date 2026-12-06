export type Role = 'SUPER_ADMIN' | 'STORE_OWNER';
export type CustomerTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'VIP_BLACK';
export type ProductTier = 'PUBLIC_MEMBER' | 'SILVER' | 'GOLD' | 'VIP_BLACK';
export type ProductStatus = 'ACTIVE' | 'DRAFT' | 'OUT_OF_STOCK' | 'ARCHIVED';
export type StoreStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'SUSPENDED';
export type StorePlan = 'STARTER' | 'PREMIUM_BRAND' | 'LUXURY_EXCLUSIVE' | 'ENTERPRISE';
export type OrderStatus = 'Pending' | 'Packed' | 'On the way' | 'Out_for_Delivery' | 'Delivered' | 'Cancelled';

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  assignedStoreId: string | null;
  avatarUrl?: string;
  isEmailVerified: boolean;
  isDemo: boolean;
  lastLoginAt?: string;
  createdAt?: string;
}

export interface StoreMetrics {
  totalRevenue: number;
  totalOrders: number;
  activeProductsCount: number;
  invitedCustomersCount: number;
  averageOrderValue: number;
}

export interface Store {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  status: StoreStatus;
  tier: StorePlan;
  logoUrl: string;
  bannerUrl: string;
  accentColor: string;
  currency: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  isDemo: boolean;
  metrics: StoreMetrics;
  createdAt?: string;
}

export interface Product {
  id: string;
  storeId: string;
  storeName: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  price: number;
  compareAtPrice: number | null;
  inventory: { stockQuantity: number; lowStockThreshold: number; sku: string };
  status: ProductStatus;
  gatedTier: ProductTier;
  images: string[];
  tags: string[];
  isFeatured: boolean;
  createdAt?: string;
}

export interface ProductInput {
  storeId?: string;
  name: string;
  description: string;
  category: string;
  price: number;
  compareAtPrice: number | null;
  stockQuantity: number;
  lowStockThreshold: number;
  sku?: string;
  gatedTier: ProductTier;
  status: ProductStatus;
  imageUrl: string;
  isFeatured: boolean;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isGatedExclusive: boolean;
  imageUrl?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  storeId: string;
  storeName: string;
  customer: { id: string; name: string; email: string; phone: string; tier: CustomerTier };
  shippingAddress: { recipientName: string; street: string; suite?: string; city: string; state: string; postalCode: string; country: string; phone?: string };
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  discountPercent: number;
  taxAmount: number;
  shippingFee: number;
  totalAmount: number;
  currency: string;
  status: OrderStatus;
  paymentStatus: 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED';
  paymentMethod: string;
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
    shippingNotes?: string;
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

export interface Customer {
  id: string;
  username: string;
  email: string;
  fullName: string;
  accessibleStores: string[];
  assignedTier: CustomerTier;
  totalSpent: number;
  status: string;
  mustChangePassword: boolean;
  isDemo: boolean;
  lastLoginAt?: string;
  createdAt?: string;
}

export interface Credentials {
  username: string;
  temporaryPassword: string;
}

export interface Analytics {
  kpis: {
    revenue: number;
    orders: number;
    averageOrderValue: number;
    customers: number;
    activeProducts: number;
    lowStockProducts: number;
    pendingOrders: number;
    awaitingDispatch: number;
    activeStores: number;
  };
  revenueByDay: { date: string; revenue: number; orders: number }[];
  statusBreakdown: Partial<Record<OrderStatus, number>>;
  topProducts: { productId: string; name: string; imageUrl: string; quantity: number; revenue: number }[];
  tierBreakdown: Partial<Record<CustomerTier, number>>;
  recentOrders: { id: string; orderNumber: string; storeName: string; customerName: string; totalAmount: number; status: OrderStatus; createdAt: string }[];
}

export interface PlatformMeta {
  demoMode: boolean;
  publicRegistration: boolean;
  demoAccounts: {
    password: string;
    superAdmin: string;
    storeOwner: string;
    shoppers: { username: string; name: string; tier: CustomerTier }[];
  } | null;
}

export const TIER_LABEL: Record<CustomerTier | ProductTier, string> = {
  PUBLIC_MEMBER: 'All members',
  BRONZE: 'Bronze',
  SILVER: 'Silver',
  GOLD: 'Gold',
  VIP_BLACK: 'VIP Black',
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  Pending: 'Pending',
  Packed: 'Packed',
  'On the way': 'On the way',
  Out_for_Delivery: 'Out for delivery',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
};

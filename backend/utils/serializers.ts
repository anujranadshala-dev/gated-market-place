import { IAdminUser } from '../models/AdminUser.js';
import { IAddress, IClientUser } from '../models/clientUser.js';
import { IOrder } from '../models/order.js';
import { IProduct } from '../models/product.js';
import { IStore, IStoreMetrics } from '../models/store.js';
import {
    canAccessProduct,
    CustomerTier,
    requiredCustomerTier,
    roundMoney,
    TIER_DISCOUNT,
    tierProgress,
} from './tiers.js';

const iso = (d?: Date | null) => (d ? new Date(d).toISOString() : undefined);

export function serializeAdmin(user: IAdminUser) {
    return {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        assignedStoreId: user.assignedStoreId || null,
        avatarUrl: user.avatarUrl,
        isEmailVerified: user.isEmailVerified,
        isDemo: Boolean(user.isDemo),
        lastLoginAt: iso(user.lastLoginAt),
        createdAt: iso(user.createdAt),
    };
}

export const EMPTY_METRICS: IStoreMetrics = {
    totalRevenue: 0,
    totalOrders: 0,
    activeProductsCount: 0,
    invitedCustomersCount: 0,
    averageOrderValue: 0,
};

export function serializeStore(store: IStore, metrics: IStoreMetrics = EMPTY_METRICS) {
    return {
        id: store._id.toString(),
        name: store.name,
        slug: store.slug,
        description: store.description || '',
        category: store.category || 'Lifestyle',
        status: store.status,
        tier: store.tier || 'STARTER',
        logoUrl: store.logoUrl || '',
        bannerUrl: store.bannerUrl || '',
        accentColor: store.accentColor || '#4f46e5',
        currency: store.currency || 'INR',
        ownerId: store.ownerId,
        ownerName: store.ownerName || '',
        ownerEmail: store.ownerEmail,
        isDemo: Boolean(store.isDemo),
        metrics,
        createdAt: iso(store.createdAt),
        updatedAt: iso(store.updatedAt),
    };
}

export function serializeClientStore(store: IStore, productCount: number) {
    return {
        id: store._id.toString(),
        name: store.name,
        slug: store.slug,
        description: store.description || '',
        category: store.category || 'Lifestyle',
        logoUrl: store.logoUrl || '',
        bannerUrl: store.bannerUrl || '',
        accentColor: store.accentColor || '#4f46e5',
        currency: store.currency || 'INR',
        contactEmail: store.ownerEmail,
        productCount,
    };
}

export function serializeProduct(product: IProduct) {
    return {
        id: product._id.toString(),
        storeId: product.storeId,
        storeName: product.storeName || '',
        name: product.name,
        slug: product.slug,
        description: product.description || '',
        category: product.category || 'General',
        price: product.price,
        compareAtPrice: product.compareAtPrice ?? null,
        inventory: {
            stockQuantity: product.inventory?.stockQuantity ?? 0,
            lowStockThreshold: product.inventory?.lowStockThreshold ?? 0,
            sku: product.inventory?.sku ?? '',
        },
        status: product.status,
        gatedTier: product.gatedTier === 'INVITATION_ONLY' ? 'VIP_BLACK' : product.gatedTier,
        images: product.images || [],
        tags: product.tags || [],
        isFeatured: Boolean(product.isFeatured),
        createdAt: iso(product.createdAt),
        updatedAt: iso(product.updatedAt),
    };
}

/** Shopper view of a product: includes whether the shopper's tier unlocks it and their member price. */
export function serializeClientProduct(product: IProduct, tier: CustomerTier, storeName?: string) {
    const stock = product.inventory?.stockQuantity ?? 0;
    return {
        id: product._id.toString(),
        storeId: product.storeId,
        storeName: storeName || product.storeName || '',
        name: product.name,
        description: product.description || '',
        category: product.category || 'General',
        price: product.price,
        memberPrice: roundMoney(product.price * (1 - TIER_DISCOUNT[tier])),
        compareAtPrice: product.compareAtPrice ?? null,
        stock,
        inStock: product.status === 'ACTIVE' && stock > 0,
        imageUrl: product.images?.[0] || '',
        images: product.images || [],
        tags: product.tags || [],
        sku: product.inventory?.sku ?? '',
        isFeatured: Boolean(product.isFeatured),
        requiredTier: requiredCustomerTier(product.gatedTier),
        isLocked: !canAccessProduct(tier, product.gatedTier),
    };
}

export function serializeAddress(address: IAddress) {
    return {
        id: address._id?.toString(),
        label: address.label || 'Home',
        isDefault: Boolean(address.isDefault),
        recipientName: address.recipientName,
        street: address.street,
        apartment: address.apartment || '',
        city: address.city,
        state: address.state,
        zipCode: address.zipCode,
        country: address.country,
        phone: address.phone || '',
    };
}

export function serializeClientSelf(user: IClientUser) {
    const tier = user.assignedTier || 'BRONZE';
    return {
        id: user._id.toString(),
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        mobileNumber: user.mobileNumber || '',
        avatarUrl: user.avatarUrl || '',
        tier,
        totalSpent: roundMoney(user.totalSpent || 0),
        discountPercent: Math.round(TIER_DISCOUNT[tier] * 100),
        tierProgress: tierProgress(user.totalSpent || 0, tier),
        status: user.status,
        mustChangePassword: !user.passwordLastChangedAt,
        accessibleStores: user.accessibleStoresId || [],
        addresses: (user.savedAddresses || []).map(serializeAddress),
        isDemo: Boolean(user.isDemo),
        createdAt: iso(user.createdAt),
    };
}

export function serializeClientForAdmin(user: IClientUser) {
    return {
        id: user._id.toString(),
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        accessibleStores: user.accessibleStoresId || [],
        assignedTier: user.assignedTier || 'BRONZE',
        totalSpent: roundMoney(user.totalSpent || 0),
        status: user.status,
        mustChangePassword: !user.passwordLastChangedAt,
        isDemo: Boolean(user.isDemo),
        lastLoginAt: iso(user.lastLoginAt),
        createdAt: iso(user.createdAt),
    };
}

export function serializeOrder(order: IOrder) {
    return {
        id: order._id.toString(),
        orderNumber: order.orderNumber,
        storeId: order.storeId,
        storeName: order.storeName || '',
        customer: {
            id: order.customer?.id,
            name: order.customer?.name,
            email: order.customer?.email,
            phone: order.customer?.phone || '',
            tier: order.customer?.tier || 'BRONZE',
        },
        shippingAddress: order.shippingAddress,
        items: order.items,
        subtotal: order.subtotal,
        discountAmount: order.discountAmount || 0,
        discountPercent: order.discountPercent || 0,
        taxAmount: order.taxAmount || 0,
        shippingFee: order.shippingFee || 0,
        totalAmount: order.totalAmount,
        currency: order.currency || 'INR',
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod || 'CASH_ON_DELIVERY',
        // Online-payment references, for support and reconciliation. Never contains secrets.
        payment: order.payment
            ? {
                  provider: order.payment.provider,
                  razorpayOrderId: order.payment.razorpayOrderId || null,
                  razorpayPaymentId: order.payment.razorpayPaymentId || null,
                  refundId: order.payment.refundId || null,
                  paidAt: order.payment.paidAt ? iso(order.payment.paidAt) : null,
                  failureReason: order.payment.failureReason || null,
                  testMode: Boolean(order.payment.testMode),
              }
            : null,
        notes: order.notes || '',
        logistics: order.logistics || {},
        statusHistory: (order.statusHistory || []).map((e) => ({ status: e.status, at: iso(e.at), note: e.note || '' })),
        createdAt: iso(order.createdAt),
        updatedAt: iso(order.updatedAt),
    };
}

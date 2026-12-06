/**
 * Loyalty tiers, product gating and pricing rules.
 *
 * Every price a customer pays is computed here, on the server, from the
 * catalogue in the database. Nothing the browser sends about money is trusted.
 */

export const CUSTOMER_TIERS = ['BRONZE', 'SILVER', 'GOLD', 'VIP_BLACK'] as const;
export type CustomerTier = (typeof CUSTOMER_TIERS)[number];

export const PRODUCT_TIERS = ['PUBLIC_MEMBER', 'SILVER', 'GOLD', 'VIP_BLACK'] as const;
export type ProductTier = (typeof PRODUCT_TIERS)[number] | 'INVITATION_ONLY';

export const TIER_RANK: Record<CustomerTier, number> = {
    BRONZE: 0,
    SILVER: 1,
    GOLD: 2,
    VIP_BLACK: 3,
};

const PRODUCT_TIER_RANK: Record<ProductTier, number> = {
    PUBLIC_MEMBER: 0,
    SILVER: 1,
    GOLD: 2,
    VIP_BLACK: 3,
    // Legacy value from earlier data: treated as the most exclusive tier.
    INVITATION_ONLY: 3,
};

/** Lifetime spend (INR) that automatically unlocks a tier. */
export const SPEND_THRESHOLDS = {
    SILVER: 250_000,
    GOLD: 1_000_000,
} as const;

export const TIER_DISCOUNT: Record<CustomerTier, number> = {
    BRONZE: 0,
    SILVER: 0.05,
    GOLD: 0.1,
    VIP_BLACK: 0.15,
};

export const TAX_RATE = 0.18; // GST
export const STANDARD_SHIPPING_FEE = 199;
export const FREE_SHIPPING_THRESHOLD = 5_000;

export function isCustomerTier(value: unknown): value is CustomerTier {
    return typeof value === 'string' && (CUSTOMER_TIERS as readonly string[]).includes(value);
}

export function tierFromSpend(totalSpent: number): CustomerTier {
    if (totalSpent >= SPEND_THRESHOLDS.GOLD) return 'GOLD';
    if (totalSpent >= SPEND_THRESHOLDS.SILVER) return 'SILVER';
    return 'BRONZE';
}

/** Returns whichever tier ranks higher. Tiers are never downgraded automatically. */
export function maxTier(a: CustomerTier, b: CustomerTier): CustomerTier {
    return TIER_RANK[a] >= TIER_RANK[b] ? a : b;
}

export function canAccessProduct(customerTier: CustomerTier, productTier: ProductTier | undefined): boolean {
    return TIER_RANK[customerTier] >= PRODUCT_TIER_RANK[productTier ?? 'PUBLIC_MEMBER'];
}

/** The customer tier needed to unlock a product, or null when anyone can buy it. */
export function requiredCustomerTier(productTier: ProductTier | undefined): CustomerTier | null {
    switch (productTier) {
        case 'SILVER':
            return 'SILVER';
        case 'GOLD':
            return 'GOLD';
        case 'VIP_BLACK':
        case 'INVITATION_ONLY':
            return 'VIP_BLACK';
        default:
            return null;
    }
}

export function roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
}

export interface PriceBreakdown {
    subtotal: number;
    discountPercent: number;
    discountAmount: number;
    taxAmount: number;
    shippingFee: number;
    totalAmount: number;
}

export function priceOrder(subtotal: number, tier: CustomerTier): PriceBreakdown {
    const discountPercent = TIER_DISCOUNT[tier];
    const discountAmount = roundMoney(subtotal * discountPercent);
    const taxable = subtotal - discountAmount;
    const taxAmount = roundMoney(taxable * TAX_RATE);
    const freeShipping = TIER_RANK[tier] >= TIER_RANK.GOLD || taxable >= FREE_SHIPPING_THRESHOLD;
    const shippingFee = subtotal === 0 || freeShipping ? 0 : STANDARD_SHIPPING_FEE;

    return {
        subtotal: roundMoney(subtotal),
        discountPercent: Math.round(discountPercent * 100),
        discountAmount,
        taxAmount,
        shippingFee,
        totalAmount: roundMoney(taxable + taxAmount + shippingFee),
    };
}

export function tierProgress(totalSpent: number, tier: CustomerTier) {
    const next: CustomerTier | null =
        tier === 'BRONZE' ? 'SILVER' : tier === 'SILVER' ? 'GOLD' : null;
    if (!next) {
        return { nextTier: null, nextTierThreshold: null, remaining: 0, progressPercent: 100 };
    }
    const threshold = SPEND_THRESHOLDS[next as 'SILVER' | 'GOLD'];
    const floor = tier === 'SILVER' ? SPEND_THRESHOLDS.SILVER : 0;
    const progress = Math.min(100, Math.max(0, ((totalSpent - floor) / (threshold - floor)) * 100));
    return {
        nextTier: next,
        nextTierThreshold: threshold,
        remaining: Math.max(0, roundMoney(threshold - totalSpent)),
        progressPercent: Math.round(progress),
    };
}

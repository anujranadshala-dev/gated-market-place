import { describe, expect, it } from 'vitest';
import { canAccessProduct, maxTier, priceOrder, tierFromSpend, tierProgress } from '../utils/tiers.js';

describe('loyalty tiers', () => {
    it('unlocks tiers from lifetime spend', () => {
        expect(tierFromSpend(0)).toBe('BRONZE');
        expect(tierFromSpend(249_999)).toBe('BRONZE');
        expect(tierFromSpend(250_000)).toBe('SILVER');
        expect(tierFromSpend(1_000_000)).toBe('GOLD');
    });

    it('never downgrades a tier', () => {
        expect(maxTier('VIP_BLACK', 'SILVER')).toBe('VIP_BLACK');
        expect(maxTier('BRONZE', 'GOLD')).toBe('GOLD');
    });

    it('gates products by tier rank', () => {
        expect(canAccessProduct('BRONZE', 'PUBLIC_MEMBER')).toBe(true);
        expect(canAccessProduct('BRONZE', 'SILVER')).toBe(false);
        expect(canAccessProduct('GOLD', 'SILVER')).toBe(true);
        expect(canAccessProduct('GOLD', 'VIP_BLACK')).toBe(false);
        expect(canAccessProduct('VIP_BLACK', 'INVITATION_ONLY')).toBe(true);
    });

    it('reports progress towards the next tier', () => {
        expect(tierProgress(125_000, 'BRONZE')).toMatchObject({ nextTier: 'SILVER', remaining: 125_000, progressPercent: 50 });
        expect(tierProgress(2_000_000, 'GOLD')).toMatchObject({ nextTier: null, progressPercent: 100 });
    });
});

describe('pricing', () => {
    it('charges shipping on small Bronze orders and adds 18% GST', () => {
        expect(priceOrder(1000, 'BRONZE')).toEqual({
            subtotal: 1000,
            discountPercent: 0,
            discountAmount: 0,
            taxAmount: 180,
            shippingFee: 199,
            totalAmount: 1379,
        });
    });

    it('applies the tier discount before tax and ships Gold free', () => {
        expect(priceOrder(1000, 'GOLD')).toEqual({
            subtotal: 1000,
            discountPercent: 10,
            discountAmount: 100,
            taxAmount: 162,
            shippingFee: 0,
            totalAmount: 1062,
        });
    });

    it('ships free above the threshold for every tier', () => {
        expect(priceOrder(10_000, 'BRONZE').shippingFee).toBe(0);
    });
});

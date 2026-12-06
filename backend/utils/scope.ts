import { IAdminUser } from '../models/AdminUser.js';
import Store, { IStoreMetrics } from '../models/store.js';
import Order from '../models/order.js';
import Product from '../models/product.js';
import ClientUser from '../models/clientUser.js';
import { forbidden } from './http.js';
import { EMPTY_METRICS } from './serializers.js';
import { roundMoney } from './tiers.js';

export type StoreIdFilter = string | { $in: string[] };

/** Matches stores that belong to the public demo (seeded or created by a demo user). */
export const DEMO_STORE_QUERY = { $or: [{ isDemo: true }, { demoSandbox: true }] };

/**
 * The shared demo super admin only ever sees demo data, so visitors trying the
 * demo can never read or change real stores, customers or orders.
 */
export function isDemoSuperAdmin(user: IAdminUser): boolean {
    return user.role === 'SUPER_ADMIN' && Boolean(user.isDemo);
}

export async function demoStoreIds(): Promise<string[]> {
    const stores = await Store.find(DEMO_STORE_QUERY).select('_id');
    return stores.map((s) => s._id.toString());
}

/**
 * The store a STORE_OWNER manages. Falls back to matching the store's owner
 * email (older data did not always set assignedStoreId) and repairs the link.
 */
export async function ownerStoreId(user: IAdminUser): Promise<string | null> {
    if (user.assignedStoreId) {
        const exists = await Store.exists({ _id: user.assignedStoreId });
        if (exists) return user.assignedStoreId;
    }
    const store = await Store.findOne({ ownerEmail: user.email.toLowerCase() }).select('_id');
    if (!store) return null;
    user.assignedStoreId = store._id.toString();
    await user.save({ validateBeforeSave: false });
    return user.assignedStoreId;
}

/**
 * Query filter limiting data to what the signed-in admin may see:
 * a store owner sees only their store; a super admin sees everything,
 * optionally narrowed with ?storeId=.
 */
export async function storeFilter(user: IAdminUser, requestedStoreId?: unknown): Promise<{ storeId?: StoreIdFilter }> {
    const requested = typeof requestedStoreId === 'string' && requestedStoreId ? requestedStoreId : undefined;

    if (user.role === 'SUPER_ADMIN') {
        if (!isDemoSuperAdmin(user)) return requested ? { storeId: requested } : {};
        const allowed = await demoStoreIds();
        if (requested) return { storeId: allowed.includes(requested) ? requested : { $in: [] } };
        return { storeId: { $in: allowed } };
    }

    const storeId = await ownerStoreId(user);
    if (!storeId) throw forbidden('No store is assigned to your account yet. A super admin needs to create one for you.');
    return { storeId };
}

/** The single store a store owner manages (throws if none). */
export async function requireOwnerStore(user: IAdminUser): Promise<string> {
    const storeId = await ownerStoreId(user);
    if (!storeId) throw forbidden('No store is assigned to your account yet. A super admin needs to create one for you.');
    return storeId;
}

/** Throws 403 unless the user may manage the given store. */
export async function assertStoreAccess(user: IAdminUser, storeId: string): Promise<void> {
    if (user.role === 'SUPER_ADMIN') {
        if (isDemoSuperAdmin(user) && !(await demoStoreIds()).includes(storeId)) {
            throw forbidden('The demo admin can only manage demo stores.');
        }
        return;
    }
    const own = await ownerStoreId(user);
    if (own !== storeId) throw forbidden('You can only manage your own store.');
}

/** Live metrics per store, computed from orders, products and customers. */
export async function computeStoreMetrics(storeIds: string[]): Promise<Map<string, IStoreMetrics>> {
    const result = new Map<string, IStoreMetrics>(storeIds.map((id) => [id, { ...EMPTY_METRICS }]));
    if (storeIds.length === 0) return result;

    const [orderAgg, productAgg, clientAgg] = await Promise.all([
        Order.aggregate<{ _id: string; revenue: number; count: number }>([
            { $match: { storeId: { $in: storeIds }, status: { $ne: 'Cancelled' } } },
            { $group: { _id: '$storeId', revenue: { $sum: '$totalAmount' }, count: { $sum: 1 } } },
        ]),
        Product.aggregate<{ _id: string; count: number }>([
            { $match: { storeId: { $in: storeIds }, status: 'ACTIVE' } },
            { $group: { _id: '$storeId', count: { $sum: 1 } } },
        ]),
        ClientUser.aggregate<{ _id: string; count: number }>([
            { $match: { accessibleStoresId: { $in: storeIds } } },
            { $unwind: '$accessibleStoresId' },
            { $match: { accessibleStoresId: { $in: storeIds } } },
            { $group: { _id: '$accessibleStoresId', count: { $sum: 1 } } },
        ]),
    ]);

    for (const o of orderAgg) {
        const m = result.get(o._id);
        if (!m) continue;
        m.totalRevenue = roundMoney(o.revenue);
        m.totalOrders = o.count;
        m.averageOrderValue = o.count ? roundMoney(o.revenue / o.count) : 0;
    }
    for (const p of productAgg) {
        const m = result.get(p._id);
        if (m) m.activeProductsCount = p.count;
    }
    for (const c of clientAgg) {
        const m = result.get(c._id);
        if (m) m.invitedCustomersCount = c.count;
    }
    return result;
}

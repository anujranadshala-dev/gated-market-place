import { Response } from 'express';
import ClientUser from '../models/clientUser.js';
import Order from '../models/order.js';
import Product from '../models/product.js';
import Store from '../models/store.js';
import { AuthRequest } from '../middleware/auth.js';
import { storeFilter } from '../utils/scope.js';
import { roundMoney } from '../utils/tiers.js';

const DAYS = 14;

/**
 * Dashboard numbers for the signed-in admin. Store owners get their store;
 * super admins get the whole platform (or one store via ?storeId=).
 */
export async function getAnalytics(req: AuthRequest, res: Response) {
    const filter = await storeFilter(req.user!, req.query.storeId);
    const clientFilter = filter.storeId ? { accessibleStoresId: filter.storeId } : {};
    const live = { ...filter, status: { $ne: 'Cancelled' } };

    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (DAYS - 1));

    const [totals, byDay, byStatus, topProducts, tiers, customers, activeProducts, lowStock, recent, storeCount] = await Promise.all([
        Order.aggregate([{ $match: live }, { $group: { _id: null, revenue: { $sum: '$totalAmount' }, orders: { $sum: 1 } } }]),
        Order.aggregate([
            { $match: { ...live, createdAt: { $gte: since } } },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                    revenue: { $sum: '$totalAmount' },
                    orders: { $sum: 1 },
                },
            },
        ]),
        Order.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
        Order.aggregate([
            { $match: live },
            { $unwind: '$items' },
            {
                $group: {
                    _id: '$items.productId',
                    name: { $first: '$items.productName' },
                    imageUrl: { $first: '$items.imageUrl' },
                    quantity: { $sum: '$items.quantity' },
                    revenue: { $sum: '$items.totalPrice' },
                },
            },
            { $sort: { revenue: -1 } },
            { $limit: 5 },
        ]),
        ClientUser.aggregate([{ $match: clientFilter }, { $group: { _id: '$assignedTier', count: { $sum: 1 } } }]),
        ClientUser.countDocuments(clientFilter),
        Product.countDocuments({ ...filter, status: 'ACTIVE' }),
        Product.countDocuments({ ...filter, status: 'ACTIVE', $expr: { $lte: ['$inventory.stockQuantity', '$inventory.lowStockThreshold'] } }),
        Order.find(filter).sort({ createdAt: -1 }).limit(6),
        typeof filter.storeId === 'string'
            ? Promise.resolve(1)
            : Store.countDocuments({ status: 'ACTIVE', ...(filter.storeId ? { _id: filter.storeId } : {}) }),
    ]);

    const dayMap = new Map(byDay.map((d) => [d._id, d]));
    const revenueByDay = Array.from({ length: DAYS }, (_, i) => {
        const date = new Date(since);
        date.setUTCDate(since.getUTCDate() + i);
        const key = date.toISOString().slice(0, 10);
        const entry = dayMap.get(key);
        return { date: key, revenue: roundMoney(entry?.revenue ?? 0), orders: entry?.orders ?? 0 };
    });

    const revenue = roundMoney(totals[0]?.revenue ?? 0);
    const orders = totals[0]?.orders ?? 0;
    const statusBreakdown = Object.fromEntries(byStatus.map((s) => [s._id, s.count]));

    res.json({
        kpis: {
            revenue,
            orders,
            averageOrderValue: orders ? roundMoney(revenue / orders) : 0,
            customers,
            activeProducts,
            lowStockProducts: lowStock,
            pendingOrders: statusBreakdown.Pending ?? 0,
            awaitingDispatch: statusBreakdown.Packed ?? 0,
            activeStores: storeCount,
        },
        revenueByDay,
        statusBreakdown,
        topProducts: topProducts.map((p) => ({
            productId: p._id,
            name: p.name,
            imageUrl: p.imageUrl || '',
            quantity: p.quantity,
            revenue: roundMoney(p.revenue),
        })),
        tierBreakdown: Object.fromEntries(tiers.map((t) => [t._id || 'BRONZE', t.count])),
        recentOrders: recent.map((o) => ({
            id: o._id.toString(),
            orderNumber: o.orderNumber,
            storeName: o.storeName,
            customerName: o.customer?.name,
            totalAmount: o.totalAmount,
            status: o.status,
            createdAt: o.createdAt?.toISOString(),
        })),
    });
}

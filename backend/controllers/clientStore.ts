import { Response } from 'express';
import Product from '../models/product.js';
import Store from '../models/store.js';
import { ClientAuthRequest } from '../middleware/clientAuth.js';
import { serializeClientProduct, serializeClientStore } from '../utils/serializers.js';

/** Stores the shopper was invited to (only active ones). */
export async function getClientStores(req: ClientAuthRequest, res: Response) {
    const ids = req.client!.accessibleStoresId || [];
    const stores = await Store.find({ _id: { $in: ids }, status: 'ACTIVE' }).sort({ name: 1 });
    const counts = await Product.aggregate<{ _id: string; count: number }>([
        { $match: { storeId: { $in: stores.map((s) => s._id.toString()) }, status: 'ACTIVE' } },
        { $group: { _id: '$storeId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [c._id, c.count]));
    res.json({ stores: stores.map((s) => serializeClientStore(s, countMap.get(s._id.toString()) || 0)) });
}

/**
 * Catalogue of every store the shopper can enter. Products above the shopper's
 * tier are returned with `isLocked: true` so the UI can show what membership
 * unlocks them; the order endpoints refuse to sell them.
 */
export async function getClientProducts(req: ClientAuthRequest, res: Response) {
    const client = req.client!;
    const stores = await Store.find({ _id: { $in: client.accessibleStoresId || [] }, status: 'ACTIVE' }).select('name');
    const storeNames = new Map(stores.map((s) => [s._id.toString(), s.name]));

    const filter: Record<string, unknown> = { storeId: { $in: [...storeNames.keys()] }, status: { $in: ['ACTIVE', 'OUT_OF_STOCK'] } };
    if (typeof req.query.storeId === 'string' && storeNames.has(req.query.storeId)) {
        filter.storeId = req.query.storeId;
    }

    const products = await Product.find(filter).sort({ isFeatured: -1, createdAt: -1 });
    const tier = client.assignedTier || 'BRONZE';
    res.json({ products: products.map((p) => serializeClientProduct(p, tier, storeNames.get(p.storeId))) });
}

import { beforeEach, describe, expect, it } from 'vitest';
import ClientUser from '../models/clientUser.js';
import Product from '../models/product.js';
import Store from '../models/store.js';
import { resetDemoData } from '../seed/demoData.js';
import { adminAgent, demo, shopperAgent } from './helpers.js';

beforeEach(async () => {
    await resetDemoData();
});

async function productByName(name: string) {
    const p = await Product.findOne({ name });
    if (!p) throw new Error(`missing product ${name}`);
    return p;
}

const address = {
    recipientName: 'Aanya Iyer',
    street: '14 Lavelle Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    zipCode: '560001',
    country: 'India',
};

describe('gated catalogue', () => {
    it('shows only invited stores and marks products above the shopper’s tier as locked', async () => {
        const bronze = await shopperAgent('aanya');
        const stores = await bronze.agent.get('/api/client/stores');
        expect(stores.body.stores.map((s: { name: string }) => s.name).sort()).toEqual(['Aurum Audio', 'Maison Noir']);

        const { body } = await bronze.agent.get('/api/client/products');
        const watch = body.products.find((p: { name: string }) => p.name === 'Meridian Automatic Watch');
        const wallet = body.products.find((p: { name: string }) => p.name === 'Heritage Bifold Wallet');
        expect(watch).toMatchObject({ isLocked: true, requiredTier: 'GOLD' });
        expect(wallet).toMatchObject({ isLocked: false, requiredTier: null });
        expect(body.products.some((p: { storeName: string }) => p.storeName === 'Terra & Co.')).toBe(false);
    });

    it('hides stores that a super admin suspended', async () => {
        await Store.updateOne({ slug: 'aurum-audio' }, { status: 'SUSPENDED' });
        const bronze = await shopperAgent('aanya');
        const stores = await bronze.agent.get('/api/client/stores');
        expect(stores.body.stores.map((s: { name: string }) => s.name)).toEqual(['Maison Noir']);
    });
});

describe('checkout', () => {
    it('prices orders on the server and ignores amounts sent by the browser', async () => {
        const gold = await shopperAgent('rohan');
        const watch = await productByName('Meridian Automatic Watch');

        const res = await gold.agent.post('/api/client/orders').send({
            items: [{ productId: watch.id, quantity: 1 }],
            address,
            paymentMethod: 'UPI',
            totalAmount: 1, // a tampered total is simply ignored
            subtotal: 1,
        });
        expect(res.status).toBe(201);
        const order = res.body.orders[0];
        expect(order.subtotal).toBe(89000);
        expect(order.discountPercent).toBe(10);
        expect(order.totalAmount).toBe(94518); // (89000 - 8900) * 1.18, free Gold shipping
        expect(order.paymentStatus).toBe('PAID');
    });

    it('refuses products above the shopper’s tier', async () => {
        const bronze = await shopperAgent('aanya');
        const watch = await productByName('Meridian Automatic Watch');
        const res = await bronze.agent.post('/api/client/orders').send({ items: [{ productId: watch.id, quantity: 1 }], address });
        expect(res.status).toBe(403);
        expect(res.body.message).toMatch(/reserved for GOLD members/);
    });

    it('refuses products from stores the shopper was not invited to', async () => {
        const bronze = await shopperAgent('aanya');
        const candle = await productByName('Ember Soy Candle');
        const res = await bronze.agent.post('/api/client/orders/quote').send({ items: [{ productId: candle.id, quantity: 1 }] });
        expect(res.status).toBe(400);
    });

    it('reserves stock, records spend and refuses to oversell', async () => {
        const vip = await shopperAgent('meera');
        const ring = await productByName('Solstice Halo Ring'); // 2 in stock
        const before = (await ClientUser.findOne({ username: 'meera' }))!.totalSpent;

        const tooMany = await vip.agent.post('/api/client/orders').send({ items: [{ productId: ring.id, quantity: 3 }], address });
        expect(tooMany.status).toBe(409);

        const ok = await vip.agent.post('/api/client/orders').send({ items: [{ productId: ring.id, quantity: 2 }], address });
        expect(ok.status).toBe(201);
        expect((await productByName('Solstice Halo Ring')).inventory.stockQuantity).toBe(0);

        const after = (await ClientUser.findOne({ username: 'meera' }))!.totalSpent;
        expect(after - before).toBeCloseTo(ok.body.orders[0].totalAmount, 2);
    });

    it('promotes a shopper to Gold as soon as an order takes them past ₹10L', async () => {
        const silver = await shopperAgent('kavya'); // seeded ₹40,000 short of Gold
        const watch = await productByName('Meridian Automatic Watch');
        const jacket = await productByName('Aviator Leather Jacket');

        // Silver members can buy Silver pieces but not Gold ones…
        const locked = await silver.agent.post('/api/client/orders').send({ items: [{ productId: watch.id, quantity: 1 }], address });
        expect(locked.status).toBe(403);

        // …until a ₹47,082 order (₹42,000 − 5% + GST) lifts lifetime spend past ₹10L.
        const res = await silver.agent.post('/api/client/orders').send({ items: [{ productId: jacket.id, quantity: 1 }], address });
        expect(res.status).toBe(201);
        expect(res.body.orders[0].discountPercent).toBe(5);
        expect((await ClientUser.findOne({ username: 'kavya' }))!.assignedTier).toBe('GOLD');

        const unlocked = await silver.agent.post('/api/client/orders/quote').send({ items: [{ productId: watch.id, quantity: 1 }] });
        expect(unlocked.status).toBe(200);
    });

    it('saves a new checkout address with its label only when the order succeeds', async () => {
        const vip = await shopperAgent('meera');
        const ring = await productByName('Solstice Halo Ring'); // 2 in stock
        const count = async () => (await ClientUser.findOne({ username: 'meera' }))!.savedAddresses.length;
        const before = await count();
        const office = { ...address, label: 'Office' };

        const failed = await vip.agent.post('/api/client/orders').send({ items: [{ productId: ring.id, quantity: 5 }], address: office, saveAddress: true });
        expect(failed.status).toBe(409);
        expect(await count()).toBe(before);

        const ok = await vip.agent.post('/api/client/orders').send({ items: [{ productId: ring.id, quantity: 1 }], address: office, saveAddress: true });
        expect(ok.status).toBe(201);
        expect(ok.body.user.addresses).toHaveLength(before + 1);
        expect(ok.body.user.addresses.at(-1).label).toBe('Office');
    });

    it('splits a multi-store cart into one order per store', async () => {
        const gold = await shopperAgent('rohan');
        const [wallet, candle] = await Promise.all([productByName('Heritage Bifold Wallet'), productByName('Ember Soy Candle')]);
        const res = await gold.agent.post('/api/client/orders').send({
            items: [
                { productId: wallet.id, quantity: 1 },
                { productId: candle.id, quantity: 2 },
            ],
            addressId: gold.user.addresses[0].id,
        });
        expect(res.status).toBe(201);
        expect(res.body.orders.map((o: { storeName: string }) => o.storeName).sort()).toEqual(['Maison Noir', 'Terra & Co.']);
    });

    it('upgrades the tier automatically once spend crosses a threshold', async () => {
        await ClientUser.updateOne({ username: 'aanya' }, { totalSpent: 245_000 });
        const bronze = await shopperAgent('aanya');
        const tote = await productByName('Riviera Chain Shoulder Bag');
        const res = await bronze.agent.post('/api/client/orders').send({ items: [{ productId: tote.id, quantity: 1 }], address });
        expect(res.status).toBe(201);
        expect(res.body.user.tier).toBe('SILVER');
    });

    it('lets a shopper cancel a pending order and restores the stock', async () => {
        const gold = await shopperAgent('rohan');
        const chair = await productByName('Saffron Accent Chair');
        const placed = await gold.agent.post('/api/client/orders').send({ items: [{ productId: chair.id, quantity: 2 }], address });
        const orderId = placed.body.orders[0].id;
        expect((await productByName('Saffron Accent Chair')).inventory.stockQuantity).toBe(5);

        const cancelled = await gold.agent.post(`/api/client/orders/${orderId}/cancel`).send({});
        expect(cancelled.status).toBe(200);
        expect(cancelled.body.order.status).toBe('Cancelled');
        expect((await productByName('Saffron Accent Chair')).inventory.stockQuantity).toBe(7);
    });

    it('shows shoppers only their own orders', async () => {
        const bronze = await shopperAgent('aanya');
        const { body } = await bronze.agent.get('/api/client/orders');
        expect(body.orders.length).toBeGreaterThan(0);
        expect(body.orders.every((o: { customer: { email: string } }) => o.customer.email === demo.shoppers.bronze.email)).toBe(true);
    });
});

describe('fulfilment pipeline', () => {
    it('runs Pending → Packed (owner) → Out for delivery → Delivered (platform)', async () => {
        const gold = await shopperAgent('rohan');
        const wallet = await productByName('Heritage Bifold Wallet');
        const placed = await gold.agent.post('/api/client/orders').send({ items: [{ productId: wallet.id, quantity: 1 }], address, paymentMethod: 'CASH_ON_DELIVERY' });
        const id = placed.body.orders[0].id;

        const owner = await adminAgent(demo.owners.maison.email);
        const admin = await adminAgent(demo.superAdmin.email);

        const ownerDispatch = await owner.patch(`/api/orders/${id}/status`, { status: 'Out_for_Delivery' });
        expect(ownerDispatch.status).toBe(409);

        expect((await owner.patch(`/api/orders/${id}/status`, { status: 'Packed', note: 'Gift wrapped' })).status).toBe(200);

        const missingTracking = await admin.patch(`/api/orders/${id}/status`, { status: 'Out_for_Delivery' });
        expect(missingTracking.status).toBe(400);

        const dispatched = await admin.patch(`/api/orders/${id}/status`, {
            status: 'Out_for_Delivery',
            logistics: { carrierName: 'BlueDart', trackingNumber: 'TRK123456' },
        });
        expect(dispatched.status).toBe(200);
        expect(dispatched.body.order.logistics.trackingNumber).toBe('TRK123456');

        const delivered = await admin.patch(`/api/orders/${id}/status`, { status: 'Delivered' });
        expect(delivered.body.order.status).toBe('Delivered');
        expect(delivered.body.order.paymentStatus).toBe('PAID');

        const tracking = await gold.agent.get('/api/client/orders');
        const mine = tracking.body.orders.find((o: { id: string }) => o.id === id);
        expect(mine.statusHistory.map((e: { status: string }) => e.status)).toEqual(['Pending', 'Packed', 'Out_for_Delivery', 'Delivered']);
    });
});

describe('store owner isolation', () => {
    it('sees only their own store’s products, orders and customers', async () => {
        const owner = await adminAgent(demo.owners.maison.email);
        const [products, orders, clients] = await Promise.all([
            owner.get('/api/products'),
            owner.get('/api/orders'),
            owner.get('/api/admin/clients'),
        ]);
        expect(new Set(products.body.products.map((p: { storeName: string }) => p.storeName))).toEqual(new Set(['Maison Noir']));
        expect(new Set(orders.body.orders.map((o: { storeName: string }) => o.storeName))).toEqual(new Set(['Maison Noir']));
        expect(clients.body.clientUsers.length).toBe(4); // aanya, rohan, meera and kavya were invited
    });

    it('cannot edit another store’s products or customers', async () => {
        const owner = await adminAgent(demo.owners.maison.email);
        const candle = await productByName('Ember Soy Candle');
        expect((await owner.put(`/api/products/${candle.id}`, { price: 1 })).status).toBe(403);

        await ClientUser.create({ username: 'terra.only', email: 'terra.only@example.com', fullName: 'Terra Only', password: 'x', accessibleStoresId: [candle.storeId] });
        const stranger = await ClientUser.findOne({ username: 'terra.only' });
        expect((await owner.put(`/api/admin/clients/${stranger!.id}`, { assignedTier: 'VIP_BLACK' })).status).toBe(403);
    });

    it('invites a customer and returns one-time credentials', async () => {
        const owner = await adminAgent(demo.owners.maison.email);
        const res = await owner.post('/api/admin/clients', { email: 'new.member@example.com', fullName: 'New Member', assignedTier: 'SILVER' });
        expect(res.status).toBe(201);
        expect(res.body.credentials.username).toBe('new.member');
        expect(res.body.credentials.temporaryPassword).toMatch(/^Gp-/);

        const login = await shopperAgent('new.member', res.body.credentials.temporaryPassword);
        expect(login.user.mustChangePassword).toBe(true);
        const changed = await login.agent.put('/api/client/password').send({ newPassword: 'MyNewPass123' });
        expect(changed.status).toBe(200);
        expect(changed.body.user.mustChangePassword).toBe(false);
    });

    it('creates products with generated SKUs and validates prices', async () => {
        const owner = await adminAgent(demo.owners.maison.email);
        const bad = await owner.post('/api/products', { name: 'Broken', price: -5, stockQuantity: 1 });
        expect(bad.status).toBe(400);

        const ok = await owner.post('/api/products', { name: 'Silk Scarf', price: 4500, stockQuantity: 10, gatedTier: 'SILVER' });
        expect(ok.status).toBe(201);
        expect(ok.body.product.inventory.sku).toMatch(/^MAI-/);
        expect(ok.body.product.storeName).toBe('Maison Noir');
    });
});

describe('super admin', () => {
    it('creates a store and its owner account in one step', async () => {
        const admin = await adminAgent(demo.superAdmin.email);
        const res = await admin.post('/api/stores', { name: 'Kettle & Kiln', ownerEmail: 'kiln@example.com', ownerName: 'Kiln Owner' });
        expect(res.status).toBe(201);
        expect(res.body.ownerCredentials.email).toBe('kiln@example.com');

        const owner = await adminAgent('kiln@example.com', res.body.ownerCredentials.temporaryPassword);
        const stores = await owner.get('/api/stores');
        expect(stores.body.stores[0].name).toBe('Kettle & Kiln');
    });

    it('reports live analytics for the platform', async () => {
        const admin = await adminAgent(demo.superAdmin.email);
        const res = await admin.get('/api/analytics');
        expect(res.status).toBe(200);
        expect(res.body.kpis.orders).toBe(18); // 19 seeded orders, 1 cancelled
        expect(res.body.revenueByDay).toHaveLength(14);
        expect(res.body.kpis.activeStores).toBe(3);
    });

    it('the demo super admin never sees real (non-demo) stores', async () => {
        await Store.create({ name: 'Real Store', slug: 'real-store', ownerId: 'x', ownerEmail: 'real@example.com' });
        const admin = await adminAgent(demo.superAdmin.email);
        const res = await admin.get('/api/stores');
        expect(res.body.stores.map((s: { name: string }) => s.name)).not.toContain('Real Store');
        await Store.deleteOne({ slug: 'real-store' });
    });

    it('cannot delete or suspend seeded demo stores', async () => {
        const admin = await adminAgent(demo.superAdmin.email);
        const store = await Store.findOne({ slug: 'maison-noir' });
        expect((await admin.del(`/api/stores/${store!.id}`)).status).toBe(403);
        expect((await admin.put(`/api/stores/${store!.id}`, { status: 'SUSPENDED' })).status).toBe(403);
    });
});

describe('demo reset', () => {
    it('requires the cron secret and rebuilds demo data', async () => {
        const anon = await adminAgent(demo.superAdmin.email);
        expect((await anon.get('/api/demo/reset')).status).toBe(401);
        const res = await anon.agent.get('/api/demo/reset').set('Authorization', 'Bearer test-cron-secret');
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ stores: 3, products: 24, shoppers: 4, orders: 19 });
    });
});

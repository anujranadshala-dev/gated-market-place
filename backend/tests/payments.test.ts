import crypto from 'crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ClientUser from '../models/clientUser.js';
import Order from '../models/order.js';
import Product from '../models/product.js';
import { resetDemoData } from '../seed/demoData.js';
import { adminAgent, agent, demo, shopperAgent } from './helpers.js';

/**
 * Razorpay checkout against a fake Razorpay API (global fetch is stubbed), so
 * the tests never reach the network. Signatures are computed exactly the way
 * Razorpay computes them.
 */

const KEY_ID = 'rzp_test_FakeKey123';
const KEY_SECRET = 'fake_secret_for_tests';
const WEBHOOK_SECRET = 'fake_webhook_secret';

interface FakeRazorpay {
    orders: Map<string, { amount: number; receipt: string }>;
    payments: Map<string, { id: string; status: string }[]>; // by order id
    refunds: { paymentId: string; amount: number }[];
    failCreate: boolean;
}

let rzp: FakeRazorpay;

function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
    const url = String(input);
    const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
    const expectedAuth = `Basic ${Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64')}`;
    if ((init?.headers as Record<string, string>)?.Authorization !== expectedAuth) return json(401, { error: { description: 'Authentication failed' } });

    if (url.endsWith('/v1/orders') && init?.method === 'POST') {
        if (rzp.failCreate) return json(400, { error: { description: 'Order amount less than minimum amount allowed' } });
        const body = JSON.parse(String(init.body));
        const id = `order_${crypto.randomBytes(7).toString('hex')}`;
        rzp.orders.set(id, { amount: body.amount, receipt: body.receipt });
        return json(200, { id, amount: body.amount, currency: 'INR', status: 'created' });
    }
    const payments = url.match(/\/v1\/orders\/([^/]+)\/payments$/);
    if (payments) return json(200, { items: (rzp.payments.get(payments[1]) || []).map((p) => ({ ...p, order_id: payments[1] })) });
    const refund = url.match(/\/v1\/payments\/([^/]+)\/refund$/);
    if (refund) {
        const amount = JSON.parse(String(init?.body)).amount;
        rzp.refunds.push({ paymentId: refund[1], amount });
        return json(200, { id: `rfnd_${rzp.refunds.length}`, amount, status: 'processed' });
    }
    return json(404, { error: { description: `fake razorpay: no route ${url}` } });
}

const sign = (orderId: string, paymentId: string) => crypto.createHmac('sha256', KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');

const address = { recipientName: 'Meera Nair', street: '22 Amrita Shergill Marg', city: 'New Delhi', state: 'Delhi', zipCode: '110003', country: 'India' };

async function product(name: string) {
    return (await Product.findOne({ name }))!;
}

async function placeOnline(username = 'meera', productName = 'Pulse Wireless Headphones', quantity = 1) {
    const shopper = await shopperAgent(username);
    const p = await product(productName);
    const res = await shopper.agent.post('/api/client/orders').send({ items: [{ productId: p.id, quantity }], address, paymentMethod: 'RAZORPAY' });
    return { shopper, res, product: p };
}

beforeEach(async () => {
    process.env.RAZORPAY_KEY_ID = KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    rzp = { orders: new Map(), payments: new Map(), refunds: [], failCreate: false };
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
    await resetDemoData();
});

afterEach(() => {
    vi.unstubAllGlobals();
    process.env.RAZORPAY_KEY_ID = '';
    process.env.RAZORPAY_KEY_SECRET = '';
    process.env.RAZORPAY_WEBHOOK_SECRET = '';
});

describe('Razorpay checkout', () => {
    it('tells the shop the public key id and test mode, never the secret', async () => {
        const { body } = await agent().get('/api/meta');
        expect(body.payments.razorpay).toEqual({ keyId: KEY_ID, testMode: true });
        expect(JSON.stringify(body)).not.toContain(KEY_SECRET);

        process.env.RAZORPAY_KEY_ID = '';
        expect((await agent().get('/api/meta')).body.payments.razorpay).toBeNull();
    });

    it('holds stock with payment pending, then confirms on a valid signature and counts the spend once', async () => {
        const spendBefore = (await ClientUser.findOne({ username: 'meera' }))!.totalSpent;
        const { shopper, res, product: p } = await placeOnline();

        expect(res.status).toBe(201);
        const order = res.body.orders[0];
        expect(order.paymentStatus).toBe('PENDING');
        expect(res.body.payment).toMatchObject({ provider: 'razorpay', keyId: KEY_ID, currency: 'INR', testMode: true });
        expect(res.body.payment.amount).toBe(Math.round(order.totalAmount * 100));
        expect(rzp.orders.get(res.body.payment.razorpayOrderId)!.amount).toBe(res.body.payment.amount);
        expect((await product(p.name)).inventory.stockQuantity).toBe(p.inventory.stockQuantity - 1);
        // Not paid yet, so lifetime spend has not moved.
        expect((await ClientUser.findOne({ username: 'meera' }))!.totalSpent).toBe(spendBefore);

        const razorpayOrderId = res.body.payment.razorpayOrderId;
        const verify = () =>
            shopper.agent.post('/api/client/payments/razorpay/verify').send({
                razorpayOrderId,
                razorpayPaymentId: 'pay_Test001',
                razorpaySignature: sign(razorpayOrderId, 'pay_Test001'),
            });

        const ok = await verify();
        expect(ok.status).toBe(200);
        expect(ok.body.orders[0]).toMatchObject({ paymentStatus: 'PAID', payment: { razorpayPaymentId: 'pay_Test001', testMode: true } });
        const spendAfter = (await ClientUser.findOne({ username: 'meera' }))!.totalSpent;
        expect(spendAfter - spendBefore).toBeCloseTo(order.totalAmount, 2);

        // Confirming again (e.g. browser + webhook) changes nothing.
        expect((await verify()).status).toBe(200);
        expect((await ClientUser.findOne({ username: 'meera' }))!.totalSpent).toBe(spendAfter);
    });

    it('rejects a forged signature and leaves the order unpaid', async () => {
        const { shopper, res } = await placeOnline();
        const bad = await shopper.agent.post('/api/client/payments/razorpay/verify').send({
            razorpayOrderId: res.body.payment.razorpayOrderId,
            razorpayPaymentId: 'pay_Forged',
            razorpaySignature: 'f'.repeat(64),
        });
        expect(bad.status).toBe(400);
        expect((await Order.findById(res.body.orders[0].id))!.paymentStatus).toBe('PENDING');
    });

    it('lets only the shopper who placed it confirm or cancel a checkout', async () => {
        const { res } = await placeOnline('meera');
        const rohan = await shopperAgent('rohan');
        const razorpayOrderId = res.body.payment.razorpayOrderId;
        const attempt = await rohan.agent.post('/api/client/payments/razorpay/cancel').send({ razorpayOrderId });
        expect(attempt.status).toBe(404);
        expect((await Order.findById(res.body.orders[0].id))!.status).toBe('Pending');
    });

    it('cancels a closed checkout, returns the stock and charges nothing', async () => {
        const { shopper, res, product: p } = await placeOnline();
        const cancel = await shopper.agent.post('/api/client/payments/razorpay/cancel').send({ razorpayOrderId: res.body.payment.razorpayOrderId });
        expect(cancel.status).toBe(200);
        expect(cancel.body.orders[0]).toMatchObject({ status: 'Cancelled', paymentStatus: 'FAILED' });
        expect((await product(p.name)).inventory.stockQuantity).toBe(p.inventory.stockQuantity);
        expect(rzp.refunds).toHaveLength(0);
    });

    it('refunds a payment that arrives after the checkout was cancelled', async () => {
        const { shopper, res } = await placeOnline();
        const razorpayOrderId = res.body.payment.razorpayOrderId;
        await shopper.agent.post('/api/client/payments/razorpay/cancel').send({ razorpayOrderId });

        const late = await shopper.agent
            .post('/api/client/payments/razorpay/verify')
            .send({ razorpayOrderId, razorpayPaymentId: 'pay_Late', razorpaySignature: sign(razorpayOrderId, 'pay_Late') });
        expect(late.status).toBe(409);
        expect(rzp.refunds).toEqual([{ paymentId: 'pay_Late', amount: res.body.payment.amount }]);
    });

    it('splits a multi-store bag into orders that share one Razorpay payment', async () => {
        const shopper = await shopperAgent('meera');
        const headphones = await product('Pulse Wireless Headphones');
        const candle = await product('Ember Soy Candle');
        const res = await shopper.agent.post('/api/client/orders').send({
            items: [{ productId: headphones.id, quantity: 1 }, { productId: candle.id, quantity: 2 }],
            address,
            paymentMethod: 'RAZORPAY',
        });
        expect(res.status).toBe(201);
        expect(res.body.orders).toHaveLength(2);
        const total = res.body.orders.reduce((s: number, o: { totalAmount: number }) => s + o.totalAmount, 0);
        expect(res.body.payment.amount).toBe(Math.round(total * 100));
        expect(rzp.orders.size).toBe(1);
    });

    it('rolls the orders back if Razorpay refuses to open the payment', async () => {
        rzp.failCreate = true;
        const before = await Order.countDocuments();
        const { res, product: p } = await placeOnline();
        expect(res.status).toBe(502);
        expect(await Order.countDocuments()).toBe(before);
        expect((await product(p.name)).inventory.stockQuantity).toBe(p.inventory.stockQuantity);
    });

    it('refuses simulated card/UPI payments once real payments are switched on', async () => {
        const shopper = await shopperAgent('meera');
        const p = await product('Pulse Wireless Headphones');
        const res = await shopper.agent.post('/api/client/orders').send({ items: [{ productId: p.id, quantity: 1 }], address, paymentMethod: 'UPI' });
        expect(res.status).toBe(400);
        const cod = await shopper.agent.post('/api/client/orders').send({ items: [{ productId: p.id, quantity: 1 }], address, paymentMethod: 'CASH_ON_DELIVERY' });
        expect(cod.status).toBe(201);
    });

    it('stops the store packing an order until it is paid', async () => {
        const { shopper, res } = await placeOnline('meera', 'Heritage Bifold Wallet');
        const owner = await adminAgent(demo.owners.maison.email);
        const orderId = res.body.orders[0].id;

        const early = await owner.patch(`/api/orders/${orderId}/status`, { status: 'Packed' });
        expect(early.status).toBe(409);

        const razorpayOrderId = res.body.payment.razorpayOrderId;
        await shopper.agent
            .post('/api/client/payments/razorpay/verify')
            .send({ razorpayOrderId, razorpayPaymentId: 'pay_Wallet', razorpaySignature: sign(razorpayOrderId, 'pay_Wallet') });
        expect((await owner.patch(`/api/orders/${orderId}/status`, { status: 'Packed' })).status).toBe(200);
    });

    it('refunds the order’s share through Razorpay when a paid order is cancelled', async () => {
        const { shopper, res } = await placeOnline();
        const razorpayOrderId = res.body.payment.razorpayOrderId;
        await shopper.agent
            .post('/api/client/payments/razorpay/verify')
            .send({ razorpayOrderId, razorpayPaymentId: 'pay_Refund', razorpaySignature: sign(razorpayOrderId, 'pay_Refund') });
        const spendPaid = (await ClientUser.findOne({ username: 'meera' }))!.totalSpent;

        const order = res.body.orders[0];
        const cancelled = await shopper.agent.post(`/api/client/orders/${order.id}/cancel`).send({});
        expect(cancelled.status).toBe(200);
        expect(cancelled.body.order).toMatchObject({ status: 'Cancelled', paymentStatus: 'REFUNDED', payment: { refundId: 'rfnd_1' } });
        expect(rzp.refunds).toEqual([{ paymentId: 'pay_Refund', amount: Math.round(order.totalAmount * 100) }]);
        expect(spendPaid - (await ClientUser.findOne({ username: 'meera' }))!.totalSpent).toBeCloseTo(order.totalAmount, 2);
    });

    it('promotes the shopper once the online payment that crosses the threshold is confirmed', async () => {
        const { shopper, res } = await placeOnline('kavya', 'Aviator Leather Jacket');
        expect(res.status).toBe(201);
        expect((await ClientUser.findOne({ username: 'kavya' }))!.assignedTier).toBe('SILVER'); // not paid yet

        const razorpayOrderId = res.body.payment.razorpayOrderId;
        const ok = await shopper.agent
            .post('/api/client/payments/razorpay/verify')
            .send({ razorpayOrderId, razorpayPaymentId: 'pay_Promo', razorpaySignature: sign(razorpayOrderId, 'pay_Promo') });
        expect(ok.body.user.tier).toBe('GOLD');
    });
});

describe('Razorpay webhook', () => {
    const post = (payload: object, secret = WEBHOOK_SECRET) => {
        const raw = JSON.stringify(payload);
        const signature = crypto.createHmac('sha256', secret).update(raw).digest('hex');
        return agent().post('/api/payments/razorpay/webhook').set('Content-Type', 'application/json').set('X-Razorpay-Signature', signature).send(raw);
    };

    it('confirms a captured payment even if the browser never reported back', async () => {
        const { res } = await placeOnline();
        const razorpayOrderId = res.body.payment.razorpayOrderId;
        const hook = await post({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_Hook', order_id: razorpayOrderId, status: 'captured' } } } });
        expect(hook.status).toBe(200);
        expect((await Order.findById(res.body.orders[0].id))!.paymentStatus).toBe('PAID');
    });

    it('rejects a webhook signed with the wrong secret', async () => {
        const { res } = await placeOnline();
        const hook = await post(
            { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_X', order_id: res.body.payment.razorpayOrderId } } } },
            'not-the-secret',
        );
        expect(hook.status).toBe(400);
        expect((await Order.findById(res.body.orders[0].id))!.paymentStatus).toBe('PENDING');
    });
});

describe('abandoned checkouts', () => {
    async function ageOrders() {
        // createdAt is immutable in Mongoose, so back-date it with the raw driver.
        await Order.collection.updateMany({ paymentMethod: 'RAZORPAY' }, { $set: { createdAt: new Date(Date.now() - 45 * 60_000) } });
    }

    it('expires unpaid checkouts after 30 minutes and frees their stock', async () => {
        const { shopper, res, product: p } = await placeOnline();
        await ageOrders();
        const { body } = await shopper.agent.get('/api/client/orders');
        expect(body.orders.find((o: { id: string }) => o.id === res.body.orders[0].id)).toMatchObject({ status: 'Cancelled', paymentStatus: 'FAILED' });
        expect((await product(p.name)).inventory.stockQuantity).toBe(p.inventory.stockQuantity);
    });

    it('confirms instead of expiring when Razorpay shows the payment did go through', async () => {
        const { shopper, res } = await placeOnline();
        rzp.payments.set(res.body.payment.razorpayOrderId, [{ id: 'pay_Reconciled', status: 'captured' }]);
        await ageOrders();
        const { body } = await shopper.agent.get('/api/client/orders');
        expect(body.orders.find((o: { id: string }) => o.id === res.body.orders[0].id)).toMatchObject({ status: 'Pending', paymentStatus: 'PAID' });
    });
});

import crypto from 'crypto';
import { z } from 'zod';
import { IAdminUser } from '../models/AdminUser.js';
import ClientUser, { IClientUser } from '../models/clientUser.js';
import Order, { IOrder, IShippingAddress, OrderStatus } from '../models/order.js';
import Product, { IProduct } from '../models/product.js';
import Store from '../models/store.js';
import { badRequest, conflict, forbidden, HttpError } from '../utils/http.js';
import { refundRazorpayPayment, toPaise } from '../utils/razorpay.js';
import {
    canAccessProduct,
    CustomerTier,
    maxTier,
    priceOrder,
    PriceBreakdown,
    requiredCustomerTier,
    roundMoney,
    tierFromSpend,
} from '../utils/tiers.js';

export const cartItemsSchema = z
    .array(
        z.object({
            productId: z.string().min(1),
            quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(100, 'Maximum 100 per item.'),
        }),
    )
    .min(1, 'Your cart is empty.')
    .max(50);

export const addressSchema = z.object({
    recipientName: z.string().trim().min(2, 'Recipient name is required.').max(80),
    street: z.string().trim().min(3, 'Street address is required.').max(160),
    apartment: z.string().trim().max(80).optional(),
    city: z.string().trim().min(2, 'City is required.').max(60),
    state: z.string().trim().min(2, 'State is required.').max(60),
    zipCode: z.string().trim().min(3, 'PIN / ZIP code is required.').max(12),
    country: z.string().trim().min(2).max(60).default('India'),
    phone: z.string().trim().max(20).optional(),
});

/**
 * CARD and UPI are simulated (treated as paid at once) and are offered only when
 * Razorpay is not configured. RAZORPAY is a real online payment, test or live.
 */
export const PAYMENT_METHODS = ['CARD', 'UPI', 'CASH_ON_DELIVERY', 'RAZORPAY'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface QuoteLine {
    productId: string;
    name: string;
    sku: string;
    imageUrl: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    requiredTier: CustomerTier | null;
}

export interface StoreQuote extends PriceBreakdown {
    storeId: string;
    storeName: string;
    items: QuoteLine[];
}

export interface CartQuote {
    tier: CustomerTier;
    stores: StoreQuote[];
    totals: PriceBreakdown;
}

/**
 * Prices a cart for a customer from the live catalogue. Rejects products the
 * customer cannot access (wrong store, locked tier, inactive, not enough stock).
 */
export async function quoteCart(client: IClientUser, rawItems: { productId: string; quantity: number }[]): Promise<CartQuote> {
    // Merge duplicate lines so stock checks see the full quantity.
    const quantities = new Map<string, number>();
    for (const item of rawItems) {
        quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    }

    const ids = [...quantities.keys()];
    const products = await Product.find({ _id: { $in: ids.filter((id) => /^[a-f0-9]{24}$/i.test(id)) } });
    const byId = new Map(products.map((p) => [p._id.toString(), p]));

    const tier = client.assignedTier || 'BRONZE';
    const allowedStores = new Set(client.accessibleStoresId || []);
    const activeStores = await Store.find({ _id: { $in: [...allowedStores] }, status: 'ACTIVE' }).select('name');
    const storeNames = new Map(activeStores.map((s) => [s._id.toString(), s.name]));

    const groups = new Map<string, QuoteLine[]>();
    for (const [productId, quantity] of quantities) {
        const product = byId.get(productId);
        if (!product || !storeNames.has(product.storeId)) {
            throw badRequest('One of the products in your cart is no longer available.', { productId });
        }
        if (product.status !== 'ACTIVE') {
            throw badRequest(`${product.name} is not available right now.`, { productId });
        }
        if (!canAccessProduct(tier, product.gatedTier)) {
            const needed = requiredCustomerTier(product.gatedTier);
            throw forbidden(`${product.name} is reserved for ${needed?.replace('_', ' ')} members.`);
        }
        const stock = product.inventory?.stockQuantity ?? 0;
        if (stock < quantity) {
            throw conflict(stock === 0 ? `${product.name} is sold out.` : `Only ${stock} left of ${product.name}.`);
        }

        const line: QuoteLine = {
            productId,
            name: product.name,
            sku: product.inventory?.sku || '',
            imageUrl: product.images?.[0] || '',
            quantity,
            unitPrice: product.price,
            lineTotal: roundMoney(product.price * quantity),
            requiredTier: requiredCustomerTier(product.gatedTier),
        };
        groups.set(product.storeId, [...(groups.get(product.storeId) || []), line]);
    }

    const stores: StoreQuote[] = [...groups].map(([storeId, items]) => ({
        storeId,
        storeName: storeNames.get(storeId) || '',
        items,
        ...priceOrder(items.reduce((sum, i) => sum + i.lineTotal, 0), tier),
    }));

    const sum = (key: keyof PriceBreakdown) => roundMoney(stores.reduce((acc, s) => acc + (s[key] as number), 0));
    return {
        tier,
        stores,
        totals: {
            subtotal: sum('subtotal'),
            discountPercent: stores[0]?.discountPercent ?? 0,
            discountAmount: sum('discountAmount'),
            taxAmount: sum('taxAmount'),
            shippingFee: sum('shippingFee'),
            totalAmount: sum('totalAmount'),
        },
    };
}

function newOrderNumber(): string {
    return `GP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

/** An online (Razorpay) order whose payment has not been confirmed yet. */
export function isAwaitingOnlinePayment(order: Pick<IOrder, 'paymentMethod' | 'paymentStatus'>): boolean {
    return order.paymentMethod === 'RAZORPAY' && order.paymentStatus === 'PENDING';
}

/** Lifetime spend counts an order once it is placed, except online orders, which count once paid. */
function spendWasCounted(order: Pick<IOrder, 'paymentMethod' | 'paymentStatus'>): boolean {
    return order.paymentMethod !== 'RAZORPAY' || order.paymentStatus === 'PAID' || order.paymentStatus === 'REFUNDED';
}

export async function releaseStock(lines: { productId: string; quantity: number }[]) {
    await Promise.all(
        lines.map((l) => Product.updateOne({ _id: l.productId }, { $inc: { 'inventory.stockQuantity': l.quantity } })),
    );
}

/** Reserves stock atomically; if any line cannot be reserved, everything reserved so far is released. */
async function reserveStock(lines: QuoteLine[]): Promise<void> {
    const reserved: QuoteLine[] = [];
    for (const line of lines) {
        const updated = await Product.findOneAndUpdate(
            { _id: line.productId, 'inventory.stockQuantity': { $gte: line.quantity } },
            { $inc: { 'inventory.stockQuantity': -line.quantity } },
        );
        if (!updated) {
            await releaseStock(reserved);
            throw conflict(`${line.name} just sold out. Please update your cart.`);
        }
        reserved.push(line);
    }
}

export async function applySpend(clientId: string, delta: number): Promise<void> {
    const client = await ClientUser.findById(clientId);
    if (!client) return;
    client.totalSpent = Math.max(0, roundMoney((client.totalSpent || 0) + delta));
    // Spending can unlock a higher tier; tiers are never lowered automatically.
    client.assignedTier = maxTier(client.assignedTier || 'BRONZE', tierFromSpend(client.totalSpent));
    await client.save();
}

export async function placeOrders(
    client: IClientUser,
    items: { productId: string; quantity: number }[],
    address: IShippingAddress,
    paymentMethod: PaymentMethod,
    notes?: string,
): Promise<IOrder[]> {
    const quote = await quoteCart(client, items);
    const created: IOrder[] = [];

    for (const storeQuote of quote.stores) {
        await reserveStock(storeQuote.items);
        try {
            const now = new Date();
            const order = await Order.create({
                orderNumber: newOrderNumber(),
                storeId: storeQuote.storeId,
                storeName: storeQuote.storeName,
                customer: {
                    id: client._id.toString(),
                    name: client.fullName,
                    email: client.email,
                    phone: address.phone || client.mobileNumber,
                    tier: quote.tier,
                },
                shippingAddress: address,
                items: storeQuote.items.map((i) => ({
                    productId: i.productId,
                    productName: i.name,
                    sku: i.sku,
                    quantity: i.quantity,
                    unitPrice: i.unitPrice,
                    totalPrice: i.lineTotal,
                    isGatedExclusive: Boolean(i.requiredTier),
                    imageUrl: i.imageUrl,
                })),
                subtotal: storeQuote.subtotal,
                discountAmount: storeQuote.discountAmount,
                discountPercent: storeQuote.discountPercent,
                taxAmount: storeQuote.taxAmount,
                shippingFee: storeQuote.shippingFee,
                totalAmount: storeQuote.totalAmount,
                currency: 'INR',
                status: 'Pending',
                // Simulated card/UPI are treated as captured; COD is collected on delivery;
                // Razorpay stays PENDING until the payment signature is verified.
                paymentStatus: paymentMethod === 'CARD' || paymentMethod === 'UPI' ? 'PAID' : 'PENDING',
                paymentMethod,
                payment: paymentMethod === 'RAZORPAY' ? { provider: 'RAZORPAY' } : undefined,
                notes: notes?.slice(0, 500),
                logistics: {},
                statusHistory: [{ status: 'Pending', at: now, note: paymentMethod === 'RAZORPAY' ? 'Order placed · awaiting online payment' : 'Order placed' }],
            });
            created.push(order);
        } catch (error) {
            await releaseStock(storeQuote.items);
            throw error;
        }
    }

    // Online orders add to lifetime spend (and can promote the shopper) once the payment is confirmed.
    if (paymentMethod !== 'RAZORPAY') await applySpend(client._id.toString(), quote.totals.totalAmount);
    return created;
}

export const dispatchSchema = z.object({
    carrierName: z.string().trim().min(2, 'Carrier is required.').max(60),
    trackingNumber: z.string().trim().min(3, 'Tracking number is required.').max(60),
    driverName: z.string().trim().max(60).optional(),
    driverPhone: z.string().trim().max(20).optional(),
    estimatedDeliveryDate: z.coerce.date().optional(),
});

export const transitionSchema = z.object({
    status: z.enum(['Packed', 'Out_for_Delivery', 'Delivered', 'Cancelled']),
    note: z.string().trim().max(300).optional(),
    logistics: dispatchSchema.partial().optional(),
});

const OWNER_TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
    Pending: ['Packed', 'Cancelled'],
};

const ADMIN_TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
    Pending: ['Packed', 'Cancelled'],
    Packed: ['Out_for_Delivery', 'Cancelled'],
    'On the way': ['Delivered'],
    Out_for_Delivery: ['Delivered'],
};

/**
 * Returns stock, reverses lifetime spend and settles the payment of an order
 * being cancelled. A paid Razorpay order is refunded through Razorpay; an
 * unpaid one is marked FAILED (no money was taken).
 */
export async function cancel(order: IOrder): Promise<void> {
    // Refund first: if Razorpay refuses, nothing else has changed and the cancel can simply be retried.
    const paymentId = order.payment?.razorpayPaymentId;
    if (order.paymentMethod === 'RAZORPAY' && order.paymentStatus === 'PAID' && paymentId) {
        // Several store orders can share one payment: refund only this order's share.
        const refund = await refundRazorpayPayment(paymentId, toPaise(order.totalAmount), { orderNumber: order.orderNumber });
        order.set('payment.refundId', refund.id);
    }

    await releaseStock(order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })));
    if (spendWasCounted(order) && order.paymentStatus !== 'REFUNDED') await applySpend(order.customer.id, -order.totalAmount);

    if (isAwaitingOnlinePayment(order)) order.paymentStatus = 'FAILED';
    else if (order.paymentStatus === 'PAID') order.paymentStatus = 'REFUNDED';
}

/**
 * Moves an order through the fulfilment pipeline:
 * Pending → Packed (store owner) → Out_for_Delivery (platform logistics) → Delivered.
 */
export async function transitionOrder(
    order: IOrder,
    actor: IAdminUser,
    input: z.infer<typeof transitionSchema>,
): Promise<IOrder> {
    const allowed = (actor.role === 'SUPER_ADMIN' ? ADMIN_TRANSITIONS : OWNER_TRANSITIONS)[order.status] || [];
    if (!allowed.includes(input.status)) {
        const who = actor.role === 'SUPER_ADMIN' ? 'Platform admins' : 'Store owners';
        throw new HttpError(409, `${who} cannot move an order from "${order.status.replace(/_/g, ' ')}" to "${input.status.replace(/_/g, ' ')}".`);
    }

    if (input.status === 'Packed' && isAwaitingOnlinePayment(order)) {
        throw new HttpError(409, 'This order is waiting for its online payment. Pack it once the payment is confirmed.');
    }

    const now = new Date();
    order.logistics = order.logistics || {};

    if (input.status === 'Packed') {
        order.packedAt = now;
        order.packedByUserId = actor._id.toString();
        if (input.note) order.logistics.shippingNotes = input.note;
    }
    if (input.status === 'Out_for_Delivery') {
        const dispatch = dispatchSchema.safeParse(input.logistics ?? {});
        if (!dispatch.success) throw badRequest('Carrier name and tracking number are required to dispatch.');
        Object.assign(order.logistics, dispatch.data, {
            dispatchedAt: now,
            estimatedDeliveryDate: dispatch.data.estimatedDeliveryDate || new Date(now.getTime() + 2 * 86400000),
        });
    }
    if (input.status === 'Delivered') {
        order.logistics.deliveredAt = now;
        order.paymentStatus = 'PAID';
    }
    if (input.status === 'Cancelled') {
        await cancel(order);
    }

    order.status = input.status;
    order.statusHistory.push({ status: input.status, at: now, note: input.note, by: actor.role });
    order.markModified('logistics');
    await order.save();
    return order;
}

/** Customers may cancel their own order until the store has packed it. */
export async function cancelByCustomer(order: IOrder, reason?: string): Promise<IOrder> {
    if (order.status !== 'Pending') {
        throw conflict('This order has already been packed and can no longer be cancelled.');
    }
    await cancel(order);
    order.status = 'Cancelled';
    order.statusHistory.push({ status: 'Cancelled', at: new Date(), note: reason || 'Cancelled by customer', by: 'CUSTOMER' });
    await order.save();
    return order;
}

export type { IProduct };

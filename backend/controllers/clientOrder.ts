import { Response } from 'express';
import { z } from 'zod';
import ClientUser from '../models/clientUser.js';
import Order, { IShippingAddress } from '../models/order.js';
import { ClientAuthRequest } from '../middleware/clientAuth.js';
import { addressSchema, cancelByCustomer, cartItemsSchema, PAYMENT_METHODS, placeOrders, quoteCart } from '../services/orders.js';
import { expireStaleRazorpayPayments, startRazorpayPayment } from '../services/payments.js';
import { razorpaySettings, requireRazorpay } from '../utils/razorpay.js';
import { logAudit } from '../utils/audit.js';
import { assertObjectId, badRequest, notFound, parseBody } from '../utils/http.js';
import { serializeClientSelf, serializeOrder } from '../utils/serializers.js';

const quoteSchema = z.object({ items: cartItemsSchema });

const placeSchema = z.object({
    items: cartItemsSchema,
    addressId: z.string().optional(),
    address: addressSchema.extend({ label: z.string().trim().max(20).optional() }).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).default('CASH_ON_DELIVERY'),
    notes: z.string().trim().max(500).optional(),
    saveAddress: z.boolean().optional(),
});

/** The shopper's own orders — never other customers' orders. */
export async function getClientOrders(req: ClientAuthRequest, res: Response) {
    if (razorpaySettings()) await expireStaleRazorpayPayments(req.client!._id.toString());
    const orders = await Order.find({ 'customer.id': req.client!._id.toString() }).sort({ createdAt: -1 });
    res.json({ orders: orders.map(serializeOrder) });
}

/** Prices a cart with the shopper's tier discount, tax and shipping, without placing it. */
export async function quoteClientOrder(req: ClientAuthRequest, res: Response) {
    const body = parseBody(quoteSchema, req.body);
    res.json({ quote: await quoteCart(req.client!, body.items) });
}

export async function createClientOrder(req: ClientAuthRequest, res: Response) {
    const body = parseBody(placeSchema, req.body);
    const client = req.client!;

    let address: IShippingAddress;
    if (body.addressId) {
        const saved = client.savedAddresses.id(body.addressId);
        if (!saved) throw badRequest('That saved address no longer exists.');
        address = {
            recipientName: saved.recipientName,
            street: saved.street,
            suite: saved.apartment,
            city: saved.city,
            state: saved.state,
            postalCode: saved.zipCode,
            country: saved.country,
            phone: saved.phone,
        };
    } else if (body.address) {
        address = {
            recipientName: body.address.recipientName,
            street: body.address.street,
            suite: body.address.apartment,
            city: body.address.city,
            state: body.address.state,
            postalCode: body.address.zipCode,
            country: body.address.country,
            phone: body.address.phone,
        };
    } else {
        throw badRequest('Add a shipping address.');
    }

    const online = body.paymentMethod === 'RAZORPAY';
    if (online) {
        requireRazorpay();
        await expireStaleRazorpayPayments(client._id.toString()); // free stock held by abandoned checkouts first
    } else if (razorpaySettings() && body.paymentMethod !== 'CASH_ON_DELIVERY') {
        // With real payments switched on, simulated card/UPI would be a free order.
        throw badRequest('Pay online with Razorpay or choose cash on delivery.');
    }

    const orders = await placeOrders(client, body.items, address, body.paymentMethod, body.notes);
    const payment = online ? await startRazorpayPayment(client, orders) : undefined;

    // Save the new address only once the order went through.
    if (body.address && body.saveAddress) {
        const fresh = await ClientUser.findById(client._id);
        if (fresh && fresh.savedAddresses.length < 10) {
            fresh.savedAddresses.push({ ...body.address, label: body.address.label || 'Home', isDefault: fresh.savedAddresses.length === 0 });
            await fresh.save();
        }
    }
    for (const order of orders) {
        logAudit('CLIENT_ORDER_CREATED', order._id.toString(), 'SHOP_USER', {
            storeId: order.storeId,
            orderNumber: order.orderNumber,
            totalAmount: order.totalAmount,
        });
    }

    // Spend and tier may have changed; return the fresh profile so the UI updates at once.
    const refreshed = await ClientUser.findById(client._id);
    res.status(201).json({
        message: payment
            ? 'Complete the payment to confirm your order.'
            : orders.length > 1
              ? `${orders.length} orders placed.`
              : `Order ${orders[0].orderNumber} placed.`,
        orders: orders.map(serializeOrder),
        payment,
        user: refreshed ? serializeClientSelf(refreshed) : undefined,
    });
}

export async function cancelClientOrder(req: ClientAuthRequest, res: Response) {
    const orderId = assertObjectId(req.params.orderId, 'order id');
    const body = parseBody(z.object({ reason: z.string().trim().max(300).optional() }), req.body);
    const order = await Order.findOne({ _id: orderId, 'customer.id': req.client!._id.toString() });
    if (!order) throw notFound('Order not found.');

    const updated = await cancelByCustomer(order, body.reason);
    logAudit('CLIENT_ORDER_CANCELLED', orderId, 'SHOP_USER', { orderNumber: order.orderNumber });
    res.json({ message: `Order ${updated.orderNumber} was cancelled.`, order: serializeOrder(updated) });
}

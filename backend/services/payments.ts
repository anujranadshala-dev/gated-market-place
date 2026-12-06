import { IClientUser } from '../models/clientUser.js';
import Order, { IOrder } from '../models/order.js';
import { logAudit } from '../utils/audit.js';
import { badRequest, HttpError, notFound } from '../utils/http.js';
import {
    createRazorpayOrder,
    findSuccessfulPayment,
    isValidPaymentSignature,
    refundRazorpayPayment,
    requireRazorpay,
    toPaise,
} from '../utils/razorpay.js';
import { applySpend, cancel, isAwaitingOnlinePayment, releaseStock } from './orders.js';
import { roundMoney } from '../utils/tiers.js';

/**
 * Razorpay checkout, in three steps:
 *
 * 1. `startRazorpayPayment`: after the store orders are placed (stock reserved,
 *    payment PENDING), open one Razorpay order for their combined total.
 * 2. The browser runs Razorpay Checkout and sends back the payment id + signature.
 * 3. `confirmRazorpayPayment`: verify the signature, mark the orders PAID and add
 *    the amount to the shopper's lifetime spend. The webhook calls the same step,
 *    so a payment still lands if the browser closes before reporting back.
 *
 * A checkout the shopper closes is cancelled at once (`abandonRazorpayPayment`),
 * and one left open is expired after `PAYMENT_WINDOW_MINUTES` so stock is never
 * held forever.
 */

export const PAYMENT_WINDOW_MINUTES = 30;

export interface RazorpayCheckout {
    provider: 'razorpay';
    keyId: string;
    razorpayOrderId: string;
    amount: number; // paise
    currency: 'INR';
    testMode: boolean;
    prefill: { name: string; email: string; contact?: string };
}

/** Opens a Razorpay order for freshly placed orders. If Razorpay fails, the orders are rolled back. */
export async function startRazorpayPayment(client: IClientUser, orders: IOrder[]): Promise<RazorpayCheckout> {
    const settings = requireRazorpay();
    const total = roundMoney(orders.reduce((sum, o) => sum + o.totalAmount, 0));

    let razorpayOrderId: string;
    try {
        const rzpOrder = await createRazorpayOrder(toPaise(total), orders[0].orderNumber, {
            orders: orders.map((o) => o.orderNumber).join(', ').slice(0, 250),
            customer: client.username || client.email,
        });
        razorpayOrderId = rzpOrder.id;
    } catch (error) {
        // Nothing was charged: undo the orders so the stock is free again.
        for (const order of orders) {
            await releaseStock(order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })));
            await order.deleteOne();
        }
        throw error;
    }

    await Order.updateMany(
        { _id: { $in: orders.map((o) => o._id) } },
        { $set: { 'payment.razorpayOrderId': razorpayOrderId, 'payment.testMode': settings.testMode } },
    );

    return {
        provider: 'razorpay',
        keyId: settings.keyId,
        razorpayOrderId,
        amount: toPaise(total),
        currency: 'INR',
        testMode: settings.testMode,
        prefill: { name: client.fullName, email: client.email, contact: client.mobileNumber || undefined },
    };
}

async function ordersFor(razorpayOrderId: string, customerId?: string): Promise<IOrder[]> {
    const filter: Record<string, unknown> = { 'payment.razorpayOrderId': razorpayOrderId };
    if (customerId) filter['customer.id'] = customerId;
    return Order.find(filter).sort({ createdAt: 1 });
}

/**
 * Marks the orders of a Razorpay order as paid. Idempotent: confirming twice
 * (browser + webhook) changes nothing the second time. If the checkout had
 * already been cancelled or expired, the payment is refunded instead.
 */
export async function confirmRazorpayPayment(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    source: 'checkout' | 'webhook' | 'reconcile',
    customerId?: string,
): Promise<IOrder[]> {
    const orders = await ordersFor(razorpayOrderId, customerId);
    if (orders.length === 0) throw notFound('No orders found for this payment.');

    const awaiting = orders.filter(isAwaitingOnlinePayment);
    if (awaiting.length === 0) {
        if (orders.every((o) => o.payment?.razorpayPaymentId === razorpayPaymentId)) return orders; // already confirmed
        if (orders.every((o) => o.status === 'Cancelled')) {
            // The shopper paid after the checkout was cancelled or expired: give the money back.
            const total = roundMoney(orders.reduce((sum, o) => sum + o.totalAmount, 0));
            await refundRazorpayPayment(razorpayPaymentId, toPaise(total), { reason: 'Checkout had expired' });
            logAudit('PAYMENT_REFUNDED_LATE', razorpayOrderId, 'SYSTEM', { razorpayPaymentId, source });
            throw new HttpError(409, 'This checkout had expired, so your payment was refunded. Please place the order again.');
        }
        return orders;
    }

    const now = new Date();
    for (const order of awaiting) {
        order.paymentStatus = 'PAID';
        order.set('payment.razorpayPaymentId', razorpayPaymentId);
        order.set('payment.paidAt', now);
        order.statusHistory.push({ status: order.status, at: now, note: 'Payment received via Razorpay', by: 'CUSTOMER' });
        await order.save();
    }
    await applySpend(awaiting[0].customer.id, roundMoney(awaiting.reduce((sum, o) => sum + o.totalAmount, 0)));
    logAudit('PAYMENT_CONFIRMED', razorpayOrderId, 'SHOP_USER', { razorpayPaymentId, source, orders: awaiting.length });
    return orders;
}

/** Verifies the checkout signature, then confirms the payment. */
export async function verifyCheckoutPayment(
    customerId: string,
    input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string },
): Promise<IOrder[]> {
    if (!isValidPaymentSignature(input.razorpayOrderId, input.razorpayPaymentId, input.razorpaySignature)) {
        throw badRequest('We could not verify this payment. If money was deducted, it will be refunded automatically.');
    }
    return confirmRazorpayPayment(input.razorpayOrderId, input.razorpayPaymentId, 'checkout', customerId);
}

/** Cancels the still-unpaid orders of a checkout (window closed, payment failed or expired). */
export async function abandonRazorpayPayment(razorpayOrderId: string, reason: string, customerId?: string): Promise<IOrder[]> {
    const orders = await ordersFor(razorpayOrderId, customerId);
    if (orders.length === 0) throw notFound('No orders found for this payment.');

    const now = new Date();
    for (const order of orders.filter((o) => isAwaitingOnlinePayment(o) && o.status === 'Pending')) {
        await cancel(order); // returns stock, marks the payment FAILED
        order.status = 'Cancelled';
        order.set('payment.failureReason', reason);
        order.statusHistory.push({ status: 'Cancelled', at: now, note: reason, by: 'SYSTEM' });
        await order.save();
    }
    return ordersFor(razorpayOrderId, customerId);
}

/**
 * Expires online checkouts that were never completed, so their stock is
 * released. Before cancelling, it asks Razorpay whether a payment did go
 * through (for example when the browser closed mid-redirect) and confirms
 * those instead.
 */
export async function expireStaleRazorpayPayments(customerId?: string): Promise<number> {
    const cutoff = new Date(Date.now() - PAYMENT_WINDOW_MINUTES * 60_000);
    const filter: Record<string, unknown> = {
        paymentMethod: 'RAZORPAY',
        paymentStatus: 'PENDING',
        status: 'Pending',
        createdAt: { $lt: cutoff },
    };
    if (customerId) filter['customer.id'] = customerId;

    const stale = await Order.find(filter).select('payment.razorpayOrderId');
    const razorpayOrderIds = [...new Set(stale.map((o) => o.payment?.razorpayOrderId).filter((id): id is string => Boolean(id)))];

    let expired = 0;
    for (const id of razorpayOrderIds) {
        try {
            const payment = await findSuccessfulPayment(id);
            if (payment) {
                await confirmRazorpayPayment(id, payment.id, 'reconcile');
                continue;
            }
        } catch {
            // Razorpay unreachable: skip this one and try again on the next sweep.
            continue;
        }
        await abandonRazorpayPayment(id, `Payment not completed within ${PAYMENT_WINDOW_MINUTES} minutes`);
        expired++;
    }
    return expired;
}

import { Request, Response } from 'express';
import { z } from 'zod';
import ClientUser from '../models/clientUser.js';
import { ClientAuthRequest } from '../middleware/clientAuth.js';
import { abandonRazorpayPayment, confirmRazorpayPayment, verifyCheckoutPayment } from '../services/payments.js';
import { logAudit } from '../utils/audit.js';
import { badRequest, parseBody } from '../utils/http.js';
import { isValidWebhookSignature, razorpaySettings } from '../utils/razorpay.js';
import { serializeClientSelf, serializeOrder } from '../utils/serializers.js';

const verifySchema = z.object({
    razorpayOrderId: z.string().trim().min(1).max(64),
    razorpayPaymentId: z.string().trim().min(1).max(64),
    razorpaySignature: z.string().trim().min(1).max(256),
});

/** Step 3 of checkout: the browser reports a successful Razorpay payment. */
export async function verifyRazorpayPayment(req: ClientAuthRequest, res: Response) {
    const body = parseBody(verifySchema, req.body);
    const orders = await verifyCheckoutPayment(req.client!._id.toString(), body);
    const refreshed = await ClientUser.findById(req.client!._id);
    res.json({
        message: orders.length > 1 ? `Payment received. ${orders.length} orders confirmed.` : `Payment received. Order ${orders[0].orderNumber} confirmed.`,
        orders: orders.map(serializeOrder),
        user: refreshed ? serializeClientSelf(refreshed) : undefined,
    });
}

const abandonSchema = z.object({
    razorpayOrderId: z.string().trim().min(1).max(64),
    reason: z.enum(['dismissed', 'failed']).default('dismissed'),
    description: z.string().trim().max(200).optional(),
});

/** The shopper closed the payment window or the payment failed: release the held orders. */
export async function abandonRazorpayCheckout(req: ClientAuthRequest, res: Response) {
    const body = parseBody(abandonSchema, req.body);
    const reason =
        body.reason === 'failed'
            ? `Payment failed${body.description ? `: ${body.description}` : ''}`
            : 'Payment window closed before paying';
    const orders = await abandonRazorpayPayment(body.razorpayOrderId, reason, req.client!._id.toString());
    res.json({ message: 'Checkout cancelled. Nothing was charged.', orders: orders.map(serializeOrder) });
}

/**
 * Razorpay webhook (configure `payment.captured` and `order.paid` in the
 * dashboard, pointing at /api/payments/razorpay/webhook). It confirms payments
 * even if the shopper's browser never reported back.
 */
export async function razorpayWebhook(req: Request, res: Response) {
    if (!razorpaySettings()?.webhookSecret) {
        res.status(503).json({ message: 'Razorpay webhooks are not configured (RAZORPAY_WEBHOOK_SECRET).' });
        return;
    }
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    const signature = req.get('x-razorpay-signature') || '';
    if (!raw || !isValidWebhookSignature(raw, signature)) throw badRequest('Invalid webhook signature.');

    const event = req.body as {
        event?: string;
        payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
    };
    const payment = event.payload?.payment?.entity;

    if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment?.id && payment.order_id) {
        try {
            await confirmRazorpayPayment(payment.order_id, payment.id, 'webhook');
        } catch (error) {
            // Unknown or already-refunded orders: acknowledge so Razorpay does not retry forever.
            logAudit('WEBHOOK_IGNORED', payment.order_id, 'SYSTEM', { reason: error instanceof Error ? error.message : 'unknown' });
        }
    }
    res.json({ received: true });
}

import crypto from 'crypto';
import { HttpError } from './http.js';

/**
 * A small Razorpay client: the REST calls the checkout needs, plus signature
 * checks. It talks to the API with `fetch` so there is no SDK to bundle into
 * the serverless function.
 *
 * Keys come from the environment (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).
 * With `rzp_test_` keys every payment is a test payment: no real money moves.
 */

/** Overridable only so local end-to-end runs can point at a stand-in server; leave unset in production. */
const apiBase = () => (process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com/v1').replace(/\/$/, '');

export interface RazorpaySettings {
    keyId: string;
    keySecret: string;
    webhookSecret?: string;
    testMode: boolean;
}

/** The current Razorpay settings, or null when online payments are not configured. */
export function razorpaySettings(): RazorpaySettings | null {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) return null;
    return {
        keyId,
        keySecret,
        webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || undefined,
        testMode: keyId.startsWith('rzp_test_'),
    };
}

export function requireRazorpay(): RazorpaySettings {
    const settings = razorpaySettings();
    if (!settings) throw new HttpError(400, 'Online payments are not set up on this server. Choose cash on delivery.');
    return settings;
}

/** Rupees → paise, the unit Razorpay works in. */
export const toPaise = (amount: number) => Math.round(amount * 100);

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const { keyId, keySecret } = requireRazorpay();
    let res: Response;
    try {
        res = await fetch(`${apiBase()}${path}`, {
            method,
            headers: {
                Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
                'Content-Type': 'application/json',
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(15_000),
        });
    } catch (error) {
        throw new HttpError(502, 'Could not reach the payment provider. Please try again.', error instanceof Error ? error.message : undefined);
    }

    const data = (await res.json().catch(() => ({}))) as T & { error?: { description?: string; code?: string } };
    if (!res.ok) {
        const reason = data.error?.description || `HTTP ${res.status}`;
        if (res.status === 401) {
            throw new HttpError(502, 'The payment provider rejected the API keys. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.');
        }
        throw new HttpError(502, `Payment provider error: ${reason}`);
    }
    return data;
}

export interface RazorpayOrder {
    id: string;
    amount: number;
    currency: string;
    receipt?: string;
    status: 'created' | 'attempted' | 'paid';
}

export interface RazorpayPayment {
    id: string;
    order_id: string;
    amount: number;
    status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
    method?: string;
}

export function createRazorpayOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
    return call<RazorpayOrder>('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt: receipt.slice(0, 40), notes });
}

/** A successful (authorized or captured) payment against a Razorpay order, if there is one. */
export async function findSuccessfulPayment(razorpayOrderId: string): Promise<RazorpayPayment | null> {
    const { items } = await call<{ items: RazorpayPayment[] }>('GET', `/orders/${encodeURIComponent(razorpayOrderId)}/payments`);
    return items.find((p) => p.status === 'captured' || p.status === 'authorized') ?? null;
}

export function refundRazorpayPayment(paymentId: string, amountPaise: number, notes: Record<string, string> = {}) {
    return call<{ id: string; amount: number; status: string }>('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, {
        amount: amountPaise,
        notes,
    });
}

function safeEqualHex(expected: string, received: string): boolean {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(received || '', 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Checkout signature: HMAC-SHA256(order_id + "|" + payment_id) with the key secret. */
export function isValidPaymentSignature(razorpayOrderId: string, razorpayPaymentId: string, signature: string): boolean {
    const { keySecret } = requireRazorpay();
    const expected = crypto.createHmac('sha256', keySecret).update(`${razorpayOrderId}|${razorpayPaymentId}`).digest('hex');
    return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC-SHA256 of the raw request body with the webhook secret. */
export function isValidWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const secret = razorpaySettings()?.webhookSecret;
    if (!secret) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    return safeEqualHex(expected, signature);
}

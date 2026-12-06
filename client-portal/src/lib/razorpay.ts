import type { RazorpayCheckout } from './types';

/** Razorpay Checkout's script is loaded on demand, only when a shopper pays online. */
const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', handler: (response: { error?: { description?: string } }) => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Could not load Razorpay. Check your connection (or ad blocker) and try again.'));
    };
    document.body.appendChild(script);
  });
  return loading;
}

export type RazorpayOutcome =
  | { status: 'paid'; razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }
  | { status: 'dismissed'; lastError?: string };

/**
 * Opens Razorpay Checkout and resolves once the shopper pays or closes it.
 * Failed attempts keep the window open so they can retry; the last failure
 * reason is reported if they then close it.
 */
export async function payWithRazorpay(checkout: RazorpayCheckout, description: string, accent = '#16161f'): Promise<RazorpayOutcome> {
  await loadScript();
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error('Razorpay did not load. Please try again.');

  return new Promise((resolve) => {
    let lastError: string | undefined;
    const rzp = new Razorpay({
      key: checkout.keyId,
      order_id: checkout.razorpayOrderId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: 'GatedPulse',
      description,
      prefill: checkout.prefill,
      theme: { color: accent },
      handler: (res: RazorpaySuccess) =>
        resolve({
          status: 'paid',
          razorpayOrderId: res.razorpay_order_id,
          razorpayPaymentId: res.razorpay_payment_id,
          razorpaySignature: res.razorpay_signature,
        }),
      modal: {
        confirm_close: true,
        ondismiss: () => resolve({ status: 'dismissed', lastError }),
      },
    });
    rzp.on('payment.failed', (response) => {
      lastError = response.error?.description || 'The payment failed.';
    });
    rzp.open();
  });
}

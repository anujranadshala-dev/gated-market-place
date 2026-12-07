import confetti from 'canvas-confetti';
import { motion } from 'motion/react';
import { ArrowLeft, Banknote, Check, CheckCircle2, Copy, CreditCard, FlaskConical, MapPin, Plus, ShieldCheck, ShoppingBag, Smartphone, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AddressFields, EMPTY_ADDRESS, validateAddress } from '../components/AddressForm';
import { EmptyState, ErrorNote, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { payWithRazorpay } from '../lib/razorpay';
import { money, TIER_LABEL } from '../lib/format';
import type { AddressInput, Order, PaymentMethod, Quote } from '../lib/types';
import { clearCart, setUser, toast, useAppDispatch, useAppSelector } from '../store';

type PaymentOption = { id: PaymentMethod; label: string; hint: string; icon: typeof CreditCard };

const COD: PaymentOption = { id: 'CASH_ON_DELIVERY', label: 'Cash on delivery', hint: 'Pay the courier', icon: Banknote };

/** With Razorpay keys on the server, shoppers pay for real (test or live); otherwise payments are simulated. */
const ONLINE_PAYMENTS: PaymentOption[] = [{ id: 'RAZORPAY', label: 'Pay online', hint: 'UPI, cards, netbanking · Razorpay', icon: Wallet }, COD];
const SIMULATED_PAYMENTS: PaymentOption[] = [
  { id: 'UPI', label: 'UPI', hint: 'Paid instantly', icon: Smartphone },
  { id: 'CARD', label: 'Card', hint: 'Paid instantly', icon: CreditCard },
  COD,
];

/** Razorpay's test cards for Indian (domestic) payments: razorpay.com/docs/payments/payments/test-card-details */
const TEST_CARDS = [
  { network: 'Visa', kind: 'Debit', number: '4100 2800 0000 1007' },
  { network: 'Mastercard', kind: 'Credit', number: '5555 5100 0008 1006' },
  { network: 'RuPay', kind: 'Credit', number: '6527 6589 0000 1005' },
  { network: 'Mastercard', kind: 'Prepaid', number: '5180 2872 0009 1001' },
] as const;

async function copyText(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.info(text);
  }
}

export default function CheckoutPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user)!;
  const items = useAppSelector((s) => s.cart.items);
  const razorpay = useAppSelector((s) => s.auth.meta?.payments?.razorpay ?? null);
  const paymentOptions = razorpay ? ONLINE_PAYMENTS : SIMULATED_PAYMENTS;

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoting, setQuoting] = useState(true);
  const [addressId, setAddressId] = useState<string>(() => user.addresses.find((a) => a.isDefault)?.id ?? user.addresses[0]?.id ?? 'new');
  const [newAddress, setNewAddress] = useState<AddressInput>({ ...EMPTY_ADDRESS, recipientName: user.fullName, phone: user.mobileNumber });
  const [saveAddress, setSaveAddress] = useState(true);
  const [payment, setPayment] = useState<PaymentMethod>(razorpay ? 'RAZORPAY' : 'UPI');
  const [paying, setPaying] = useState(false);
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState<Order[] | null>(null);

  const lines = useMemo(() => items.map((i) => ({ productId: i.productId, quantity: i.quantity })), [items]);
  const linesKey = JSON.stringify(lines);

  // Prices always come from the server: the cart only stores product ids and quantities.
  useEffect(() => {
    if (!lines.length) return;
    let cancelled = false;
    setQuoting(true);
    setQuoteError('');
    api
      .quote(lines)
      .then((q) => !cancelled && setQuote(q))
      .catch((e: Error) => !cancelled && setQuoteError(e.message))
      .finally(() => !cancelled && setQuoting(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey]);

  // Meta can arrive after the first render: keep the selected method valid for the current mode.
  useEffect(() => {
    if (!paymentOptions.some((p) => p.id === payment)) setPayment(paymentOptions[0].id);
  }, [paymentOptions, payment]);

  const celebrate = (orders: Order[], updated?: typeof user) => {
    if (updated) dispatch(setUser(updated));
    dispatch(clearCart());
    setPlaced(orders);
    window.scrollTo({ top: 0 });
    void confetti({ particleCount: 140, spread: 80, origin: { y: 0.3 }, colors: ['#e9bf5a', '#16161f', '#ffffff', '#d4a437'] });
    if (updated && updated.tier !== user.tier) toast.success(`You've been promoted to ${TIER_LABEL[updated.tier]}!`);
  };

  const place = async () => {
    setError('');
    if (addressId === 'new') {
      const problem = validateAddress(newAddress);
      if (problem) return setError(problem);
    }
    setPlacing(true);
    try {
      const res = await api.placeOrder({
        items: lines,
        paymentMethod: payment,
        notes: notes.trim() || undefined,
        ...(addressId === 'new' ? { address: newAddress, saveAddress } : { addressId }),
      });
      if (!res.payment) return celebrate(res.orders, res.user);

      // Online payment: the orders are held (stock reserved) until Razorpay confirms the payment.
      setPaying(true);
      const checkout = res.payment;
      const label = res.orders.length > 1 ? `${res.orders.length} orders · ${res.orders.map((o) => o.storeName).join(', ')}` : `Order ${res.orders[0].orderNumber}`;
      let outcome;
      try {
        outcome = await payWithRazorpay(checkout, label);
      } catch (e) {
        await api.cancelRazorpay(checkout.razorpayOrderId, 'failed', 'Razorpay could not be opened').catch(() => undefined);
        throw e;
      }
      if (outcome.status === 'paid') {
        const confirmed = await api.verifyRazorpay(outcome);
        return celebrate(confirmed.orders, confirmed.user);
      }
      await api.cancelRazorpay(checkout.razorpayOrderId, outcome.lastError ? 'failed' : 'dismissed', outcome.lastError).catch(() => undefined);
      if (outcome.lastError) setError(`${outcome.lastError} Nothing was charged — your bag is still here.`);
      else toast.info('Payment cancelled. Nothing was charged — your bag is still here.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not place your order.');
    } finally {
      setPlacing(false);
      setPaying(false);
    }
  };

  if (placed) {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-xl text-center">
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15">
          <CheckCircle2 size={38} />
        </span>
        <h1 className="mt-6 font-display text-4xl font-semibold">Thank you, {user.fullName.split(' ')[0]}.</h1>
        <p className="mt-3 text-ink-500 dark:text-ink-400">
          {placed.length > 1 ? `Your bag was split into ${placed.length} orders — one per store — so each can ship as soon as it's packed.` : 'Your order is with the store. You can cancel any time until it is packed.'}
        </p>
        <div className="card mt-8 divide-y divide-ink-100 text-left dark:divide-ink-800">
          {placed.map((o) => (
            <div key={o.id} className="flex items-center justify-between p-5">
              <div>
                <p className="font-mono text-sm font-semibold">{o.orderNumber}</p>
                <p className="text-xs text-ink-500">{o.storeName} · {o.items.length} {o.items.length === 1 ? 'item' : 'items'}</p>
              </div>
              <p className="font-semibold">{money(o.totalAmount, true)}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/orders" className="btn-primary">Track orders</Link>
          <Link to="/" className="btn-secondary">Keep shopping</Link>
        </div>
      </motion.div>
    );
  }

  if (!items.length) {
    return (
      <div className="card">
        <EmptyState icon={ShoppingBag} title="Your bag is empty">
          <Link to="/" className="font-semibold underline">Browse your stores</Link> to add something.
        </EmptyState>
      </div>
    );
  }

  const t = quote?.totals;

  return (
    <div>
      <button type="button" onClick={() => navigate(-1)} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-900 dark:hover:text-white">
        <ArrowLeft size={16} /> Back
      </button>
      <h1 className="font-display text-4xl font-semibold">Checkout</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          {/* Address */}
          <section className="card p-6">
            <h2 className="flex items-center gap-2 font-semibold"><MapPin size={18} /> Delivery address</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {user.addresses.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAddressId(a.id)}
                  className={`relative rounded-2xl border p-4 text-left text-sm transition ${addressId === a.id ? 'border-ink-950 ring-2 ring-ink-950/10 dark:border-gold-400 dark:ring-gold-400/20' : 'border-ink-200 hover:border-ink-300 dark:border-ink-700'}`}
                >
                  {addressId === a.id && <Check size={16} className="absolute right-3 top-3 text-ink-950 dark:text-gold-400" />}
                  <p className="font-semibold">{a.label}{a.isDefault && <span className="ml-2 text-xs font-normal text-ink-400">default</span>}</p>
                  <p className="mt-1 text-ink-500 dark:text-ink-400">{a.recipientName}<br />{a.street}{a.apartment ? `, ${a.apartment}` : ''}<br />{a.city}, {a.state} {a.zipCode}</p>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAddressId('new')}
                className={`flex min-h-28 items-center justify-center gap-2 rounded-2xl border border-dashed p-4 text-sm font-medium transition ${addressId === 'new' ? 'border-ink-950 text-ink-950 dark:border-gold-400 dark:text-gold-300' : 'border-ink-300 text-ink-500 hover:border-ink-400 dark:border-ink-700'}`}
              >
                <Plus size={16} /> New address
              </button>
            </div>
            {addressId === 'new' && (
              <div className="mt-5 border-t border-ink-100 pt-5 dark:border-ink-800">
                <AddressFields value={newAddress} onChange={setNewAddress} showLabel={saveAddress} />
                <label className="mt-4 flex items-center gap-2 text-sm text-ink-600 dark:text-ink-300">
                  <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} className="h-4 w-4 accent-ink-900" /> Save to my addresses
                </label>
              </div>
            )}
          </section>

          {/* Payment */}
          <section className="card p-6">
            <h2 className="flex items-center gap-2 font-semibold"><CreditCard size={18} /> Payment</h2>
            <div className={`mt-4 grid gap-3 ${paymentOptions.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
              {paymentOptions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPayment(p.id)}
                  className={`rounded-2xl border p-4 text-left transition ${payment === p.id ? 'border-ink-950 ring-2 ring-ink-950/10 dark:border-gold-400 dark:ring-gold-400/20' : 'border-ink-200 hover:border-ink-300 dark:border-ink-700'}`}
                >
                  <p.icon size={20} />
                  <p className="mt-3 text-sm font-semibold">{p.label}</p>
                  <p className="text-xs text-ink-500">{p.hint}</p>
                </button>
              ))}
            </div>
            {razorpay?.testMode && payment === 'RAZORPAY' ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <p className="flex items-center gap-1.5 font-semibold"><FlaskConical size={14} /> Razorpay test mode: no real money moves</p>
                <p className="mt-3 font-medium">Indian test cards <span className="font-normal opacity-80">(tap to copy · any future expiry · any CVV · any 4–10 digit OTP)</span></p>
                <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                  {TEST_CARDS.map((c) => (
                    <li key={c.number}>
                      <button
                        type="button"
                        onClick={() => copyText(c.number.replace(/\s/g, ''), `${c.network} test card copied.`)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white/70 px-2.5 py-1.5 text-left transition hover:border-amber-400 dark:border-amber-500/20 dark:bg-black/20 dark:hover:border-amber-400/60"
                        title={`Copy ${c.network} ${c.kind}`}
                      >
                        <span>
                          <span className="block font-mono text-[13px] tracking-wide">{c.number}</span>
                          <span className="opacity-75">{c.network} · {c.kind}</span>
                        </span>
                        <Copy size={13} className="shrink-0 opacity-60" />
                      </button>
                    </li>
                  ))}
                </ul>
                <ul className="mt-3 space-y-1">
                  <li>UPI: <code className="font-mono">success@razorpay</code> (or <code className="font-mono">failure@razorpay</code> to try a failed payment)</li>
                  <li>Netbanking: pick any bank, then choose <em>Success</em></li>
                  <li>To try a declined card, use <code className="font-mono">4100 2800 0006 0003</code> and choose <em>Failure</em> on the bank page</li>
                </ul>
              </div>
            ) : razorpay && payment === 'RAZORPAY' ? (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-400"><ShieldCheck size={13} /> Secure payment by Razorpay. Your order is confirmed once the payment succeeds.</p>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-400"><ShieldCheck size={13} /> {razorpay ? 'Pay the courier in cash or UPI on delivery.' : 'Payments are simulated in this demo — no money moves.'}</p>
            )}
          </section>

          <section className="card p-6">
            <label className="label" htmlFor="notes">Note for the store <span className="font-normal text-ink-400">optional</span></label>
            <textarea id="notes" rows={2} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Gift wrap, delivery instructions…" maxLength={500} />
          </section>
        </div>

        {/* Summary */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6">
            <h2 className="font-semibold">Order summary</h2>
            {quoteError && <div className="mt-4"><ErrorNote>{quoteError} Update your bag to continue.</ErrorNote></div>}
            {quoting && !quote ? (
              <div className="mt-4 space-y-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-12" />)}</div>
            ) : (
              quote && (
                <div className={`mt-4 space-y-5 transition ${quoting ? 'opacity-50' : ''}`}>
                  {quote.stores.map((s) => (
                    <div key={s.storeId}>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-ink-400">{s.storeName}</p>
                      <ul className="space-y-2.5">
                        {s.items.map((i) => (
                          <li key={i.productId} className="flex items-center gap-3 text-sm">
                            <span className="relative">
                              <img src={i.imageUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
                              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink-950 px-1 text-[10px] font-bold text-white dark:bg-white dark:text-ink-950">{i.quantity}</span>
                            </span>
                            <span className="line-clamp-2 flex-1">{i.name}</span>
                            <span className="tabular-nums">{money(i.lineTotal)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {t && (
                    <dl className="space-y-2 border-t border-ink-100 pt-4 text-sm dark:border-ink-800">
                      <div className="flex justify-between text-ink-500"><dt>Subtotal</dt><dd className="tabular-nums">{money(t.subtotal, true)}</dd></div>
                      {t.discountAmount > 0 && (
                        <div className="flex justify-between text-emerald-600 dark:text-emerald-400"><dt>{TIER_LABEL[quote.tier]} discount ({t.discountPercent}%)</dt><dd className="tabular-nums">− {money(t.discountAmount, true)}</dd></div>
                      )}
                      <div className="flex justify-between text-ink-500"><dt>GST (18%)</dt><dd className="tabular-nums">{money(t.taxAmount, true)}</dd></div>
                      <div className="flex justify-between text-ink-500"><dt>Shipping</dt><dd className="tabular-nums">{t.shippingFee ? money(t.shippingFee, true) : 'Free'}</dd></div>
                      <div className="flex justify-between border-t border-ink-100 pt-3 text-lg font-bold dark:border-ink-800"><dt>Total</dt><dd className="tabular-nums">{money(t.totalAmount, true)}</dd></div>
                    </dl>
                  )}
                </div>
              )
            )}
            {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
            <button type="button" className="btn-gold mt-6 h-12 w-full text-base" onClick={place} disabled={placing || quoting || !!quoteError || !quote}>
              {paying ? (
                <span className="flex items-center gap-2"><Spinner /> Waiting for payment…</span>
              ) : placing ? (
                <Spinner />
              ) : payment === 'RAZORPAY' ? (
                `Pay${t ? ` ${money(t.totalAmount)}` : ''} securely`
              ) : (
                `Place order${t ? ` · ${money(t.totalAmount)}` : ''}`
              )}
            </button>
            {quote && quote.stores.length > 1 && <p className="mt-3 text-center text-xs text-ink-400">Ships as {quote.stores.length} separate orders, one per store.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}

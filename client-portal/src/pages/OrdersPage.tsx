import { AnimatePresence, motion } from 'motion/react';
import { Ban, Check, ChevronDown, Clock, Copy, MapPin, Package, PackageCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorNote, Spinner, StatusPill } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, money, PAYMENT_LABEL, paymentStatusText, STATUS_LABEL } from '../lib/format';
import type { Order, OrderStatus } from '../lib/types';
import { useAsync } from '../lib/useAsync';
import { restoreSession, toast, useAppDispatch } from '../store';

const STEPS: { status: OrderStatus; label: string; icon: typeof Package }[] = [
  { status: 'Pending', label: 'Placed', icon: Clock },
  { status: 'Packed', label: 'Packed', icon: Package },
  { status: 'Out_for_Delivery', label: 'On its way', icon: Truck },
  { status: 'Delivered', label: 'Delivered', icon: PackageCheck },
];

const stepIndex = (s: OrderStatus) => STEPS.findIndex((x) => x.status === (s === 'On the way' ? 'Out_for_Delivery' : s));

type Filter = 'active' | 'delivered' | 'cancelled' | 'all';

export default function OrdersPage() {
  const orders = useAsync(() => api.orders(), []);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const list = (orders.data ?? []).filter((o) => {
    if (filter === 'active') return !['Delivered', 'Cancelled'].includes(o.status);
    if (filter === 'delivered') return o.status === 'Delivered';
    if (filter === 'cancelled') return o.status === 'Cancelled';
    return true;
  });

  const replace = (order: Order) => orders.setData((prev) => (prev ?? []).map((o) => (o.id === order.id ? order : o)));

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-4xl font-semibold">Your orders</h1>
      <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">Follow every order from the store’s packing table to your door.</p>

      <div className="mt-6 flex gap-1.5 overflow-x-auto">
        {(['all', 'active', 'delivered', 'cancelled'] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium capitalize transition ${filter === f ? 'bg-ink-950 text-white dark:bg-white dark:text-ink-950' : 'bg-white text-ink-600 hover:bg-ink-100 dark:bg-ink-900 dark:text-ink-300'}`}
          >
            {f === 'active' ? 'In progress' : f}
          </button>
        ))}
      </div>

      {orders.error && <div className="mt-6"><ErrorNote>{orders.error}</ErrorNote></div>}

      <div className="mt-6 space-y-4">
        {orders.loading ? (
          [1, 2, 3].map((i) => <div key={i} className="skeleton h-28" />)
        ) : list.length === 0 ? (
          <div className="card">
            <EmptyState icon={Package} title={orders.data?.length ? 'Nothing here' : 'No orders yet'}>
              {orders.data?.length ? 'Try another filter.' : <><Link to="/" className="font-semibold underline">Visit your stores</Link> to place your first order.</>}
            </EmptyState>
          </div>
        ) : (
          list.map((o) => <OrderCard key={o.id} order={o} open={openId === o.id} onToggle={() => setOpenId(openId === o.id ? null : o.id)} onChange={replace} />)
        )}
      </div>
    </div>
  );
}

function OrderCard({ order, open, onToggle, onChange }: { order: Order; open: boolean; onToggle: () => void; onChange: (o: Order) => void }) {
  const dispatch = useAppDispatch();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = stepIndex(order.status);
  const cancelled = order.status === 'Cancelled';
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);

  const cancel = async () => {
    setBusy(true);
    try {
      const res = await api.cancelOrder(order.id);
      onChange(res.order);
      toast.success(res.message);
      setConfirming(false);
      void dispatch(restoreSession()); // lifetime spend changed
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not cancel the order.');
    } finally {
      setBusy(false);
    }
  };

  const copyTracking = async () => {
    try {
      await navigator.clipboard.writeText(order.logistics.trackingNumber || '');
      toast.success('Tracking number copied.');
    } catch {
      toast.error('Copy failed.');
    }
  };

  return (
    <article className="card overflow-hidden">
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-4 p-5 text-left sm:p-6" aria-expanded={open}>
        <div className="flex -space-x-3">
          {order.items.slice(0, 3).map((i) => (
            <img key={i.productId} src={i.imageUrl} alt="" className="h-14 w-14 rounded-2xl object-cover ring-4 ring-white dark:ring-ink-900" />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{order.storeName}</p>
            <StatusPill status={order.status} awaitingPayment={order.paymentMethod === 'RAZORPAY' && order.paymentStatus === 'PENDING'} />
          </div>
          <p className="mt-1 truncate text-xs text-ink-500 dark:text-ink-400">
            <span className="font-mono">{order.orderNumber}</span> · {formatDate(order.createdAt)} · {itemCount} {itemCount === 1 ? 'item' : 'items'}
          </p>
        </div>
        <p className="hidden font-semibold tabular-nums sm:block">{money(order.totalAmount)}</p>
        <ChevronDown size={18} className={`shrink-0 text-ink-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Progress tracker, always visible for orders in flight */}
      {!cancelled && (
        <div className="px-5 pb-5 sm:px-6">
          <div className="flex items-center">
            {STEPS.map((step, i) => {
              const done = i <= current;
              return (
                <div key={step.status} className={`flex items-center ${i < STEPS.length - 1 ? 'flex-1' : ''}`}>
                  <div className="flex flex-col items-center gap-1.5">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full transition ${done ? 'bg-ink-950 text-white dark:bg-gold-400 dark:text-ink-950' : 'bg-ink-100 text-ink-400 dark:bg-ink-800'} ${i === current && order.status !== 'Delivered' ? 'ring-4 ring-gold-400/30' : ''}`}>
                      {i < current || order.status === 'Delivered' ? <Check size={15} strokeWidth={3} /> : <step.icon size={15} />}
                    </span>
                    <span className={`text-[11px] font-medium ${done ? 'text-ink-900 dark:text-white' : 'text-ink-400'}`}>{step.label}</span>
                  </div>
                  {i < STEPS.length - 1 && <span className={`mx-1.5 mb-5 h-0.5 flex-1 rounded ${i < current ? 'bg-ink-950 dark:bg-gold-400' : 'bg-ink-200 dark:bg-ink-700'}`} />}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-6 border-t border-ink-100 p-5 sm:p-6 dark:border-ink-800">
              {order.logistics.trackingNumber && (
                <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-violet-50 p-4 text-sm dark:bg-violet-500/10">
                  <Truck size={20} className="text-violet-600 dark:text-violet-300" />
                  <div className="flex-1">
                    <p className="font-semibold">{order.logistics.carrierName}</p>
                    <p className="text-xs text-ink-500 dark:text-ink-400">
                      {order.logistics.deliveredAt ? `Delivered ${formatDate(order.logistics.deliveredAt, true)}` : `Expected by ${formatDate(order.logistics.estimatedDeliveryDate)}`}
                      {order.logistics.driverName && ` · Driver ${order.logistics.driverName}`}
                    </p>
                  </div>
                  <button type="button" onClick={copyTracking} className="btn-secondary btn-sm font-mono">
                    {order.logistics.trackingNumber} <Copy size={12} />
                  </button>
                </div>
              )}

              <div className="grid gap-6 sm:grid-cols-[1fr_240px]">
                <ul className="space-y-3">
                  {order.items.map((i) => (
                    <li key={i.productId} className="flex items-center gap-3">
                      <img src={i.imageUrl} alt="" className="h-14 w-14 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{i.productName}</p>
                        <p className="text-xs text-ink-500">{i.quantity} × {money(i.unitPrice)}</p>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">{money(i.totalPrice)}</p>
                    </li>
                  ))}
                </ul>
                <div className="space-y-4 text-sm">
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-400"><MapPin size={12} /> Delivering to</p>
                    <p className="text-ink-600 dark:text-ink-300">{order.shippingAddress.recipientName}<br />{order.shippingAddress.street}{order.shippingAddress.suite ? `, ${order.shippingAddress.suite}` : ''}<br />{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}</p>
                  </div>
                  <dl className="space-y-1 border-t border-ink-100 pt-3 dark:border-ink-800">
                    <div className="flex justify-between text-ink-500"><dt>Subtotal</dt><dd>{money(order.subtotal, true)}</dd></div>
                    {order.discountAmount > 0 && <div className="flex justify-between text-emerald-600"><dt>Member discount</dt><dd>− {money(order.discountAmount, true)}</dd></div>}
                    <div className="flex justify-between text-ink-500"><dt>GST</dt><dd>{money(order.taxAmount, true)}</dd></div>
                    <div className="flex justify-between text-ink-500"><dt>Shipping</dt><dd>{order.shippingFee ? money(order.shippingFee, true) : 'Free'}</dd></div>
                    <div className="flex justify-between pt-1 font-bold"><dt>Total</dt><dd>{money(order.totalAmount, true)}</dd></div>
                    <div className="flex justify-between text-xs text-ink-400"><dt>{PAYMENT_LABEL[order.paymentMethod]}</dt><dd>{paymentStatusText(order)}</dd></div>
                    {order.payment?.razorpayPaymentId && (
                      <div className="flex justify-between gap-3 text-xs text-ink-400">
                        <dt>Payment ID{order.payment.testMode ? ' (test)' : ''}</dt>
                        <dd className="truncate font-mono">{order.payment.razorpayPaymentId}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>

              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-400">History</p>
                <ol className="space-y-2.5 border-l-2 border-ink-100 pl-4 dark:border-ink-800">
                  {[...order.statusHistory].reverse().map((h, idx) => (
                    <li key={idx} className="text-sm">
                      <span className="font-medium">{STATUS_LABEL[h.status]}</span>
                      <span className="text-ink-400"> · {formatDate(h.at, true)}{h.note ? ` · ${h.note}` : ''}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {order.status === 'Pending' && (
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-ink-100 pt-5 dark:border-ink-800">
                  {confirming ? (
                    <>
                      <span className="text-sm text-ink-500">Cancel this order? Items go back to the store.</span>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirming(false)}>Keep it</button>
                      <button type="button" className="btn btn-sm bg-rose-600 text-white hover:bg-rose-700" onClick={cancel} disabled={busy}>
                        {busy ? <Spinner size={13} /> : 'Yes, cancel'}
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn-secondary btn-sm" onClick={() => setConfirming(true)}>
                      <Ban size={14} /> Cancel order
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}

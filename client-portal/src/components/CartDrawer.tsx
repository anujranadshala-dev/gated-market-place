import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { money } from '../lib/format';
import { removeFromCart, selectCartSubtotal, setCartOpen, setQuantity, useAppDispatch, useAppSelector, type CartItem } from '../store';

export function CartDrawer() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { open, items } = useAppSelector((s) => s.cart);
  const subtotal = useAppSelector(selectCartSubtotal);
  const close = () => dispatch(setCartOpen(false));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dispatch(setCartOpen(false));
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, dispatch]);

  const byStore = useMemo(() => {
    const groups = new Map<string, CartItem[]>();
    for (const item of items) groups.set(item.storeName, [...(groups.get(item.storeName) || []), item]);
    return [...groups];
  }, [items]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div className="absolute inset-0 bg-ink-950/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Your bag"
            className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-ink-900"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          >
            <header className="flex items-center justify-between border-b border-ink-100 px-6 py-5 dark:border-ink-800">
              <h2 className="font-display text-2xl font-semibold">Your bag</h2>
              <button type="button" onClick={close} className="btn-ghost h-10 w-10 !p-0" aria-label="Close bag">
                <X size={20} />
              </button>
            </header>

            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-ink-100 text-ink-400 dark:bg-ink-800">
                  <ShoppingBag size={28} />
                </span>
                <p className="font-display text-xl font-semibold">Your bag is empty</p>
                <p className="mt-1 text-sm text-ink-500">Pieces you add from your stores will wait here.</p>
                <button type="button" className="btn-primary mt-6" onClick={() => { close(); navigate('/'); }}>
                  Browse stores
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                  {byStore.map(([storeName, storeItems]) => (
                    <section key={storeName}>
                      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-ink-400">{storeName}</p>
                      <ul className="space-y-4">
                        {storeItems.map((item) => (
                          <li key={item.productId} className="flex gap-4">
                            <img src={item.imageUrl} alt="" className="h-20 w-20 shrink-0 rounded-2xl bg-ink-100 object-cover dark:bg-ink-800" />
                            <div className="flex min-w-0 flex-1 flex-col">
                              <div className="flex items-start justify-between gap-2">
                                <p className="line-clamp-2 text-sm font-semibold">{item.name}</p>
                                <button type="button" onClick={() => dispatch(removeFromCart(item.productId))} className="text-ink-400 hover:text-rose-500" aria-label={`Remove ${item.name}`}>
                                  <Trash2 size={15} />
                                </button>
                              </div>
                              <div className="mt-auto flex items-center justify-between">
                                <div className="flex items-center rounded-full border border-ink-200 dark:border-ink-700">
                                  <button type="button" className="flex h-8 w-8 items-center justify-center" onClick={() => dispatch(setQuantity({ productId: item.productId, quantity: item.quantity - 1 }))} aria-label="Decrease">
                                    <Minus size={13} />
                                  </button>
                                  <span className="w-6 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                                  <button type="button" className="flex h-8 w-8 items-center justify-center disabled:opacity-30" disabled={item.quantity >= item.stock} onClick={() => dispatch(setQuantity({ productId: item.productId, quantity: item.quantity + 1 }))} aria-label="Increase">
                                    <Plus size={13} />
                                  </button>
                                </div>
                                <span className="text-sm font-semibold tabular-nums">{money(item.memberPrice * item.quantity)}</span>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
                <footer className="border-t border-ink-100 px-6 py-5 dark:border-ink-800">
                  <div className="flex justify-between text-sm">
                    <span className="text-ink-500">Subtotal (member prices)</span>
                    <span className="font-semibold tabular-nums">{money(subtotal)}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-400">GST and shipping are calculated at checkout.{byStore.length > 1 ? ` Ships as ${byStore.length} orders, one per store.` : ''}</p>
                  <button type="button" className="btn-primary mt-4 h-12 w-full" onClick={() => { close(); navigate('/checkout'); }}>
                    Checkout
                  </button>
                </footer>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

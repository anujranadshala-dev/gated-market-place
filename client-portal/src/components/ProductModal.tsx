import { Lock, Minus, Plus, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { money, TIER_LABEL } from '../lib/format';
import type { Product } from '../lib/types';
import { addToCart, setCartOpen, toast, useAppDispatch, useAppSelector } from '../store';
import { Modal, TierBadge } from './ui';

const THRESHOLD = { SILVER: 250000, GOLD: 1000000 } as const;

export function ProductModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user)!;
  const inCart = useAppSelector((s) => s.cart.items.find((i) => i.productId === product?.id)?.quantity ?? 0);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [product?.id]);

  if (!product) return <Modal open={false} onClose={onClose} label="Product">{null}</Modal>;

  const available = Math.max(0, product.stock - inCart);
  const freeShipping = user.tier === 'GOLD' || user.tier === 'VIP_BLACK';

  const add = () => {
    dispatch(addToCart({ product, quantity: qty }));
    toast.success(`${qty} × ${product.name} added to your bag.`);
    onClose();
    dispatch(setCartOpen(true));
  };

  const unlockHint = () => {
    const need = product.requiredTier!;
    if (need === 'VIP_BLACK') return 'VIP Black is invitation-only. The store owner hand-picks members for it.';
    const remaining = need === 'BRONZE' ? 0 : Math.max(0, THRESHOLD[need] - user.totalSpent);
    return `Spend ${money(remaining)} more across your stores to reach ${TIER_LABEL[need]} automatically — or ask the store owner for an upgrade.`;
  };

  return (
    <Modal open onClose={onClose} wide label={product.name}>
      <div className="grid md:grid-cols-2">
        <div className="relative aspect-square bg-ink-100 md:aspect-auto md:min-h-[32rem] dark:bg-ink-800">
          {product.imageUrl && <img src={product.imageUrl} alt={product.name} className={`absolute inset-0 h-full w-full object-cover ${product.isLocked ? 'blur-md brightness-75' : ''}`} />}
          {product.isLocked && (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 backdrop-blur">
                <Lock size={26} />
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">{product.storeName} · {product.category}</p>
          <h2 className="mt-2 font-display text-3xl font-semibold leading-tight text-ink-950 dark:text-white">{product.name}</h2>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {product.requiredTier && <TierBadge tier={product.requiredTier} locked={product.isLocked} />}
            {product.tags.map((t) => (
              <span key={t} className="chip bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300">{t}</span>
            ))}
          </div>

          <div className="mt-5 flex items-baseline gap-3">
            <span className="text-3xl font-bold text-ink-950 dark:text-white">{money(product.memberPrice)}</span>
            {product.memberPrice < product.price && <span className="text-base text-ink-400 line-through">{money(product.price)}</span>}
          </div>
          {product.memberPrice < product.price && (
            <p className="mt-1 text-sm font-medium text-emerald-600 dark:text-emerald-400">Your {TIER_LABEL[user.tier]} price · {user.discountPercent}% off</p>
          )}

          <p className="mt-5 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{product.description}</p>

          <div className="mt-auto pt-8">
            {product.isLocked ? (
              <div className="rounded-3xl bg-ink-950 p-5 text-white dark:bg-ink-800">
                <p className="flex items-center gap-2 font-semibold">
                  <Lock size={16} className="text-gold-400" /> Reserved for {TIER_LABEL[product.requiredTier!]} members
                </p>
                <p className="mt-1.5 text-sm text-white/70">{unlockHint()}</p>
              </div>
            ) : !product.inStock ? (
              <div className="rounded-3xl bg-ink-100 p-5 text-sm font-medium text-ink-600 dark:bg-ink-800 dark:text-ink-300">Sold out — the store restocks limited pieces regularly.</div>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex items-center rounded-full border border-ink-200 dark:border-ink-700">
                    <button type="button" className="flex h-12 w-12 items-center justify-center disabled:opacity-30" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">
                      <Minus size={16} />
                    </button>
                    <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
                    <button type="button" className="flex h-12 w-12 items-center justify-center disabled:opacity-30" onClick={() => setQty((q) => Math.min(available, q + 1))} disabled={qty >= available} aria-label="Increase quantity">
                      <Plus size={16} />
                    </button>
                  </div>
                  <button type="button" className="btn-primary h-12 flex-1" onClick={add} disabled={available === 0}>
                    <ShoppingBag size={17} /> {available === 0 ? 'All stock is in your bag' : `Add to bag · ${money(product.memberPrice * qty)}`}
                  </button>
                </div>
                <p className={`mt-3 text-xs ${product.stock <= 5 ? 'font-semibold text-amber-600' : 'text-ink-500'}`}>
                  {product.stock <= 5 ? `Only ${product.stock} left` : `${product.stock} in stock`}
                  {inCart > 0 && ` · ${inCart} already in your bag`}
                </p>
              </>
            )}
            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-ink-100 pt-5 text-xs text-ink-500 dark:border-ink-800 dark:text-ink-400">
              <span className="flex items-center gap-2">
                <Truck size={15} /> {freeShipping ? 'Free shipping for your tier' : 'Free shipping over ₹5,000'}
              </span>
              <span className="flex items-center gap-2">
                <ShieldCheck size={15} /> Cancel any time before packing
              </span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

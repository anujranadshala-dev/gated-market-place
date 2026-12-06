import { Lock, Plus } from 'lucide-react';
import { money, TIER_LABEL } from '../lib/format';
import type { Product } from '../lib/types';
import { addToCart, toast, useAppDispatch } from '../store';
import { TierBadge } from './ui';

export function ProductCard({ product, onOpen }: { product: Product; onOpen: () => void }) {
  const dispatch = useAppDispatch();
  const discounted = product.memberPrice < product.price;

  const quickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    dispatch(addToCart({ product }));
    toast.success(`${product.name} added to your bag.`);
  };

  return (
    <article
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      tabIndex={0}
      role="button"
      aria-label={product.name}
      className="group cursor-pointer text-left focus-visible:outline-none"
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-ink-100 dark:bg-ink-800">
        {product.imageUrl && (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            className={`h-full w-full object-cover transition duration-700 group-hover:scale-105 ${product.isLocked ? 'scale-105 blur-[6px] brightness-75' : ''}`}
          />
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.requiredTier && !product.isLocked && <TierBadge tier={product.requiredTier} />}
          {!product.inStock && !product.isLocked && <span className="chip bg-white/90 text-ink-800">Sold out</span>}
        </div>

        {product.isLocked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink-950/30 p-4 text-center text-white">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur">
              <Lock size={20} />
            </span>
            <p className="text-sm font-semibold">Unlocks at {TIER_LABEL[product.requiredTier!]}</p>
            <p className="mt-0.5 text-xs text-white/70">Tap to see how</p>
          </div>
        ) : (
          product.inStock && (
            <button
              type="button"
              onClick={quickAdd}
              aria-label={`Add ${product.name} to bag`}
              className="absolute bottom-3 right-3 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-white text-ink-950 opacity-0 shadow-lg transition group-hover:translate-y-0 group-hover:opacity-100 focus:translate-y-0 focus:opacity-100 max-sm:translate-y-0 max-sm:opacity-100"
            >
              <Plus size={20} />
            </button>
          )
        )}
      </div>
      <div className="mt-3 px-1">
        <p className="text-xs text-ink-500 dark:text-ink-400">{product.category}</p>
        <h3 className="mt-0.5 line-clamp-1 font-semibold text-ink-900 dark:text-white">{product.name}</h3>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="font-semibold text-ink-900 dark:text-white">{money(product.memberPrice)}</span>
          {(discounted || (product.compareAtPrice && product.compareAtPrice > product.price)) && (
            <span className="text-xs text-ink-400 line-through">{money(product.compareAtPrice && product.compareAtPrice > product.price ? product.compareAtPrice : product.price)}</span>
          )}
          {discounted && <span className="hidden text-[11px] font-semibold text-emerald-600 sm:inline dark:text-emerald-400">member price</span>}
        </p>
      </div>
    </article>
  );
}

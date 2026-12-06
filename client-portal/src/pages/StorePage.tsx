import { ArrowLeft, Lock, PackageSearch, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { ProductModal } from '../components/ProductModal';
import { EmptyState, ErrorNote } from '../components/ui';
import { api } from '../lib/api';
import { TIER_LABEL } from '../lib/format';
import type { Product } from '../lib/types';
import { useAsync } from '../lib/useAsync';

type Sort = 'featured' | 'price-asc' | 'price-desc';

export default function StorePage() {
  const { storeId = '' } = useParams();
  const stores = useAsync(() => api.stores(), []);
  const products = useAsync(() => api.products(storeId), [storeId]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sort, setSort] = useState<Sort>('featured');
  const [showLocked, setShowLocked] = useState(true);
  const [open, setOpen] = useState<Product | null>(null);

  const store = stores.data?.find((s) => s.id === storeId);
  const all = useMemo(() => products.data ?? [], [products.data]);
  const categories = useMemo(() => ['All', ...new Set(all.map((p) => p.category))], [all]);
  const lockedCount = all.filter((p) => p.isLocked).length;
  // The lowest tier that would unlock something here — the shopper's next goal.
  const nextUnlock = (['SILVER', 'GOLD', 'VIP_BLACK'] as const).find((t) => all.some((p) => p.isLocked && p.requiredTier === t));

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter(
      (p) => (category === 'All' || p.category === category) && (showLocked || !p.isLocked) && (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)),
    );
    const rank = (p: Product) => (p.isLocked ? 2 : p.inStock ? 0 : 1);
    return [...list].sort((a, b) => {
      if (sort === 'price-asc') return a.memberPrice - b.memberPrice;
      if (sort === 'price-desc') return b.memberPrice - a.memberPrice;
      return rank(a) - rank(b) || Number(b.isFeatured) - Number(a.isFeatured);
    });
  }, [all, query, category, sort, showLocked]);

  if (!stores.loading && !store) {
    return (
      <div className="card">
        <EmptyState icon={Lock} title="This store is private">
          You don’t have access to this store, or it’s no longer open.{' '}
          <Link to="/" className="font-semibold underline">Back to your stores</Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div>
      <Link to="/" className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-900 dark:hover:text-white">
        <ArrowLeft size={16} /> All stores
      </Link>

      {/* Store hero */}
      <section className="relative overflow-hidden rounded-[2rem] bg-ink-950 text-white">
        {store?.bannerUrl && <img src={store.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />}
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent" />
        <div className="relative flex min-h-64 flex-col justify-end p-8 sm:p-10">
          {store ? (
            <>
              <span className="mb-4 h-1.5 w-12 rounded-full" style={{ background: store.accentColor }} />
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">{store.category}</p>
              <h1 className="mt-1 font-display text-5xl font-semibold">{store.name}</h1>
              <p className="mt-3 max-w-xl text-white/75">{store.description}</p>
            </>
          ) : (
            <div className="h-24 w-64 animate-pulse rounded-2xl bg-white/10" />
          )}
        </div>
      </section>

      {/* Toolbar */}
      <div className="sticky top-16 z-30 -mx-4 mt-8 flex flex-col gap-3 bg-ink-50/90 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-8 lg:flex-row lg:items-center lg:px-8 dark:bg-ink-950/90">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 lg:flex-1">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${category === c ? 'bg-ink-950 text-white dark:bg-white dark:text-ink-950' : 'bg-white text-ink-600 hover:bg-ink-100 dark:bg-ink-900 dark:text-ink-300 dark:hover:bg-ink-800'}`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1 lg:w-60">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-400" />
            <input className="input !rounded-full !py-2.5 pl-10" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
          </div>
          <select className="input !w-auto !rounded-full !py-2.5" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
            <option value="featured">Featured</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </div>
      </div>

      {lockedCount > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-gold-500/30 bg-gold-400/10 px-5 py-4 text-sm">
          <p className="flex items-center gap-2 text-ink-700 dark:text-ink-200">
            <Lock size={15} className="text-gold-600" />
            <span>
              <b>{lockedCount}</b> {lockedCount === 1 ? 'piece is' : 'pieces are'} reserved for higher tiers
              {nextUnlock && ` — ${TIER_LABEL[nextUnlock]} unlocks the first ones`}. Tap a piece to see how.
            </span>
          </p>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-600 dark:text-ink-300">
            <input type="checkbox" checked={showLocked} onChange={(e) => setShowLocked(e.target.checked)} className="h-4 w-4 accent-ink-900" /> Show locked pieces
          </label>
        </div>
      )}

      {products.error && <div className="mt-6"><ErrorNote>{products.error}</ErrorNote></div>}

      <div className="mt-8">
        {products.loading ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton aspect-[4/5]" />)}</div>
        ) : visible.length ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
            {visible.map((p) => (
              <ProductCard key={p.id} product={p} onOpen={() => setOpen(p)} />
            ))}
          </div>
        ) : (
          <EmptyState icon={PackageSearch} title="Nothing matches">
            Try another category or search term.
          </EmptyState>
        )}
      </div>

      <ProductModal product={open} onClose={() => setOpen(null)} />
    </div>
  );
}

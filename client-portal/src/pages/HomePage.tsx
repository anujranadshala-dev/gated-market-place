import { motion } from 'motion/react';
import { ArrowRight, Lock, Store as StoreIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { ProductModal } from '../components/ProductModal';
import { TierCard } from '../components/TierCard';
import { EmptyState, ErrorNote } from '../components/ui';
import { api } from '../lib/api';
import type { Product } from '../lib/types';
import { useAsync } from '../lib/useAsync';
import { useAppSelector } from '../store';

export default function HomePage() {
  const user = useAppSelector((s) => s.auth.user)!;
  const stores = useAsync(() => api.stores(), []);
  const products = useAsync(() => api.products(), []);
  const [open, setOpen] = useState<Product | null>(null);

  const all = products.data ?? [];
  const featured = all.filter((p) => p.isFeatured && !p.isLocked).slice(0, 4);
  const locked = all.filter((p) => p.isLocked);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-14">
      {/* Hero */}
      <section className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-sm font-medium text-ink-500 dark:text-ink-400">{greeting},</p>
          <h1 className="mt-1 font-display text-5xl font-semibold leading-tight sm:text-6xl">{user.fullName.split(' ')[0]}.</h1>
          <p className="mt-4 max-w-lg text-lg text-ink-600 dark:text-ink-300">
            You have private access to <b className="text-ink-950 dark:text-white">{stores.data?.length ?? '…'} {stores.data?.length === 1 ? 'store' : 'stores'}</b>
            {user.discountPercent > 0 ? (
              <>
                {' '}and <b className="text-ink-950 dark:text-white">{user.discountPercent}% off</b> everything as a member.
              </>
            ) : (
              '. Spend more to unlock member discounts and rarer pieces.'
            )}
          </p>
          {locked.length > 0 && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink-100 px-4 py-2 text-sm text-ink-600 dark:bg-ink-900 dark:text-ink-300">
              <Lock size={14} className="text-gold-500" /> {locked.length} pieces are waiting for a higher tier
            </p>
          )}
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
          <TierCard user={user} />
        </motion.div>
      </section>

      {/* Stores */}
      <section>
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold">Your stores</h2>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Boutiques that invited you. Nobody else can see these catalogues.</p>
          </div>
        </div>
        {stores.error && <ErrorNote>{stores.error}</ErrorNote>}
        {stores.loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-80" />)}</div>
        ) : stores.data?.length ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {stores.data.map((s, i) => (
              <motion.div key={s.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                <Link to={`/stores/${s.id}`} className="group block overflow-hidden rounded-[2rem] bg-ink-950 text-white shadow-lg transition hover:-translate-y-1 hover:shadow-2xl">
                  <div className="relative h-80">
                    {s.bannerUrl ? (
                      <img src={s.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-105 group-hover:opacity-90" />
                    ) : (
                      <div className="absolute inset-0" style={{ background: s.accentColor }} />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-6">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">{s.category}</p>
                      <h3 className="mt-1 font-display text-3xl font-semibold">{s.name}</h3>
                      <p className="mt-2 line-clamp-2 text-sm text-white/70">{s.description}</p>
                      <div className="mt-4 flex items-center justify-between">
                        <span className="text-xs text-white/60">{s.productCount} pieces</span>
                        <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'white' }}>
                          Enter <ArrowRight size={16} className="transition group-hover:translate-x-1" />
                        </span>
                      </div>
                    </div>
                    <span className="absolute left-6 top-6 h-1.5 w-10 rounded-full" style={{ background: s.accentColor }} />
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="card">
            <EmptyState icon={StoreIcon} title="No stores yet">
              You’ll see a store here as soon as its owner invites you.
            </EmptyState>
          </div>
        )}
      </section>

      {/* Featured */}
      {featured.length > 0 && (
        <section>
          <h2 className="font-display text-3xl font-semibold">Featured for you</h2>
          <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Hand-picked by your stores, at your member price.</p>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 lg:gap-x-6">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} onOpen={() => setOpen(p)} />
            ))}
          </div>
        </section>
      )}

      <ProductModal product={open} onClose={() => setOpen(null)} />
    </div>
  );
}

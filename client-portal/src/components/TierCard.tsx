import { Crown, Sparkles } from 'lucide-react';
import { compactMoney, money, TIER_LABEL, TIER_PERKS, TIER_STYLE } from '../lib/format';
import type { User } from '../lib/types';

/** The shopper's membership card: tier, perks and progress to the next tier. */
export function TierCard({ user, compact = false }: { user: User; compact?: boolean }) {
  const { tier, tierProgress: p } = user;
  const dark = tier === 'VIP_BLACK' || tier === 'BRONZE';
  const textMain = tier === 'SILVER' || tier === 'GOLD' ? 'text-ink-950' : 'text-white';
  const textSoft = tier === 'SILVER' || tier === 'GOLD' ? 'text-ink-950/70' : 'text-white/70';

  return (
    <div className={`relative overflow-hidden rounded-[2rem] bg-gradient-to-br p-6 shadow-xl sm:p-7 ${TIER_STYLE[tier].card}`}>
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/15 blur-2xl" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.18)_45%,transparent_60%)] bg-[length:200%_100%] animate-shimmer" />

      <div className="relative flex items-start justify-between gap-4">
        <div>
          <p className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${textSoft}`}>GatedPulse membership</p>
          <p className={`mt-2 flex items-center gap-2 font-display text-3xl font-semibold ${textMain}`}>
            {tier === 'VIP_BLACK' && <Crown size={24} className="text-gold-300" />}
            {TIER_LABEL[tier]}
          </p>
        </div>
        {user.discountPercent > 0 && (
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${dark ? 'bg-white/15 text-white' : 'bg-ink-950/10 text-ink-950'}`}>{user.discountPercent}% off everything</span>
        )}
      </div>

      {!compact && (
        <ul className={`relative mt-5 space-y-1.5 text-sm ${textSoft}`}>
          {TIER_PERKS[tier].map((perk) => (
            <li key={perk} className="flex items-center gap-2">
              <Sparkles size={13} /> {perk}
            </li>
          ))}
        </ul>
      )}

      <div className="relative mt-6">
        {p.nextTier ? (
          <>
            <div className={`mb-2 flex justify-between text-xs font-medium ${textSoft}`}>
              <span>{compactMoney(user.totalSpent)} spent</span>
              <span>
                {money(p.remaining)} to {TIER_LABEL[p.nextTier]}
              </span>
            </div>
            <div className={`h-2 overflow-hidden rounded-full ${dark ? 'bg-white/15' : 'bg-ink-950/15'}`}>
              <div className={`h-full rounded-full ${dark ? 'bg-white' : 'bg-ink-950'}`} style={{ width: `${Math.max(3, p.progressPercent)}%` }} />
            </div>
          </>
        ) : (
          <p className={`text-xs font-medium ${textSoft}`}>
            {tier === 'VIP_BLACK' ? 'Invitation-only tier — every product in your stores is unlocked.' : `${compactMoney(user.totalSpent)} lifetime spend · top automatic tier reached.`}
          </p>
        )}
      </div>

      <p className={`relative mt-5 font-mono text-xs tracking-widest ${textSoft}`}>@{user.username.toUpperCase()}</p>
    </div>
  );
}

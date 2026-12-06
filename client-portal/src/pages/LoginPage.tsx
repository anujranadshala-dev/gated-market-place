import { motion } from 'motion/react';
import { ArrowRight, Crown, Eye, EyeOff, Lock, Moon, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ErrorNote, Spinner, TierBadge } from '../components/ui';
import { ADMIN_PORTAL_URL, api } from '../lib/api';
import { TIER_STYLE } from '../lib/format';
import type { Tier } from '../lib/types';
import { setUser, toast, toggleTheme, useAppDispatch, useAppSelector } from '../store';

const SHOPPER_BLURB: Record<string, string> = {
  BRONZE: 'New member · two stores · sees what Gold unlocks',
  SILVER: '5% off · one purchase away from Gold',
  GOLD: '10% off · free shipping · Gold collections',
  VIP_BLACK: '15% off · every product unlocked',
};

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const meta = useAppSelector((s) => s.auth.meta);
  const dark = useAppSelector((s) => s.ui.dark);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const from = (location.state as { from?: string } | null)?.from || '/';

  const signIn = async (id: string, pw: string, key = 'form') => {
    if (!id.trim() || !pw) return setError('Enter your username and password.');
    setBusy(key);
    setError('');
    try {
      const res = await api.login(id.trim(), pw);
      dispatch(setUser(res.user));
      toast.success(`Welcome back, ${res.user.fullName.split(' ')[0]}.`);
      navigate(res.user.mustChangePassword && !res.user.isDemo ? '/welcome' : from, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
    } finally {
      setBusy(null);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void signIn(identifier, password);
  };

  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Editorial panel */}
      <section className="relative hidden overflow-hidden bg-ink-950 lg:block">
        <img
          src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1600&q=80"
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/40 to-ink-950/10" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <img src="/favicon.svg" alt="" className="h-10 w-10" />
            <span className="font-display text-2xl font-semibold">GatedPulse</span>
          </div>
          <div className="max-w-lg">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-gold-300 backdrop-blur">
              <Lock size={12} /> Members only
            </p>
            <h1 className="font-display text-5xl font-semibold leading-[1.05]">
              Some stores aren’t on the high street.
              <span className="block italic text-gold-300">They’re by invitation.</span>
            </h1>
            <p className="mt-5 text-lg text-white/70">Shop the boutiques that invited you, unlock rarer pieces as your tier rises, and follow every order to your door.</p>
            <div className="mt-8 flex gap-2">
              {(['BRONZE', 'SILVER', 'GOLD', 'VIP_BLACK'] as Tier[]).map((t) => (
                <span key={t} className={`h-1.5 flex-1 rounded-full bg-gradient-to-r ${TIER_STYLE[t].card}`} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Form panel */}
      <section className="flex flex-col">
        <div className="flex items-center justify-between p-5 sm:p-6">
          <div className="flex items-center gap-2 lg:invisible">
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            <span className="font-display text-xl font-semibold">GatedPulse</span>
          </div>
          <button type="button" className="btn-ghost h-10 w-10 !p-0" onClick={() => dispatch(toggleTheme())} aria-label="Toggle theme">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-12 sm:px-0">
          <h2 className="font-display text-4xl font-semibold">Welcome in.</h2>
          <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">Sign in with the username from your invitation.</p>

          {meta?.demoAccounts && (
            <div className="mt-8">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-ink-400">Try a demo member</p>
              <div className="space-y-2.5">
                {meta.demoAccounts.shoppers.map((s) => (
                  <button
                    key={s.username}
                    type="button"
                    disabled={busy !== null}
                    onClick={() => signIn(s.username, meta.demoAccounts!.password, s.username)}
                    className="group flex w-full items-center gap-4 rounded-3xl border border-ink-200 bg-white p-3 pr-4 text-left transition hover:-translate-y-0.5 hover:border-ink-300 hover:shadow-lg disabled:opacity-60 dark:border-ink-800 dark:bg-ink-900 dark:hover:border-ink-700"
                  >
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-bold ${TIER_STYLE[s.tier].card} ${s.tier === 'GOLD' ? 'text-ink-950' : 'text-white'}`}>
                      {s.tier === 'VIP_BLACK' ? <Crown size={18} className="text-gold-300" /> : s.name[0]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-semibold">
                        {s.name} <TierBadge tier={s.tier} />
                      </span>
                      <span className="block truncate text-xs text-ink-500 dark:text-ink-400">{SHOPPER_BLURB[s.tier] ?? '@' + s.username}</span>
                    </span>
                    {busy === s.username ? <Spinner /> : <ArrowRight size={18} className="text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-ink-600" />}
                  </button>
                ))}
              </div>
              <div className="my-7 flex items-center gap-3 text-xs text-ink-400">
                <span className="h-px flex-1 bg-ink-200 dark:bg-ink-800" /> or with your invitation <span className="h-px flex-1 bg-ink-200 dark:bg-ink-800" />
              </div>
            </div>
          )}

          <form onSubmit={submit} className={`space-y-4 ${meta?.demoAccounts ? '' : 'mt-8'}`} noValidate>
            <div>
              <label className="label" htmlFor="identifier">Username or email</label>
              <input id="identifier" className="input" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="e.g. riya.mehta" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <input id="password" type={show ? 'text' : 'password'} className="input pr-12" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                <button type="button" className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-400" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            {error && <ErrorNote>{error}</ErrorNote>}
            <button type="submit" className="btn-primary h-12 w-full" disabled={busy !== null}>
              {busy === 'form' ? <Spinner /> : <>Sign in <ArrowRight size={16} /></>}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-ink-500 dark:text-ink-400">
            Run a store?{' '}
            <a href={ADMIN_PORTAL_URL} className="font-semibold text-ink-900 underline-offset-4 hover:underline dark:text-white">
              Open the merchant console →
            </a>
          </p>
        </motion.div>
      </section>
    </div>
  );
}

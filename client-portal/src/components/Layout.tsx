import { LogOut, Moon, Package, ShoppingBag, Sparkles, Store, Sun, User as UserIcon } from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_PORTAL_URL, api } from '../lib/api';
import { selectCartCount, setCartOpen, signedOut, toast, toggleTheme, useAppDispatch, useAppSelector } from '../store';
import { CartDrawer } from './CartDrawer';
import { TierBadge } from './ui';

const NAV = [
  { to: '/', label: 'Stores', icon: Store, end: true },
  { to: '/orders', label: 'Orders', icon: Package, end: false },
  { to: '/account', label: 'Account', icon: UserIcon, end: false },
];

export function Layout() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user)!;
  const dark = useAppSelector((s) => s.ui.dark);
  const count = useAppSelector(selectCartCount);
  const { pathname } = useLocation();

  // New page, fresh view: start at the top instead of keeping the previous scroll position.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  const logout = async () => {
    await api.logout().catch(() => undefined);
    dispatch(signedOut());
    navigate('/login');
    toast.info('Signed out. See you soon.');
  };

  return (
    <div className="min-h-screen pb-20 sm:pb-0">
      {user.isDemo && (
        <div className="bg-ink-950 px-4 py-2 text-center text-xs text-white/80 dark:bg-black">
          <Sparkles size={12} className="mr-1.5 inline text-gold-400" />
          Demo shopper — place real orders, then watch them move through the{' '}
          <a href={ADMIN_PORTAL_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-gold-300 underline-offset-2 hover:underline">
            merchant console
          </a>
          . Data resets daily.
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-ink-200/60 bg-ink-50/80 backdrop-blur-xl dark:border-ink-800 dark:bg-ink-950/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
          <NavLink to="/" className="flex items-center gap-2.5">
            <img src="/favicon.svg" alt="" className="h-8 w-8" />
            <span className="font-display text-xl font-semibold tracking-tight">GatedPulse</span>
          </NavLink>

          <nav className="hidden items-center gap-1 sm:flex">
            {NAV.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `rounded-full px-4 py-2 text-sm font-medium transition ${isActive ? 'bg-ink-950 text-white dark:bg-white dark:text-ink-950' : 'text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800'}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <NavLink to="/account" className="mr-1 hidden md:block" title="Your membership">
              <TierBadge tier={user.tier} />
            </NavLink>
            <button type="button" className="btn-ghost h-10 w-10 !p-0" onClick={() => dispatch(toggleTheme())} aria-label={dark ? 'Light mode' : 'Dark mode'}>
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button type="button" className="btn-ghost relative h-10 w-10 !p-0" onClick={() => dispatch(setCartOpen(true))} aria-label={`Open bag, ${count} items`}>
              <ShoppingBag size={19} />
              {count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-500 px-1 text-[10px] font-bold text-ink-950">{count}</span>
              )}
            </button>
            <button type="button" className="btn-ghost hidden h-10 w-10 !p-0 sm:inline-flex" onClick={logout} aria-label="Sign out" title="Sign out">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>

      <footer className="mx-auto hidden max-w-7xl px-8 py-10 text-xs text-ink-400 sm:block">
        GatedPulse · an invitation-only marketplace demo · Built with React 19, Redux Toolkit, Express & MongoDB
      </footer>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-ink-200 bg-white/95 backdrop-blur sm:hidden dark:border-ink-800 dark:bg-ink-950/95">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex flex-col items-center gap-1 py-3 text-[11px] font-medium ${isActive ? 'text-ink-950 dark:text-white' : 'text-ink-400'}`}>
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>

      <CartDrawer />
    </div>
  );
}

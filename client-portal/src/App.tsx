import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Spinner, Toasts } from './components/ui';
import { loadMeta, restoreSession, useAppDispatch, useAppSelector } from './store';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const SetPasswordPage = lazy(() => import('./pages/SetPasswordPage'));
const HomePage = lazy(() => import('./pages/HomePage'));
const StorePage = lazy(() => import('./pages/StorePage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center text-ink-400">
      <Spinner size={28} />
    </div>
  );
}

/** Signed-in shoppers only; first sign-in must set a personal password before shopping. */
function RequireShopper({ children }: { children: ReactNode }) {
  const { user, status } = useAppSelector((s) => s.auth);
  const location = useLocation();
  if (status === 'idle') return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.mustChangePassword && !user.isDemo) return <Navigate to="/welcome" replace />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, status } = useAppSelector((s) => s.auth);
  if (status === 'idle') return <FullScreenLoader />;
  return user ? <Navigate to="/" replace /> : <>{children}</>;
}

export function App() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    void dispatch(restoreSession());
    void dispatch(loadMeta());
  }, [dispatch]);

  return (
    <>
      <Suspense fallback={<FullScreenLoader />}>
        <Routes>
          <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
          <Route path="/welcome" element={<SetPasswordPage />} />
          <Route element={<RequireShopper><Layout /></RequireShopper>}>
            <Route index element={<HomePage />} />
            <Route path="stores/:storeId" element={<StorePage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="account" element={<AccountPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toasts />
    </>
  );
}

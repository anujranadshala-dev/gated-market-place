import { Routes } from '@angular/router';
import { authGuard, guestGuard, storeOwnerGuard, superAdminGuard } from './core/guards';

const t = (page: string) => `${page} · GatedPulse Console`;

export const APP_ROUTES: Routes = [
  { path: 'login', canActivate: [guestGuard], title: t('Sign in'), loadComponent: () => import('./pages/auth/login.page').then((m) => m.LoginPage) },
  { path: 'signup', canActivate: [guestGuard], title: t('Open a store'), loadComponent: () => import('./pages/auth/signup.page').then((m) => m.SignupPage) },
  { path: 'verify-email', title: t('Verify email'), loadComponent: () => import('./pages/auth/verify-email.page').then((m) => m.VerifyEmailPage) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: t('Dashboard'), loadComponent: () => import('./pages/dashboard.page').then((m) => m.DashboardPage) },
      { path: 'orders', title: t('Orders'), loadComponent: () => import('./pages/orders.page').then((m) => m.OrdersPage) },
      { path: 'products', title: t('Products'), loadComponent: () => import('./pages/products.page').then((m) => m.ProductsPage) },
      { path: 'customers', title: t('Customers'), loadComponent: () => import('./pages/customers.page').then((m) => m.CustomersPage) },
      { path: 'logistics', canActivate: [superAdminGuard], title: t('Logistics'), loadComponent: () => import('./pages/logistics.page').then((m) => m.LogisticsPage) },
      { path: 'stores', canActivate: [superAdminGuard], title: t('Stores'), loadComponent: () => import('./pages/stores.page').then((m) => m.StoresPage) },
      { path: 'accounts', canActivate: [superAdminGuard], title: t('Accounts'), loadComponent: () => import('./pages/accounts.page').then((m) => m.AccountsPage) },
      { path: 'store-settings', canActivate: [storeOwnerGuard], title: t('Store settings'), loadComponent: () => import('./pages/store-settings.page').then((m) => m.StoreSettingsPage) },
      { path: 'profile', title: t('Profile'), loadComponent: () => import('./pages/profile.page').then((m) => m.ProfilePage) },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];

import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from './auth.store';

/** Requires a signed-in admin; restores the session from cookies on first navigation. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (await auth.restore()) return true;
  return router.createUrlTree(['/login'], { queryParams: state.url && state.url !== '/' ? { returnUrl: state.url } : {} });
};

/** Keeps signed-in users away from the login / signup screens. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  return (await auth.restore()) ? router.createUrlTree(['/dashboard']) : true;
};

export const superAdminGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  return auth.isSuperAdmin() ? true : inject(Router).createUrlTree(['/dashboard']);
};

export const storeOwnerGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  return auth.isStoreOwner() ? true : inject(Router).createUrlTree(['/dashboard']);
};

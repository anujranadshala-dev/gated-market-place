import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API, errorMessage } from './api';
import { AdminUser, PlatformMeta } from './models';
import { ToastService } from './toast.service';

/** Signal-based session store for the admin portal. */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly _user = signal<AdminUser | null>(null);
  private readonly _meta = signal<PlatformMeta | null>(null);
  private restorePromise: Promise<boolean> | null = null;

  readonly user = this._user.asReadonly();
  readonly meta = this._meta.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);
  readonly isSuperAdmin = computed(() => this._user()?.role === 'SUPER_ADMIN');
  readonly isStoreOwner = computed(() => this._user()?.role === 'STORE_OWNER');
  readonly homeUrl = computed(() => '/dashboard');

  /** Restores the session from the auth cookie once per page load. */
  restore(): Promise<boolean> {
    this.restorePromise ??= firstValueFrom(this.http.get<{ user: AdminUser }>(`${API}/me`))
      .then((res) => {
        this._user.set(res.user);
        return true;
      })
      .catch(() => false);
    return this.restorePromise;
  }

  async loadMeta(): Promise<PlatformMeta | null> {
    if (this._meta()) return this._meta();
    try {
      const meta = await firstValueFrom(this.http.get<PlatformMeta>(`${API}/meta`));
      this._meta.set(meta);
      return meta;
    } catch {
      return null;
    }
  }

  async login(email: string, password: string, returnUrl?: string): Promise<{ ok: true } | { ok: false; message: string; unverified?: boolean }> {
    try {
      const res = await firstValueFrom(this.http.post<{ user: AdminUser }>(`${API}/login`, { email, password }));
      this._user.set(res.user);
      this.restorePromise = Promise.resolve(true);
      this.toast.success(`Welcome back, ${res.user.name.split(' ')[0]}!`);
      await this.router.navigateByUrl(returnUrl && returnUrl.startsWith('/') ? returnUrl : '/dashboard');
      return { ok: true };
    } catch (error) {
      const message = errorMessage(error, 'Sign-in failed.');
      return { ok: false, message, unverified: /verify your email/i.test(message) };
    }
  }

  setUser(user: AdminUser): void {
    this._user.set(user);
  }

  async logout(): Promise<void> {
    this.clear();
    try {
      await firstValueFrom(this.http.post(`${API}/logout`, {}));
    } catch {
      // Cookies are cleared server-side when reachable; local state is already gone.
    }
    await this.router.navigateByUrl('/login');
    this.toast.info('You have been signed out.');
  }

  /** Called by the HTTP interceptor when the session cannot be refreshed. */
  handleSessionExpired(): void {
    const wasSignedIn = this.isAuthenticated();
    this.clear();
    if (wasSignedIn) {
      this.toast.error('Your session expired. Please sign in again.');
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
    }
  }

  private clear(): void {
    this._user.set(null);
    this.restorePromise = Promise.resolve(false);
  }
}

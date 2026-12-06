import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CLIENT_PORTAL_URL } from '../../core/api';
import { ApiService } from '../../core/api.service';
import { AuthStore } from '../../core/auth.store';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../ui/icon.component';
import { SpinnerComponent } from '../../ui/widgets';
import { AuthLayoutComponent } from './auth-layout.component';

@Component({
  selector: 'gp-login-page',
  imports: [FormsModule, RouterLink, AuthLayoutComponent, IconComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-auth-layout>
      <h2 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Sign in to the console</h2>
      <p class="mt-1.5 text-sm text-slate-500 dark:text-slate-400">For store owners and platform administrators.</p>

      @if (auth.meta()?.demoAccounts; as demo) {
        <div class="mt-7">
          <p class="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <gp-icon name="play" [size]="11" /> One-click demo
          </p>
          <div class="grid gap-3 sm:grid-cols-2">
            <button type="button" (click)="demoLogin(demo.storeOwner, demo.password)" [disabled]="busy()"
              class="group rounded-2xl border border-slate-200 p-4 text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-500/10 disabled:opacity-60 dark:border-slate-800 dark:hover:border-brand-500/50">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"><gp-icon name="store" /></span>
              <p class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Store owner</p>
              <p class="text-xs text-slate-500 dark:text-slate-400">Maison Noir · products, customers, packing</p>
            </button>
            <button type="button" (click)="demoLogin(demo.superAdmin, demo.password)" [disabled]="busy()"
              class="group rounded-2xl border border-slate-200 p-4 text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-500/10 disabled:opacity-60 dark:border-slate-800 dark:hover:border-brand-500/50">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300"><gp-icon name="shield" /></span>
              <p class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Platform admin</p>
              <p class="text-xs text-slate-500 dark:text-slate-400">All stores · dispatch & delivery</p>
            </button>
          </div>
          <div class="my-7 flex items-center gap-3 text-xs text-slate-400">
            <span class="h-px flex-1 bg-slate-200 dark:bg-slate-800"></span> or sign in with email <span class="h-px flex-1 bg-slate-200 dark:bg-slate-800"></span>
          </div>
        </div>
      } @else {
        <div class="mt-7"></div>
      }

      <form (ngSubmit)="submit()" class="space-y-4" novalidate>
        <div>
          <label class="label" for="email">Email</label>
          <input id="email" name="email" type="email" class="input" autocomplete="email" [(ngModel)]="email" required placeholder="you@company.com" />
        </div>
        <div>
          <label class="label" for="password">Password</label>
          <div class="relative">
            <input id="password" name="password" [type]="showPassword() ? 'text' : 'password'" class="input pr-11" autocomplete="current-password" [(ngModel)]="password" required placeholder="••••••••" />
            <button type="button" class="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-slate-600" (click)="showPassword.set(!showPassword())" [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'">
              <gp-icon name="eye" [size]="17" />
            </button>
          </div>
        </div>

        @if (error()) {
          <div class="flex gap-2.5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            <gp-icon name="alert" [size]="17" class="mt-0.5" />
            <div class="flex-1">
              {{ error() }}
              @if (unverified()) {
                <button type="button" class="mt-1 block font-semibold underline" (click)="resend()">Resend verification email</button>
              }
            </div>
          </div>
        }

        <button type="submit" class="btn-primary w-full !py-3" [disabled]="busy()">
          @if (busy()) { <gp-spinner /> Signing in… } @else { Sign in <gp-icon name="arrow-right" [size]="16" /> }
        </button>
      </form>

      <div class="mt-8 space-y-3 text-center text-sm text-slate-500 dark:text-slate-400">
        @if (auth.meta()?.publicRegistration) {
          <p>New merchant? <a routerLink="/signup" class="font-semibold text-brand-600 hover:underline dark:text-brand-400">Create an account</a></p>
        }
        <p>
          Shopping, not selling?
          <a [href]="clientPortalUrl" class="font-semibold text-brand-600 hover:underline dark:text-brand-400">Go to the shopper portal →</a>
        </p>
      </div>
    </gp-auth-layout>
  `,
})
export class LoginPage implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  /** Bound from the query string (?returnUrl=/orders). */
  readonly returnUrl = input<string>();

  readonly clientPortalUrl = CLIENT_PORTAL_URL;
  readonly email = signal('');
  readonly password = signal('');
  readonly showPassword = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly unverified = signal(false);

  ngOnInit(): void {
    void this.auth.loadMeta();
  }

  demoLogin(email: string, password: string): void {
    this.email.set(email);
    this.password.set(password);
    void this.submit();
  }

  async submit(): Promise<void> {
    if (!this.email().trim() || !this.password()) {
      this.error.set('Enter your email and password.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const result = await this.auth.login(this.email().trim(), this.password(), this.returnUrl());
    this.busy.set(false);
    if (!result.ok) {
      this.error.set(result.message);
      this.unverified.set(!!result.unverified);
    }
  }

  async resend(): Promise<void> {
    try {
      const res = await this.api.resendVerification(this.email().trim());
      this.toast.success(res.message);
    } catch {
      this.toast.error('Could not resend the email right now.');
    }
  }
}

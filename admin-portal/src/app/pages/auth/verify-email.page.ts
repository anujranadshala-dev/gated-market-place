import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../ui/icon.component';
import { SpinnerComponent } from '../../ui/widgets';
import { AuthLayoutComponent } from './auth-layout.component';

@Component({
  selector: 'gp-verify-email-page',
  imports: [RouterLink, AuthLayoutComponent, IconComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-auth-layout>
      <div class="text-center">
        @if (state() === 'loading') {
          <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/10"><gp-spinner [size]="24" /></span>
          <h2 class="mt-5 text-2xl font-bold text-slate-900 dark:text-white">Verifying your email…</h2>
        } @else {
          <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
            [class]="state() === 'ok' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10' : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10'">
            <gp-icon [name]="state() === 'ok' ? 'check-circle' : 'alert'" [size]="26" />
          </span>
          <h2 class="mt-5 text-2xl font-bold text-slate-900 dark:text-white">{{ state() === 'ok' ? 'Email verified' : 'Verification failed' }}</h2>
          <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">{{ message() }}</p>
          <a routerLink="/login" class="btn-primary mt-6 w-full !py-3">Continue to sign in</a>
        }
      </div>
    </gp-auth-layout>
  `,
})
export class VerifyEmailPage implements OnInit {
  private readonly api = inject(ApiService);
  readonly token = input<string>();
  readonly email = input<string>();
  readonly state = signal<'loading' | 'ok' | 'error'>('loading');
  readonly message = signal('');

  async ngOnInit(): Promise<void> {
    const token = this.token();
    const email = this.email();
    if (!token || !email) {
      this.state.set('error');
      this.message.set('This verification link is incomplete. Request a new one from the sign-in page.');
      return;
    }
    try {
      const res = await this.api.verifyEmail(email, token);
      this.state.set('ok');
      this.message.set(res.message);
    } catch (e) {
      this.state.set('error');
      this.message.set(errorMessage(e, 'The link is invalid or has expired.'));
    }
  }
}

import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api';
import { ApiService } from '../../core/api.service';
import { AuthStore } from '../../core/auth.store';
import { IconComponent } from '../../ui/icon.component';
import { SpinnerComponent } from '../../ui/widgets';
import { AuthLayoutComponent } from './auth-layout.component';

@Component({
  selector: 'gp-signup-page',
  imports: [FormsModule, RouterLink, AuthLayoutComponent, IconComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-auth-layout>
      @if (done()) {
        <div class="text-center">
          <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
            <gp-icon [name]="needsVerification() ? 'mail' : 'check-circle'" [size]="26" />
          </span>
          <h2 class="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{{ needsVerification() ? 'Check your inbox' : 'Account created' }}</h2>
          <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">{{ done() }}</p>
          <p class="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
            Next step: a platform admin creates your store and links it to <b>{{ email() }}</b>. Until then your dashboard shows a waiting screen.
          </p>
          <a routerLink="/login" class="btn-primary mt-6 w-full !py-3">Go to sign in</a>
        </div>
      } @else if (auth.meta() && !auth.meta()!.publicRegistration) {
        <div class="text-center">
          <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800"><gp-icon name="lock" [size]="24" /></span>
          <h2 class="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Registration is invite-only</h2>
          <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">Merchant accounts are created by the platform team. Try the demo accounts on the sign-in page instead.</p>
          <a routerLink="/login" class="btn-primary mt-6 w-full !py-3">Back to sign in</a>
        </div>
      } @else {
        <h2 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Open a merchant account</h2>
        <p class="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Create your owner login. A platform admin then provisions your private storefront.</p>

        <form (ngSubmit)="submit()" class="mt-7 space-y-4" novalidate>
          <div>
            <label class="label" for="name">Full name</label>
            <input id="name" name="name" class="input" autocomplete="name" [(ngModel)]="name" placeholder="Priya Nair" />
          </div>
          <div>
            <label class="label" for="email">Work email</label>
            <input id="email" name="email" type="email" class="input" autocomplete="email" [(ngModel)]="email" placeholder="you@brand.com" />
          </div>
          <div>
            <label class="label" for="password">Password</label>
            <input id="password" name="password" type="password" class="input" autocomplete="new-password" [(ngModel)]="password" placeholder="At least 8 characters" />
          </div>
          @if (error()) {
            <p class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{{ error() }}</p>
          }
          <button type="submit" class="btn-primary w-full !py-3" [disabled]="busy()">
            @if (busy()) { <gp-spinner /> Creating account… } @else { Create account }
          </button>
        </form>
        <p class="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Already have an account? <a routerLink="/login" class="font-semibold text-brand-600 hover:underline dark:text-brand-400">Sign in</a>
        </p>
      }
    </gp-auth-layout>
  `,
})
export class SignupPage implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);

  readonly name = signal('');
  readonly email = signal('');
  readonly password = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly done = signal('');
  readonly needsVerification = signal(false);

  ngOnInit(): void {
    void this.auth.loadMeta();
  }

  async submit(): Promise<void> {
    if (this.name().trim().length < 2) return this.error.set('Enter your full name.');
    if (!/^\S+@\S+\.\S+$/.test(this.email().trim())) return this.error.set('Enter a valid email address.');
    if (this.password().length < 8) return this.error.set('Password must be at least 8 characters.');
    this.busy.set(true);
    this.error.set('');
    try {
      const res = await this.api.register({ name: this.name().trim(), email: this.email().trim(), password: this.password() });
      this.needsVerification.set(res.requiresVerification);
      this.done.set(res.message);
    } catch (e) {
      this.error.set(errorMessage(e, 'Could not create the account.'));
    } finally {
      this.busy.set(false);
    }
  }
}

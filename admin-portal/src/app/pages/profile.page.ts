import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { AuthStore } from '../core/auth.store';
import { ToastService } from '../core/toast.service';
import { DatePipe2 } from '../ui/format';
import { IconComponent } from '../ui/icon.component';
import { PageHeaderComponent, SpinnerComponent } from '../ui/widgets';

@Component({
  selector: 'gp-profile-page',
  imports: [FormsModule, IconComponent, PageHeaderComponent, SpinnerComponent, DatePipe2],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header title="Profile & security" description="Your personal details and sign-in settings." />

    <div class="grid gap-6 lg:grid-cols-3">
      <div class="card p-6 text-center lg:row-span-2">
        <span class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-2xl font-bold text-white shadow-lg shadow-brand-500/30">{{ initials() }}</span>
        <h2 class="mt-4 text-lg font-bold text-slate-900 dark:text-white">{{ auth.user()?.name }}</h2>
        <p class="text-sm text-slate-500 dark:text-slate-400">{{ auth.user()?.email }}</p>
        <span class="chip mt-3 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
          <gp-icon [name]="auth.isSuperAdmin() ? 'shield' : 'store'" [size]="12" /> {{ auth.isSuperAdmin() ? 'Super admin' : 'Store owner' }}
        </span>
        <dl class="mt-6 space-y-3 border-t border-slate-100 pt-6 text-left text-sm dark:border-slate-800">
          <div class="flex justify-between"><dt class="text-slate-500">Email verified</dt><dd class="font-medium text-slate-900 dark:text-white">{{ auth.user()?.isEmailVerified ? 'Yes' : 'No' }}</dd></div>
          <div class="flex justify-between"><dt class="text-slate-500">Last sign-in</dt><dd class="font-medium text-slate-900 dark:text-white">{{ auth.user()?.lastLoginAt | date2: true }}</dd></div>
          <div class="flex justify-between"><dt class="text-slate-500">Member since</dt><dd class="font-medium text-slate-900 dark:text-white">{{ auth.user()?.createdAt | date2 }}</dd></div>
        </dl>
      </div>

      <form class="card space-y-4 p-6 lg:col-span-2" (ngSubmit)="saveProfile()" novalidate>
        <h2 class="font-semibold text-slate-900 dark:text-white">Personal details</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="name">Display name</label>
            <input id="name" name="name" class="input" [(ngModel)]="name" />
          </div>
          <div>
            <label class="label" for="email">Email</label>
            <input id="email" name="email" class="input" [value]="auth.user()?.email" disabled />
          </div>
        </div>
        <div class="flex justify-end"><button type="submit" class="btn-primary" [disabled]="savingProfile()">@if (savingProfile()) { <gp-spinner /> } Save</button></div>
      </form>

      <form class="card space-y-4 p-6 lg:col-span-2" (ngSubmit)="savePassword()" novalidate>
        <div>
          <h2 class="font-semibold text-slate-900 dark:text-white">Password</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">Use at least 8 characters. Other sessions stay signed in until their tokens expire.</p>
        </div>
        @if (auth.user()?.isDemo) {
          <p class="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"><gp-icon name="lock" [size]="16" /> Demo account passwords are fixed so every visitor can sign in.</p>
        } @else {
          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <label class="label" for="current">Current password</label>
              <input id="current" name="current" type="password" class="input" autocomplete="current-password" [(ngModel)]="current" />
            </div>
            <div>
              <label class="label" for="next">New password</label>
              <input id="next" name="next" type="password" class="input" autocomplete="new-password" [(ngModel)]="next" />
            </div>
            <div>
              <label class="label" for="confirm">Confirm</label>
              <input id="confirm" name="confirm" type="password" class="input" autocomplete="new-password" [(ngModel)]="confirm" />
            </div>
          </div>
          <div class="flex justify-end"><button type="submit" class="btn-primary" [disabled]="savingPassword()">@if (savingPassword()) { <gp-spinner /> } Update password</button></div>
        }
      </form>
    </div>
  `,
})
export class ProfilePage implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly name = signal('');
  readonly current = signal('');
  readonly next = signal('');
  readonly confirm = signal('');
  readonly savingProfile = signal(false);
  readonly savingPassword = signal(false);

  ngOnInit(): void {
    this.name.set(this.auth.user()?.name ?? '');
  }

  initials(): string {
    return (this.auth.user()?.name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  }

  async saveProfile(): Promise<void> {
    if (this.name().trim().length < 2) {
      this.toast.error('Name must be at least 2 characters.');
      return;
    }
    this.savingProfile.set(true);
    try {
      const res = await this.api.updateProfile({ name: this.name().trim() });
      this.auth.setUser(res.user);
      this.toast.success('Profile updated.');
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not update your profile.'));
    } finally {
      this.savingProfile.set(false);
    }
  }

  async savePassword(): Promise<void> {
    if (this.next().length < 8) return this.toast.error('New password must be at least 8 characters.');
    if (this.next() !== this.confirm()) return this.toast.error('The new passwords do not match.');
    this.savingPassword.set(true);
    try {
      const res = await this.api.changePassword(this.current(), this.next());
      this.toast.success(res.message);
      this.current.set('');
      this.next.set('');
      this.confirm.set('');
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not change your password.'));
    } finally {
      this.savingPassword.set(false);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { AdminUser, Customer, Store } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusBadgeComponent, TierBadgeComponent } from '../ui/badges';
import { MoneyPipe, TimeAgoPipe } from '../ui/format';
import { IconComponent } from '../ui/icon.component';
import { ModalComponent } from '../ui/modal.component';
import { EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '../ui/widgets';

@Component({
  selector: 'gp-accounts-page',
  imports: [FormsModule, RouterLink, IconComponent, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, TierBadgeComponent, MoneyPipe, TimeAgoPipe, ModalComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header eyebrow="Platform" title="Accounts" description="Everyone who can sign in to GatedPulse, in one place." />

    <div class="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900 sm:inline-flex">
      @for (t of tabs; track t.id) {
        <button type="button" class="flex-1 rounded-lg px-4 py-2 text-sm font-medium transition sm:flex-none"
          [class]="tab() === t.id ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'"
          (click)="tab.set(t.id)">{{ t.label }} <span class="ml-1 text-xs text-slate-400">{{ t.id === 'staff' ? admins().length : clients().length }}</span></button>
      }
    </div>

    <div class="card overflow-hidden">
      @if (loading()) {
        <div class="space-y-2 p-4">@for (i of [1, 2, 3]; track i) { <div class="skeleton h-14 rounded-xl"></div> }</div>
      } @else if (tab() === 'staff') {
        <div class="overflow-x-auto">
          <table class="w-full min-w-[720px]">
            <thead><tr><th class="table-head">Name</th><th class="table-head">Role</th><th class="table-head">Store</th><th class="table-head">Email</th><th class="table-head">Last sign-in</th><th class="table-head"></th></tr></thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (a of admins(); track a.id) {
                <tr>
                  <td class="table-cell font-medium text-slate-900 dark:text-white">{{ a.name }} @if (a.isDemo) { <span class="chip ml-1 bg-brand-50 text-[10px] text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">demo</span> }</td>
                  <td class="table-cell">
                    <span class="chip" [class]="a.role === 'SUPER_ADMIN' ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'">
                      <gp-icon [name]="a.role === 'SUPER_ADMIN' ? 'shield' : 'store'" [size]="11" /> {{ a.role === 'SUPER_ADMIN' ? 'Super admin' : 'Store owner' }}
                    </span>
                  </td>
                  <td class="table-cell text-slate-600 dark:text-slate-300">{{ storeName(a.assignedStoreId) }}</td>
                  <td class="table-cell text-slate-500">{{ a.email }} @if (!a.isEmailVerified) { <span class="chip ml-1 bg-amber-50 text-[10px] text-amber-700">unverified</span> }</td>
                  <td class="table-cell text-xs text-slate-500">{{ a.lastLoginAt ? (a.lastLoginAt | ago) : 'Never' }}</td>
                  <td class="table-cell text-right">
                    @if (!a.isDemo) { <button class="btn-ghost btn-sm" (click)="openReset(a)"><gp-icon name="key" [size]="14" /> Set password</button> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        @if (!clients().length) {
          <gp-empty icon="users" title="No shoppers yet" />
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full min-w-[720px]">
              <thead><tr><th class="table-head">Shopper</th><th class="table-head">Tier</th><th class="table-head text-right">Spend</th><th class="table-head">Stores</th><th class="table-head">Status</th></tr></thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (c of clients(); track c.id) {
                  <tr>
                    <td class="table-cell"><p class="font-medium text-slate-900 dark:text-white">{{ c.fullName }}</p><p class="text-xs text-slate-500">{{ '@' + c.username }} · {{ c.email }}</p></td>
                    <td class="table-cell"><gp-tier [tier]="c.assignedTier" /></td>
                    <td class="table-cell text-right font-semibold tabular-nums">{{ c.totalSpent | money }}</td>
                    <td class="table-cell text-xs text-slate-500">{{ c.accessibleStores.length }}</td>
                    <td class="table-cell"><gp-status [status]="c.status" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="border-t border-slate-100 px-6 py-3 text-xs text-slate-500 dark:border-slate-800">Manage tiers and access from <a routerLink="/customers" class="font-semibold text-brand-600 hover:underline">Customers</a>.</p>
        }
      }
    </div>

    @if (resetting(); as a) {
      <gp-modal title="Set a new password" [subtitle]="'For ' + a.name + ' (' + a.email + ')'" (close)="resetting.set(null)">
        <form id="pw-form" (ngSubmit)="savePassword(a)" class="space-y-3" novalidate>
          <label class="label" for="new-pw">New password</label>
          <input id="new-pw" name="pw" type="text" class="input font-mono" [(ngModel)]="password" autocomplete="off" />
          <button type="button" class="text-xs font-semibold text-brand-600 hover:underline" (click)="generate()">Generate a strong password</button>
          <p class="hint">They'll be notified by email when SMTP is configured. Share it with them securely.</p>
        </form>
        <div modal-footer class="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button class="btn-ghost" (click)="resetting.set(null)">Cancel</button>
          <button type="submit" form="pw-form" class="btn-primary" [disabled]="busy()">@if (busy()) { <gp-spinner /> } Update password</button>
        </div>
      </gp-modal>
    }
  `,
})
export class AccountsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly tabs = [
    { id: 'staff' as const, label: 'Admins & owners' },
    { id: 'shoppers' as const, label: 'Shoppers' },
  ];
  readonly tab = signal<'staff' | 'shoppers'>('staff');
  readonly admins = signal<AdminUser[]>([]);
  readonly clients = signal<Customer[]>([]);
  readonly stores = signal<Store[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly resetting = signal<AdminUser | null>(null);
  readonly password = signal('');

  private readonly storeById = computed(() => new Map(this.stores().map((s) => [s.id, s.name])));

  async ngOnInit(): Promise<void> {
    try {
      const [users, stores] = await Promise.all([this.api.allUsers(), this.api.stores()]);
      this.admins.set(users.admins);
      this.clients.set(users.clients);
      this.stores.set(stores);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not load accounts.'));
    } finally {
      this.loading.set(false);
    }
  }

  storeName(id: string | null): string {
    return id ? (this.storeById().get(id) ?? '—') : '—';
  }

  openReset(a: AdminUser): void {
    this.password.set('');
    this.resetting.set(a);
  }

  generate(): void {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint32Array(12));
    this.password.set('Gp-' + Array.from(bytes, (b) => chars[b % chars.length]).join('') + '7');
  }

  async savePassword(a: AdminUser): Promise<void> {
    if (this.password().length < 8) {
      this.toast.error('Use at least 8 characters.');
      return;
    }
    this.busy.set(true);
    try {
      const res = await this.api.setAdminPassword(a.email, this.password());
      this.toast.success(res.message);
      this.resetting.set(null);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not update the password.'));
    } finally {
      this.busy.set(false);
    }
  }
}

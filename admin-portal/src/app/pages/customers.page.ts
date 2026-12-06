import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CLIENT_PORTAL_URL, errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { AuthStore } from '../core/auth.store';
import { Credentials, Customer, CustomerTier, Store } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusBadgeComponent, TierBadgeComponent } from '../ui/badges';
import { MoneyPipe, TimeAgoPipe } from '../ui/format';
import { IconComponent } from '../ui/icon.component';
import { ModalComponent } from '../ui/modal.component';
import { CopyValueComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '../ui/widgets';

const TIER_OPTIONS: { id: CustomerTier; label: string; perk: string }[] = [
  { id: 'BRONZE', label: 'Bronze', perk: 'Standard access' },
  { id: 'SILVER', label: 'Silver', perk: '5% off · Silver drops' },
  { id: 'GOLD', label: 'Gold', perk: '10% off · free shipping' },
  { id: 'VIP_BLACK', label: 'VIP Black', perk: '15% off · everything' },
];

@Component({
  selector: 'gp-customers-page',
  imports: [FormsModule, IconComponent, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, TierBadgeComponent, MoneyPipe, TimeAgoPipe, ModalComponent, CopyValueComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header title="Customers" [description]="auth.isSuperAdmin() ? 'Every invited shopper on the platform.' : 'Only people you invite can see and shop your store. Upgrade loyal customers to unlock gated products.'">
      <button class="btn-primary" (click)="openInvite()"><gp-icon name="mail" [size]="16" /> Invite customer</button>
    </gp-page-header>

    <div class="card overflow-hidden">
      <div class="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 md:flex-row md:items-center">
        <div class="relative flex-1">
          <gp-icon name="search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input class="input pl-9" placeholder="Search name, username or email" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </div>
        @if (auth.isSuperAdmin()) {
          <select class="input md:!w-44" [ngModel]="storeId()" (ngModelChange)="storeId.set($event)" aria-label="Store">
            <option value="">All stores</option>
            @for (s of stores(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
          </select>
        }
        <select class="input md:!w-40" [ngModel]="tier()" (ngModelChange)="tier.set($event)" aria-label="Tier">
          <option value="">All tiers</option>
          @for (t of tierOptions; track t.id) { <option [value]="t.id">{{ t.label }}</option> }
        </select>
      </div>

      @if (loading() && !customers().length) {
        <div class="space-y-2 p-4">@for (i of [1, 2, 3, 4]; track i) { <div class="skeleton h-14 rounded-xl"></div> }</div>
      } @else if (!filtered().length) {
        <gp-empty icon="users" [title]="customers().length ? 'No customers match' : 'No customers yet'" [description]="customers().length ? 'Try a different search.' : 'Invite your first customer — they get a username and a one-time password.'">
          @if (!customers().length) { <button class="btn-primary btn-sm" (click)="openInvite()">Invite customer</button> }
        </gp-empty>
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full min-w-[820px]">
            <thead>
              <tr>
                <th class="table-head">Customer</th>
                <th class="table-head">Tier</th>
                <th class="table-head text-right">Lifetime spend</th>
                @if (auth.isSuperAdmin()) { <th class="table-head">Stores</th> }
                <th class="table-head">Status</th>
                <th class="table-head">Last seen</th>
                <th class="table-head text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (c of filtered(); track c.id) {
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td class="table-cell">
                    <div class="flex items-center gap-3">
                      <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-200 to-slate-300 text-xs font-bold text-slate-600 dark:from-slate-700 dark:to-slate-800 dark:text-slate-200">{{ initials(c.fullName) }}</span>
                      <div class="min-w-0">
                        <p class="font-medium text-slate-900 dark:text-white">{{ c.fullName }} @if (c.isDemo) { <span class="chip ml-1 bg-brand-50 text-[10px] text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">demo</span> }</p>
                        <p class="truncate text-xs text-slate-500 dark:text-slate-400"><span class="font-mono">{{ '@' + c.username }}</span> · {{ c.email }}</p>
                      </div>
                    </div>
                  </td>
                  <td class="table-cell">
                    <select class="rounded-lg border-0 bg-transparent py-1 pl-0 pr-7 text-sm font-medium text-slate-700 focus:ring-2 focus:ring-brand-500 dark:text-slate-200"
                      [ngModel]="c.assignedTier" (ngModelChange)="changeTier(c, $event)" [attr.aria-label]="'Tier for ' + c.fullName">
                      @for (t of tierOptions; track t.id) { <option [value]="t.id" class="dark:bg-slate-900">{{ t.label }}</option> }
                    </select>
                  </td>
                  <td class="table-cell text-right font-semibold tabular-nums text-slate-900 dark:text-white">{{ c.totalSpent | money }}</td>
                  @if (auth.isSuperAdmin()) { <td class="table-cell text-xs text-slate-500">{{ storeNames(c) }}</td> }
                  <td class="table-cell"><gp-status [status]="c.status" /></td>
                  <td class="table-cell text-xs text-slate-500">{{ c.lastLoginAt ? (c.lastLoginAt | ago) : 'Never' }}</td>
                  <td class="table-cell">
                    <div class="flex justify-end gap-1">
                      <button class="btn-ghost btn-sm" (click)="resetPassword(c)" [disabled]="busyId() === c.id" title="Issue a new one-time password"><gp-icon name="key" [size]="15" /></button>
                      @if (c.status === 'Revoked') {
                        <button class="btn-ghost btn-sm text-emerald-600" (click)="setStatus(c, 'Active')" [disabled]="busyId() === c.id" title="Restore access"><gp-icon name="refresh" [size]="15" /></button>
                      } @else {
                        <button class="btn-ghost btn-sm text-amber-600" (click)="setStatus(c, 'Revoked')" [disabled]="busyId() === c.id" title="Revoke access"><gp-icon name="ban" [size]="15" /></button>
                      }
                      <button class="btn-ghost btn-sm text-rose-600" (click)="toRemove.set(c)" title="Remove"><gp-icon name="trash" [size]="15" /></button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>

    <!-- Tier explainer -->
    <div class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      @for (t of tierOptions; track t.id) {
        <div class="card flex items-center gap-3 p-4">
          <gp-tier [tier]="t.id" />
          <p class="text-xs text-slate-500 dark:text-slate-400">{{ t.perk }}</p>
        </div>
      }
    </div>
    <p class="hint mt-3">Shoppers are promoted automatically at ₹2.5L (Silver) and ₹10L (Gold) lifetime spend. VIP Black is invitation-only — set it here.</p>

    <!-- Invite modal -->
    @if (inviteOpen()) {
      <gp-modal [title]="credentials() ? 'Invitation ready' : 'Invite a customer'" [subtitle]="credentials() ? 'Share these details — the password is shown only once.' : 'They will be able to sign in to the shopper portal right away.'" (close)="closeInvite()">
        @if (credentials(); as cred) {
          <div class="space-y-4">
            <div class="rounded-2xl bg-gradient-to-br from-brand-50 to-violet-50 p-5 dark:from-brand-500/10 dark:to-violet-500/10">
              <div class="space-y-3">
                <div class="flex items-center justify-between gap-3"><span class="text-sm text-slate-500 dark:text-slate-400">Portal</span><a [href]="clientPortalUrl" target="_blank" rel="noopener" class="truncate text-sm font-semibold text-brand-600 hover:underline">{{ clientPortalHost }}</a></div>
                <div class="flex items-center justify-between gap-3"><span class="text-sm text-slate-500 dark:text-slate-400">Username</span><gp-copy [value]="cred.username" /></div>
                <div class="flex items-center justify-between gap-3"><span class="text-sm text-slate-500 dark:text-slate-400">One-time password</span><gp-copy [value]="cred.temporaryPassword" /></div>
              </div>
            </div>
            <p class="flex gap-2 text-xs text-slate-500 dark:text-slate-400"><gp-icon name="info" [size]="14" class="mt-0.5" />
              {{ emailSent() ? 'We also emailed these details to the customer.' : 'Email delivery is off in this environment, so share these details yourself.' }}
              They'll be asked to choose a new password on first sign-in.</p>
          </div>
        } @else {
          <form id="invite-form" class="space-y-4" (ngSubmit)="invite()" novalidate>
            @if (auth.isSuperAdmin()) {
              <div>
                <label class="label" for="inv-store">Store</label>
                <select id="inv-store" name="store" class="input" [(ngModel)]="inviteStore">
                  @for (s of stores(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
                </select>
              </div>
            }
            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="label" for="inv-name">Full name</label>
                <input id="inv-name" name="name" class="input" [(ngModel)]="inviteName" placeholder="Riya Mehta" />
              </div>
              <div>
                <label class="label" for="inv-email">Email</label>
                <input id="inv-email" name="email" type="email" class="input" [(ngModel)]="inviteEmail" placeholder="riya@example.com" />
              </div>
            </div>
            <div>
              <p class="label">Starting tier</p>
              <div class="grid grid-cols-2 gap-2">
                @for (t of tierOptions; track t.id) {
                  <button type="button" (click)="inviteTier.set(t.id)" class="flex items-center justify-between rounded-xl border p-3 text-left transition"
                    [class]="inviteTier() === t.id ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/20 dark:bg-brand-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'">
                    <span><span class="block text-sm font-semibold text-slate-900 dark:text-white">{{ t.label }}</span><span class="block text-[11px] text-slate-500">{{ t.perk }}</span></span>
                    @if (inviteTier() === t.id) { <gp-icon name="check-circle" class="text-brand-600" /> }
                  </button>
                }
              </div>
            </div>
            <p class="hint">If this email already has a shopper account, we simply grant it access to the store.</p>
            @if (error()) { <p class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{{ error() }}</p> }
          </form>
        }
        <div modal-footer class="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          @if (credentials(); as cred) {
            <button class="btn-secondary" (click)="copyAll(cred)"><gp-icon name="copy" [size]="15" /> Copy all</button>
            <button class="btn-primary" (click)="closeInvite()">Done</button>
          } @else {
            <button class="btn-ghost" (click)="closeInvite()">Cancel</button>
            <button type="submit" form="invite-form" class="btn-primary" [disabled]="saving()">@if (saving()) { <gp-spinner /> } Send invitation</button>
          }
        </div>
      </gp-modal>
    }

    @if (toRemove(); as c) {
      <gp-modal [title]="auth.isSuperAdmin() ? 'Delete customer account?' : 'Remove from your store?'" (close)="toRemove.set(null)">
        <p class="text-sm text-slate-600 dark:text-slate-300">
          @if (auth.isSuperAdmin()) { <b>{{ c.fullName }}</b>'s shopper account will be deleted. Their order history stays with each store. }
          @else { <b>{{ c.fullName }}</b> will lose access to your store. If they shop elsewhere on the platform, that access is unaffected. }
        </p>
        <div modal-footer class="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button class="btn-ghost" (click)="toRemove.set(null)">Cancel</button>
          <button class="btn-danger" (click)="remove(c)" [disabled]="saving()">@if (saving()) { <gp-spinner /> } Remove</button>
        </div>
      </gp-modal>
    }

    @if (resetResult(); as r) {
      <gp-modal title="New one-time password" [subtitle]="'For ' + r.name + ' — shown only once.'" (close)="resetResult.set(null)">
        <div class="space-y-3 rounded-2xl bg-slate-50 p-5 dark:bg-slate-800/60">
          <div class="flex items-center justify-between"><span class="text-sm text-slate-500">Username</span><gp-copy [value]="r.cred.username" /></div>
          <div class="flex items-center justify-between"><span class="text-sm text-slate-500">Password</span><gp-copy [value]="r.cred.temporaryPassword" /></div>
        </div>
        <div modal-footer class="flex justify-end border-t border-slate-100 px-6 py-4 dark:border-slate-800"><button class="btn-primary" (click)="resetResult.set(null)">Done</button></div>
      </gp-modal>
    }
  `,
})
export class CustomersPage implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly clientPortalUrl = CLIENT_PORTAL_URL;
  readonly clientPortalHost = CLIENT_PORTAL_URL.replace(/^https?:\/\//, '');
  readonly tierOptions = TIER_OPTIONS;

  readonly customers = signal<Customer[]>([]);
  readonly stores = signal<Store[]>([]);
  readonly loading = signal(true);
  readonly query = signal('');
  readonly storeId = signal('');
  readonly tier = signal('');
  readonly busyId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal('');

  readonly inviteOpen = signal(false);
  readonly inviteName = signal('');
  readonly inviteEmail = signal('');
  readonly inviteTier = signal<CustomerTier>('BRONZE');
  readonly inviteStore = signal('');
  readonly credentials = signal<Credentials | null>(null);
  readonly emailSent = signal(false);
  readonly toRemove = signal<Customer | null>(null);
  readonly resetResult = signal<{ name: string; cred: Credentials } | null>(null);

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.customers().filter((c) => {
      if (this.storeId() && !c.accessibleStores.includes(this.storeId())) return false;
      if (this.tier() && c.assignedTier !== this.tier()) return false;
      return !q || c.fullName.toLowerCase().includes(q) || c.username.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
    });
  });

  async ngOnInit(): Promise<void> {
    try {
      const [customers, stores] = await Promise.all([this.api.customers(), this.api.stores()]);
      this.customers.set(customers);
      this.stores.set(stores);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not load customers.'));
    } finally {
      this.loading.set(false);
    }
  }

  initials(name: string): string {
    return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  }
  storeNames(c: Customer): string {
    return c.accessibleStores.map((id) => this.stores().find((s) => s.id === id)?.name).filter(Boolean).join(', ') || '—';
  }

  private upsert(c: Customer): void {
    this.customers.update((list) => (list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [c, ...list]));
  }

  openInvite(): void {
    this.inviteName.set('');
    this.inviteEmail.set('');
    this.inviteTier.set('BRONZE');
    this.inviteStore.set(this.storeId() || this.stores()[0]?.id || '');
    this.credentials.set(null);
    this.error.set('');
    this.inviteOpen.set(true);
  }
  closeInvite(): void {
    this.inviteOpen.set(false);
    this.credentials.set(null);
  }

  async invite(): Promise<void> {
    if (this.inviteName().trim().length < 2) return this.error.set('Enter the customer’s name.');
    if (!/^\S+@\S+\.\S+$/.test(this.inviteEmail().trim())) return this.error.set('Enter a valid email address.');
    this.saving.set(true);
    this.error.set('');
    try {
      const res = await this.api.inviteCustomer({
        fullName: this.inviteName().trim(),
        email: this.inviteEmail().trim(),
        assignedTier: this.inviteTier(),
        storeId: this.auth.isSuperAdmin() ? this.inviteStore() : undefined,
      });
      this.upsert(res.clientUser);
      if (res.credentials) {
        this.credentials.set(res.credentials);
        this.emailSent.set(res.emailSent);
      } else {
        this.toast.success(res.message);
        this.closeInvite();
      }
    } catch (e) {
      this.error.set(errorMessage(e, 'Could not send the invitation.'));
    } finally {
      this.saving.set(false);
    }
  }

  async copyAll(cred: Credentials): Promise<void> {
    const text = `You're invited to shop privately on GatedPulse.\nSign in: ${this.clientPortalUrl}\nUsername: ${cred.username}\nOne-time password: ${cred.temporaryPassword}`;
    try {
      await navigator.clipboard.writeText(text);
      this.toast.success('Invitation copied — paste it into a message.');
    } catch {
      this.toast.error('Copy failed.');
    }
  }

  async changeTier(c: Customer, tier: CustomerTier): Promise<void> {
    if (tier === c.assignedTier) return;
    this.busyId.set(c.id);
    try {
      const res = await this.api.updateCustomer(c.id, { assignedTier: tier });
      this.upsert(res.clientUser);
      this.toast.success(`${c.fullName} is now ${TIER_OPTIONS.find((t) => t.id === tier)?.label}.`);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not change the tier.'));
      this.customers.update((list) => [...list]);
    } finally {
      this.busyId.set(null);
    }
  }

  async setStatus(c: Customer, status: 'Active' | 'Revoked'): Promise<void> {
    this.busyId.set(c.id);
    try {
      const res = await this.api.updateCustomer(c.id, { status });
      this.upsert(res.clientUser);
      this.toast.success(status === 'Revoked' ? `${c.fullName} can no longer sign in.` : `${c.fullName}'s access is restored.`);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not update access.'));
    } finally {
      this.busyId.set(null);
    }
  }

  async resetPassword(c: Customer): Promise<void> {
    this.busyId.set(c.id);
    try {
      const res = await this.api.resetCustomerPassword(c.id);
      this.resetResult.set({ name: c.fullName, cred: res.credentials });
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not reset the password.'));
    } finally {
      this.busyId.set(null);
    }
  }

  async remove(c: Customer): Promise<void> {
    this.saving.set(true);
    try {
      const res = await this.api.removeCustomer(c.id);
      this.customers.update((list) => list.filter((x) => x.id !== c.id));
      this.toast.success(res.message);
      this.toRemove.set(null);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not remove the customer.'));
    } finally {
      this.saving.set(false);
    }
  }
}

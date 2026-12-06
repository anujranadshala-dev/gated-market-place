import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { Store, StorePlan, StoreStatus } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusBadgeComponent } from '../ui/badges';
import { CompactMoneyPipe } from '../ui/format';
import { IconComponent } from '../ui/icon.component';
import { ModalComponent } from '../ui/modal.component';
import { CopyValueComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '../ui/widgets';

const PLANS: { id: StorePlan; label: string }[] = [
  { id: 'STARTER', label: 'Starter' },
  { id: 'PREMIUM_BRAND', label: 'Premium brand' },
  { id: 'LUXURY_EXCLUSIVE', label: 'Luxury exclusive' },
  { id: 'ENTERPRISE', label: 'Enterprise' },
];
const ACCENTS = ['#4f46e5', '#0f172a', '#b45309', '#047857', '#be123c', '#7c3aed', '#0e7490'];

@Component({
  selector: 'gp-stores-page',
  imports: [FormsModule, IconComponent, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, CompactMoneyPipe, ModalComponent, CopyValueComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header eyebrow="Platform" title="Stores" description="Onboard merchants, set their plan and keep an eye on performance.">
      <button class="btn-primary" (click)="openCreate()"><gp-icon name="plus" [size]="16" /> New store</button>
    </gp-page-header>

    @if (loading() && !stores().length) {
      <div class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">@for (i of [1, 2, 3]; track i) { <div class="skeleton h-80 rounded-2xl"></div> }</div>
    } @else if (!stores().length) {
      <div class="card"><gp-empty icon="store" title="No stores yet" description="Create the first store and we'll set up its owner login for you." /></div>
    } @else {
      <div class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        @for (s of stores(); track s.id) {
          <article class="card overflow-hidden">
            <div class="relative h-28" [style.background]="s.accentColor">
              @if (s.bannerUrl) { <img [src]="s.bannerUrl" alt="" class="h-full w-full object-cover opacity-90" loading="lazy" /> }
              <div class="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
              <div class="absolute right-3 top-3"><gp-status [status]="s.status" /></div>
            </div>
            <div class="relative px-5 pb-5">
              <div class="-mt-8 mb-3 flex items-end justify-between">
                <span class="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-white text-xl font-bold shadow dark:border-slate-900 dark:bg-slate-800" [style.color]="s.accentColor">
                  @if (s.logoUrl) { <img [src]="s.logoUrl" alt="" class="h-full w-full object-cover" /> } @else { {{ s.name[0] }} }
                </span>
                <span class="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{{ planLabel(s.tier) }}</span>
              </div>
              <h3 class="font-bold text-slate-900 dark:text-white">{{ s.name }} @if (s.isDemo) { <span class="chip ml-1 bg-brand-50 text-[10px] text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">demo</span> }</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">{{ s.category }} · {{ s.ownerName || s.ownerEmail }}</p>
              <p class="mt-2 line-clamp-2 min-h-10 text-sm text-slate-600 dark:text-slate-300">{{ s.description || 'No description yet.' }}</p>
              <dl class="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center dark:bg-slate-800/50">
                <div><dt class="text-[11px] text-slate-400">Revenue</dt><dd class="text-sm font-bold text-slate-900 dark:text-white">{{ s.metrics.totalRevenue | compactMoney }}</dd></div>
                <div><dt class="text-[11px] text-slate-400">Orders</dt><dd class="text-sm font-bold text-slate-900 dark:text-white">{{ s.metrics.totalOrders }}</dd></div>
                <div><dt class="text-[11px] text-slate-400">Customers</dt><dd class="text-sm font-bold text-slate-900 dark:text-white">{{ s.metrics.invitedCustomersCount }}</dd></div>
              </dl>
              <div class="mt-4 flex gap-2">
                <button class="btn-secondary btn-sm flex-1" (click)="openEdit(s)"><gp-icon name="edit" [size]="14" /> Manage</button>
                @if (!s.isDemo) { <button class="btn-ghost btn-sm text-rose-600" (click)="toDelete.set(s)" aria-label="Delete store"><gp-icon name="trash" [size]="15" /></button> }
              </div>
            </div>
          </article>
        }
      </div>
    }

    <!-- Create / edit -->
    @if (formOpen()) {
      <gp-modal [title]="ownerCreds() ? 'Store created' : editing() ? 'Manage ' + editing()!.name : 'Create a store'" [subtitle]="ownerCreds() ? 'Share the owner login — the password is shown only once.' : ''" (close)="closeForm()">
        @if (ownerCreds(); as cred) {
          <div class="space-y-3 rounded-2xl bg-gradient-to-br from-brand-50 to-violet-50 p-5 dark:from-brand-500/10 dark:to-violet-500/10">
            <div class="flex items-center justify-between gap-3"><span class="text-sm text-slate-500">Owner email</span><gp-copy [value]="cred.email" /></div>
            <div class="flex items-center justify-between gap-3"><span class="text-sm text-slate-500">Temporary password</span><gp-copy [value]="cred.temporaryPassword" /></div>
          </div>
          <p class="hint mt-3">The owner signs in to this console and can change the password from their profile.</p>
        } @else {
          <form id="store-form" class="space-y-4" (ngSubmit)="save()" novalidate>
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label class="label" for="s-name">Store name</label>
                <input id="s-name" name="name" class="input" [(ngModel)]="name" placeholder="Atelier Luna" />
              </div>
              <div>
                <label class="label" for="s-cat">Category</label>
                <input id="s-cat" name="category" class="input" [(ngModel)]="category" placeholder="Fashion" />
              </div>
              <div>
                <label class="label" for="s-plan">Plan</label>
                <select id="s-plan" name="plan" class="input" [(ngModel)]="plan">
                  @for (p of plans; track p.id) { <option [value]="p.id">{{ p.label }}</option> }
                </select>
              </div>
              <div class="sm:col-span-2">
                <label class="label" for="s-desc">Description</label>
                <textarea id="s-desc" name="description" rows="2" class="input" [(ngModel)]="description"></textarea>
              </div>
              @if (!editing()) {
                <div>
                  <label class="label" for="s-owner">Owner email</label>
                  <input id="s-owner" name="ownerEmail" type="email" class="input" [(ngModel)]="ownerEmail" placeholder="owner@brand.com" />
                </div>
                <div>
                  <label class="label" for="s-owner-name">Owner name</label>
                  <input id="s-owner-name" name="ownerName" class="input" [(ngModel)]="ownerName" placeholder="Optional" />
                </div>
                <p class="hint sm:col-span-2">New owner emails get an account with a one-time password. Existing store owners without a store are linked automatically.</p>
              } @else {
                <div class="sm:col-span-2">
                  <label class="label" for="s-status">Status</label>
                  <select id="s-status" name="status" class="input" [(ngModel)]="status" [disabled]="editing()!.isDemo">
                    <option value="ACTIVE">Active — visible to invited shoppers</option>
                    <option value="PENDING_APPROVAL">Pending approval — hidden</option>
                    <option value="SUSPENDED">Suspended — hidden, owner keeps access</option>
                  </select>
                  @if (editing()!.isDemo) { <p class="hint mt-1">Demo stores always stay active.</p> }
                </div>
              }
              <div class="sm:col-span-2">
                <p class="label">Accent colour</p>
                <div class="flex flex-wrap gap-2">
                  @for (c of accents; track c) {
                    <button type="button" class="h-8 w-8 rounded-full ring-offset-2 transition dark:ring-offset-slate-900" [style.background]="c" [class.ring-2]="accent() === c" [class.ring-brand-500]="accent() === c" (click)="accent.set(c)" [attr.aria-label]="c"></button>
                  }
                </div>
              </div>
              <div class="sm:col-span-2">
                <label class="label" for="s-banner">Banner image URL <span class="text-slate-400">optional</span></label>
                <input id="s-banner" name="banner" class="input" [(ngModel)]="bannerUrl" placeholder="https://…" />
              </div>
            </div>
            @if (error()) { <p class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{{ error() }}</p> }
          </form>
        }
        <div modal-footer class="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          @if (ownerCreds()) {
            <button class="btn-primary" (click)="closeForm()">Done</button>
          } @else {
            <button class="btn-ghost" (click)="closeForm()">Cancel</button>
            <button type="submit" form="store-form" class="btn-primary" [disabled]="busy()">@if (busy()) { <gp-spinner /> } {{ editing() ? 'Save changes' : 'Create store' }}</button>
          }
        </div>
      </gp-modal>
    }

    @if (toDelete(); as s) {
      <gp-modal title="Delete store?" (close)="toDelete.set(null)">
        <p class="text-sm text-slate-600 dark:text-slate-300"><b>{{ s.name }}</b> and its products will be removed, and customers lose access to it. Orders stay for your records. This cannot be undone.</p>
        <div modal-footer class="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button class="btn-ghost" (click)="toDelete.set(null)">Cancel</button>
          <button class="btn-danger" (click)="remove(s)" [disabled]="busy()">@if (busy()) { <gp-spinner /> } Delete store</button>
        </div>
      </gp-modal>
    }
  `,
})
export class StoresPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly plans = PLANS;
  readonly accents = ACCENTS;
  readonly stores = signal<Store[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly formOpen = signal(false);
  readonly editing = signal<Store | null>(null);
  readonly toDelete = signal<Store | null>(null);
  readonly ownerCreds = signal<{ email: string; temporaryPassword: string } | null>(null);

  readonly name = signal('');
  readonly category = signal('');
  readonly description = signal('');
  readonly plan = signal<StorePlan>('STARTER');
  readonly status = signal<StoreStatus>('ACTIVE');
  readonly ownerEmail = signal('');
  readonly ownerName = signal('');
  readonly accent = signal(ACCENTS[0]);
  readonly bannerUrl = signal('');

  async ngOnInit(): Promise<void> {
    try {
      this.stores.set(await this.api.stores());
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not load stores.'));
    } finally {
      this.loading.set(false);
    }
  }

  planLabel(id: StorePlan): string {
    return PLANS.find((p) => p.id === id)?.label ?? id;
  }

  openCreate(): void {
    this.editing.set(null);
    this.name.set('');
    this.category.set('');
    this.description.set('');
    this.plan.set('STARTER');
    this.ownerEmail.set('');
    this.ownerName.set('');
    this.accent.set(ACCENTS[0]);
    this.bannerUrl.set('');
    this.error.set('');
    this.ownerCreds.set(null);
    this.formOpen.set(true);
  }

  openEdit(s: Store): void {
    this.editing.set(s);
    this.name.set(s.name);
    this.category.set(s.category);
    this.description.set(s.description);
    this.plan.set(s.tier);
    this.status.set(s.status);
    this.accent.set(s.accentColor);
    this.bannerUrl.set(s.bannerUrl);
    this.error.set('');
    this.ownerCreds.set(null);
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.ownerCreds.set(null);
  }

  async save(): Promise<void> {
    if (this.name().trim().length < 2) return this.error.set('Give the store a name.');
    const editing = this.editing();
    if (!editing && !/^\S+@\S+\.\S+$/.test(this.ownerEmail().trim())) return this.error.set('Enter the owner’s email.');
    this.busy.set(true);
    this.error.set('');
    const branding = {
      name: this.name().trim(),
      category: this.category().trim() || undefined,
      description: this.description().trim(),
      accentColor: this.accent(),
      bannerUrl: this.bannerUrl().trim(),
      tier: this.plan(),
    };
    try {
      if (editing) {
        const res = await this.api.updateStore(editing.id, { ...branding, ...(editing.isDemo ? {} : { status: this.status() }) });
        this.stores.update((list) => list.map((s) => (s.id === res.store.id ? res.store : s)));
        this.toast.success(res.message);
        this.closeForm();
      } else {
        const res = await this.api.createStore({ ...branding, ownerEmail: this.ownerEmail().trim(), ownerName: this.ownerName().trim() || undefined });
        this.stores.update((list) => [res.store, ...list]);
        this.toast.success(res.message);
        if (res.ownerCredentials) this.ownerCreds.set(res.ownerCredentials);
        else this.closeForm();
      }
    } catch (e) {
      this.error.set(errorMessage(e, 'Could not save the store.'));
    } finally {
      this.busy.set(false);
    }
  }

  async remove(s: Store): Promise<void> {
    this.busy.set(true);
    try {
      const res = await this.api.deleteStore(s.id);
      this.stores.update((list) => list.filter((x) => x.id !== s.id));
      this.toast.success(res.message);
      this.toDelete.set(null);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not delete the store.'));
    } finally {
      this.busy.set(false);
    }
  }
}

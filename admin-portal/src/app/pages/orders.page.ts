import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { AuthStore } from '../core/auth.store';
import { Order, OrderStatus, Store } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusBadgeComponent, TierBadgeComponent } from '../ui/badges';
import { MoneyPipe, TimeAgoPipe } from '../ui/format';
import { IconComponent } from '../ui/icon.component';
import { EmptyStateComponent, PageHeaderComponent } from '../ui/widgets';
import { OrderDrawerComponent } from './orders/order-drawer.component';

type Tab = 'all' | OrderStatus;

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'Pending', label: 'To pack' },
  { id: 'Packed', label: 'Packed' },
  { id: 'Out_for_Delivery', label: 'Out for delivery' },
  { id: 'Delivered', label: 'Delivered' },
  { id: 'Cancelled', label: 'Cancelled' },
];

@Component({
  selector: 'gp-orders-page',
  imports: [FormsModule, IconComponent, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, TierBadgeComponent, MoneyPipe, TimeAgoPipe, OrderDrawerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header
      title="Orders"
      [description]="auth.isSuperAdmin() ? 'Every order across the marketplace. Merchants pack; you dispatch and confirm delivery.' : 'Pack new orders to hand them to the platform logistics team.'"
    >
      @if (auth.isSuperAdmin()) {
        <select class="input !w-auto min-w-44" [ngModel]="storeId()" (ngModelChange)="storeId.set($event)" aria-label="Filter by store">
          <option value="">All stores</option>
          @for (s of stores(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
        </select>
      }
      <button class="btn-secondary" (click)="load()" [disabled]="loading()"><gp-icon name="refresh" [size]="16" [class.animate-spin]="loading()" /> Refresh</button>
    </gp-page-header>

    <div class="card overflow-hidden">
      <div class="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
        <div class="-mx-1 flex gap-1 overflow-x-auto px-1">
          @for (t of tabs; track t.id) {
            <button type="button" (click)="tab.set(t.id)"
              class="flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition"
              [class]="tab() === t.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'">
              {{ t.label }}
              <span class="rounded-full px-1.5 text-xs" [class]="tab() === t.id ? 'bg-white/20 dark:bg-slate-900/10' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'">{{ counts()[t.id] || 0 }}</span>
            </button>
          }
        </div>
        <div class="relative lg:w-72">
          <gp-icon name="search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input class="input pl-9" placeholder="Search order # or customer" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </div>
      </div>

      @if (loading() && !orders().length) {
        <div class="space-y-2 p-4">@for (i of [1, 2, 3, 4, 5]; track i) { <div class="skeleton h-14 rounded-xl"></div> }</div>
      } @else if (!filtered().length) {
        <gp-empty icon="bag" [title]="orders().length ? 'No orders match' : 'No orders yet'" [description]="orders().length ? 'Try another tab or search term.' : 'Orders placed in the shopper portal appear here instantly.'" />
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full min-w-[760px]">
            <thead>
              <tr>
                <th class="table-head">Order</th>
                <th class="table-head">Customer</th>
                @if (auth.isSuperAdmin()) { <th class="table-head">Store</th> }
                <th class="table-head">Items</th>
                <th class="table-head text-right">Total</th>
                <th class="table-head">Payment</th>
                <th class="table-head">Status</th>
                <th class="table-head"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              @for (o of filtered(); track o.id) {
                <tr class="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/40" (click)="openId.set(o.id)">
                  <td class="table-cell">
                    <p class="font-mono text-xs font-semibold text-slate-900 dark:text-white">{{ o.orderNumber }}</p>
                    <p class="text-xs text-slate-500">{{ o.createdAt | ago }}</p>
                  </td>
                  <td class="table-cell">
                    <p class="font-medium text-slate-900 dark:text-white">{{ o.customer.name }}</p>
                    <gp-tier [tier]="o.customer.tier" />
                  </td>
                  @if (auth.isSuperAdmin()) { <td class="table-cell text-slate-600 dark:text-slate-300">{{ o.storeName }}</td> }
                  <td class="table-cell">
                    <div class="flex -space-x-2">
                      @for (it of o.items.slice(0, 3); track it.productId) {
                        @if (it.imageUrl) { <img [src]="it.imageUrl" alt="" class="h-8 w-8 rounded-lg object-cover ring-2 ring-white dark:ring-slate-900" /> }
                      }
                      @if (o.items.length > 3) { <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold ring-2 ring-white dark:bg-slate-800 dark:ring-slate-900">+{{ o.items.length - 3 }}</span> }
                    </div>
                  </td>
                  <td class="table-cell text-right font-semibold tabular-nums text-slate-900 dark:text-white">{{ o.totalAmount | money }}</td>
                  <td class="table-cell"><gp-status [status]="o.paymentStatus" /></td>
                  <td class="table-cell"><gp-status [status]="o.status" /></td>
                  <td class="table-cell text-right">
                    @if (needsMe(o)) { <span class="chip bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">Action needed</span> }
                    <gp-icon name="chevron-right" class="ml-1 align-middle text-slate-300" />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>

    @if (openOrder(); as o) {
      <gp-order-drawer [order]="o" (close)="openId.set(null)" (updated)="replace($event)" />
    }
  `,
})
export class OrdersPage implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  /** Deep link from the dashboard: /orders?order=<id> */
  readonly order = input<string>();

  readonly tabs = TABS;
  readonly orders = signal<Order[]>([]);
  readonly stores = signal<Store[]>([]);
  readonly storeId = signal('');
  readonly tab = signal<Tab>('all');
  readonly query = signal('');
  readonly loading = signal(true);
  readonly openId = signal<string | null>(null);

  readonly scoped = computed(() => (this.storeId() ? this.orders().filter((o) => o.storeId === this.storeId()) : this.orders()));
  readonly counts = computed(() => {
    const c: Record<string, number> = { all: this.scoped().length };
    for (const o of this.scoped()) {
      const s = o.status === 'On the way' ? 'Out_for_Delivery' : o.status;
      c[s] = (c[s] ?? 0) + 1;
    }
    return c;
  });
  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.scoped().filter((o) => {
      const s = o.status === 'On the way' ? 'Out_for_Delivery' : o.status;
      if (this.tab() !== 'all' && s !== this.tab()) return false;
      if (!q) return true;
      return o.orderNumber.toLowerCase().includes(q) || o.customer.name?.toLowerCase().includes(q) || o.customer.email?.toLowerCase().includes(q);
    });
  });
  readonly openOrder = computed(() => this.orders().find((o) => o.id === this.openId()) ?? null);

  async ngOnInit(): Promise<void> {
    if (this.auth.isSuperAdmin()) this.api.stores().then((s) => this.stores.set(s)).catch(() => undefined);
    await this.load();
    if (this.order()) this.openId.set(this.order()!);
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.orders.set(await this.api.orders());
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not load orders.'));
    } finally {
      this.loading.set(false);
    }
  }

  needsMe(o: Order): boolean {
    if (this.auth.isSuperAdmin()) return o.status === 'Packed' || o.status === 'Out_for_Delivery' || o.status === 'On the way';
    return o.status === 'Pending';
  }

  replace(updated: Order): void {
    this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
  }
}

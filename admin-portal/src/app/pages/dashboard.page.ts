import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CLIENT_PORTAL_URL, errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { AuthStore } from '../core/auth.store';
import { Analytics, ORDER_STATUS_LABEL, OrderStatus, Store } from '../core/models';
import { StatusBadgeComponent } from '../ui/badges';
import { CompactMoneyPipe, MoneyPipe, TimeAgoPipe } from '../ui/format';
import { IconComponent } from '../ui/icon.component';
import { BarChartComponent, BreakdownComponent, EmptyStateComponent, StatCardComponent } from '../ui/widgets';

const STATUS_COLORS: Record<string, string> = {
  Pending: 'bg-amber-400',
  Packed: 'bg-sky-500',
  Out_for_Delivery: 'bg-violet-500',
  Delivered: 'bg-emerald-500',
  Cancelled: 'bg-rose-400',
};
const TIER_COLORS: Record<string, string> = { BRONZE: 'bg-orange-400', SILVER: 'bg-slate-400', GOLD: 'bg-amber-400', VIP_BLACK: 'bg-slate-900 dark:bg-amber-200' };
const TIER_NAMES: Record<string, string> = { BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold', VIP_BLACK: 'VIP Black' };

@Component({
  selector: 'gp-dashboard-page',
  imports: [FormsModule, RouterLink, IconComponent, StatCardComponent, BarChartComponent, BreakdownComponent, EmptyStateComponent, StatusBadgeComponent, MoneyPipe, CompactMoneyPipe, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.isStoreOwner() && !auth.user()?.assignedStoreId) {
      <div class="card mx-auto max-w-xl">
        <gp-empty icon="store" title="Your store is being set up" description="Your merchant account is ready. A platform admin now needs to create your storefront and link it to this email — once they do, products, customers and orders will appear here.">
          <p class="text-xs text-slate-400">Signed in as {{ auth.user()?.email }}</p>
        </gp-empty>
      </div>
    } @else {
      <!-- Greeting -->
      <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-sm text-slate-500 dark:text-slate-400">{{ greeting() }}, {{ firstName() }} 👋</p>
          <h1 class="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {{ auth.isSuperAdmin() ? (selectedStore()?.name || 'Platform overview') : (stores()[0]?.name || 'Your store') }}
          </h1>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">Last 14 days of activity · figures exclude cancelled orders</p>
        </div>
        <div class="flex items-center gap-2">
          @if (auth.isSuperAdmin()) {
            <select class="input !w-auto min-w-48" [ngModel]="storeId()" (ngModelChange)="selectStore($event)" aria-label="Filter by store">
              <option value="">All stores</option>
              @for (s of stores(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          }
          <button type="button" class="btn-secondary" (click)="load()" [disabled]="loading()" aria-label="Refresh">
            <gp-icon name="refresh" [size]="16" [class.animate-spin]="loading()" />
          </button>
        </div>
      </div>

      @if (error()) {
        <div class="card mb-6 flex items-center gap-3 p-4 text-sm text-rose-600"><gp-icon name="alert" /> {{ error() }}</div>
      }

      @if (data(); as d) {
        <!-- KPIs -->
        <div class="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <gp-stat label="Revenue" [value]="d.kpis.revenue | compactMoney" icon="rupee" hint="Paid & pending, incl. GST" tone="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300" />
          <gp-stat label="Orders" [value]="d.kpis.orders" icon="bag" [hint]="'Avg. ' + (d.kpis.averageOrderValue | money) + ' per order'" />
          <gp-stat label="Customers" [value]="d.kpis.customers" icon="users" hint="Invited shoppers with access" tone="bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300" />
          @if (auth.isSuperAdmin() && !storeId()) {
            <gp-stat label="Active stores" [value]="d.kpis.activeStores" icon="store" [hint]="d.kpis.activeProducts + ' live products'" tone="bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300" />
          } @else {
            <gp-stat label="Live products" [value]="d.kpis.activeProducts" icon="package" [hint]="d.kpis.lowStockProducts + ' running low'" tone="bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300" />
          }
        </div>

        <!-- Action items -->
        <div class="mt-4 grid gap-3 md:grid-cols-3">
          @for (a of actions(); track a.label) {
            <a [routerLink]="a.link" class="card group flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
              <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-bold" [class]="a.count > 0 ? a.tone : 'bg-slate-100 text-slate-400 dark:bg-slate-800'">{{ a.count }}</span>
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-semibold text-slate-900 dark:text-white">{{ a.label }}</span>
                <span class="block truncate text-xs text-slate-500 dark:text-slate-400">{{ a.count > 0 ? a.hint : 'All caught up' }}</span>
              </span>
              <gp-icon name="chevron-right" class="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
            </a>
          }
        </div>

        <!-- Charts -->
        <div class="mt-6 grid gap-6 lg:grid-cols-3">
          <div class="card p-6 lg:col-span-2">
            <div class="mb-6 flex items-center justify-between">
              <div>
                <h2 class="font-semibold text-slate-900 dark:text-white">Revenue</h2>
                <p class="text-xs text-slate-500 dark:text-slate-400">Daily, last 14 days</p>
              </div>
              <p class="text-xl font-bold text-slate-900 dark:text-white">{{ fortnightRevenue() | money }}</p>
            </div>
            <gp-bar-chart [data]="d.revenueByDay" />
          </div>
          <div class="card p-6">
            <h2 class="font-semibold text-slate-900 dark:text-white">Order pipeline</h2>
            <p class="mb-6 text-xs text-slate-500 dark:text-slate-400">Where every order currently sits</p>
            <gp-breakdown [items]="statusItems()" />
            <h2 class="mt-8 font-semibold text-slate-900 dark:text-white">Customer tiers</h2>
            <p class="mb-4 text-xs text-slate-500 dark:text-slate-400">Loyalty mix of invited shoppers</p>
            <gp-breakdown [items]="tierItems()" />
          </div>
        </div>

        <div class="mt-6 grid gap-6 lg:grid-cols-2">
          <div class="card overflow-hidden">
            <div class="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <h2 class="font-semibold text-slate-900 dark:text-white">Top products</h2>
              <a routerLink="/products" class="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">Manage →</a>
            </div>
            @if (d.topProducts.length) {
              <ul class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (p of d.topProducts; track p.productId; let i = $index) {
                  <li class="flex items-center gap-4 px-6 py-3">
                    <span class="w-4 text-xs font-bold text-slate-400">{{ i + 1 }}</span>
                    <img [src]="p.imageUrl" alt="" class="h-11 w-11 rounded-xl bg-slate-100 object-cover dark:bg-slate-800" loading="lazy" />
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-sm font-medium text-slate-900 dark:text-white">{{ p.name }}</p>
                      <p class="text-xs text-slate-500 dark:text-slate-400">{{ p.quantity }} sold</p>
                    </div>
                    <p class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ p.revenue | compactMoney }}</p>
                  </li>
                }
              </ul>
            } @else {
              <gp-empty icon="package" title="No sales yet" description="Best sellers will appear here once orders come in." />
            }
          </div>

          <div class="card overflow-hidden">
            <div class="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <h2 class="font-semibold text-slate-900 dark:text-white">Recent orders</h2>
              <a routerLink="/orders" class="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">View all →</a>
            </div>
            @if (d.recentOrders.length) {
              <ul class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (o of d.recentOrders; track o.id) {
                  <li>
                    <a [routerLink]="'/orders'" [queryParams]="{ order: o.id }" class="flex items-center gap-4 px-6 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-medium text-slate-900 dark:text-white">{{ o.customerName }}</p>
                        <p class="truncate text-xs text-slate-500 dark:text-slate-400">
                          <span class="font-mono">{{ o.orderNumber }}</span>
                          @if (auth.isSuperAdmin()) { · {{ o.storeName }} } · {{ o.createdAt | ago }}
                        </p>
                      </div>
                      <gp-status [status]="o.status" />
                      <p class="w-20 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ o.totalAmount | compactMoney }}</p>
                    </a>
                  </li>
                }
              </ul>
            } @else {
              <gp-empty icon="bag" title="No orders yet" description="Invite customers and share the shopper portal to get your first order.">
                <a [href]="clientPortalUrl" target="_blank" rel="noopener" class="btn-secondary btn-sm">Open shopper portal</a>
              </gp-empty>
            }
          </div>
        </div>
      } @else if (loading()) {
        <div class="grid grid-cols-2 gap-4 xl:grid-cols-4">
          @for (i of [1, 2, 3, 4]; track i) { <div class="skeleton h-32 rounded-2xl"></div> }
        </div>
        <div class="mt-6 grid gap-6 lg:grid-cols-3">
          <div class="skeleton h-80 rounded-2xl lg:col-span-2"></div>
          <div class="skeleton h-80 rounded-2xl"></div>
        </div>
      }
    }
  `,
})
export class DashboardPage implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);

  readonly clientPortalUrl = CLIENT_PORTAL_URL;
  readonly data = signal<Analytics | null>(null);
  readonly stores = signal<Store[]>([]);
  readonly storeId = signal('');
  readonly loading = signal(true);
  readonly error = signal('');

  readonly selectedStore = computed(() => this.stores().find((s) => s.id === this.storeId()) ?? null);
  readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? '');
  readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });
  readonly fortnightRevenue = computed(() => (this.data()?.revenueByDay ?? []).reduce((s, d) => s + d.revenue, 0));

  readonly statusItems = computed(() => {
    const b = this.data()?.statusBreakdown ?? {};
    return (['Pending', 'Packed', 'Out_for_Delivery', 'Delivered', 'Cancelled'] as OrderStatus[]).map((s) => ({
      label: ORDER_STATUS_LABEL[s],
      value: b[s] ?? 0,
      color: STATUS_COLORS[s],
    }));
  });
  readonly tierItems = computed(() => {
    const b = this.data()?.tierBreakdown ?? {};
    return Object.keys(TIER_NAMES).map((t) => ({ label: TIER_NAMES[t], value: b[t as keyof typeof b] ?? 0, color: TIER_COLORS[t] }));
  });

  readonly actions = computed(() => {
    const k = this.data()?.kpis;
    if (!k) return [];
    const admin = this.auth.isSuperAdmin();
    return [
      admin
        ? { label: 'Ready to dispatch', hint: 'Packed orders waiting for a courier', count: k.awaitingDispatch, link: '/logistics', tone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300' }
        : { label: 'Orders to pack', hint: 'New orders waiting for you', count: k.pendingOrders, link: '/orders', tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300' },
      admin
        ? { label: 'Awaiting packing', hint: 'Pending at merchant stores', count: k.pendingOrders, link: '/orders', tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300' }
        : { label: 'With the courier', hint: 'Packed & handed to logistics', count: k.awaitingDispatch, link: '/orders', tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300' },
      { label: 'Low stock', hint: 'Products at or below their threshold', count: k.lowStockProducts, link: '/products', tone: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300' },
    ];
  });

  async ngOnInit(): Promise<void> {
    if (this.auth.isStoreOwner() && !this.auth.user()?.assignedStoreId) return;
    this.api.stores().then((s) => this.stores.set(s)).catch(() => undefined);
    await this.load();
  }

  selectStore(id: string): void {
    this.storeId.set(id);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.data.set(await this.api.analytics(this.storeId() || undefined));
    } catch (e) {
      this.error.set(errorMessage(e, 'Could not load analytics.'));
    } finally {
      this.loading.set(false);
    }
  }
}

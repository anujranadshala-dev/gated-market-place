import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { Order } from '../core/models';
import { ToastService } from '../core/toast.service';
import { TierBadgeComponent } from '../ui/badges';
import { MoneyPipe, TimeAgoPipe } from '../ui/format';
import { IconComponent, IconName } from '../ui/icon.component';
import { PageHeaderComponent } from '../ui/widgets';
import { OrderDrawerComponent } from './orders/order-drawer.component';

interface Column {
  id: string;
  title: string;
  hint: string;
  icon: IconName;
  accent: string;
  match: (o: Order) => boolean;
}

const COLUMNS: Column[] = [
  { id: 'pending', title: 'At the merchant', hint: 'Waiting to be packed', icon: 'clock', accent: 'bg-amber-400', match: (o) => o.status === 'Pending' },
  { id: 'packed', title: 'Ready to dispatch', hint: 'Assign a courier', icon: 'package', accent: 'bg-sky-500', match: (o) => o.status === 'Packed' },
  { id: 'transit', title: 'Out for delivery', hint: 'Confirm hand-over', icon: 'truck', accent: 'bg-violet-500', match: (o) => o.status === 'Out_for_Delivery' || o.status === 'On the way' },
  { id: 'done', title: 'Delivered', hint: 'Last 7 days', icon: 'check-circle', accent: 'bg-emerald-500', match: (o) => o.status === 'Delivered' && Date.now() - new Date(o.updatedAt).getTime() < 7 * 86400000 },
];

@Component({
  selector: 'gp-logistics-page',
  imports: [IconComponent, PageHeaderComponent, TierBadgeComponent, MoneyPipe, TimeAgoPipe, OrderDrawerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header eyebrow="Platform operations" title="Logistics board" description="Packed orders from every store land here. Dispatch them with a carrier, then confirm delivery.">
      <button class="btn-secondary" (click)="load()" [disabled]="loading()"><gp-icon name="refresh" [size]="16" [class.animate-spin]="loading()" /> Refresh</button>
    </gp-page-header>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      @for (col of board(); track col.id) {
        <section class="flex min-h-[18rem] flex-col rounded-2xl bg-slate-100/70 p-3 dark:bg-slate-900/60">
          <header class="mb-3 flex items-center gap-2 px-1">
            <span class="h-2 w-2 rounded-full" [class]="col.accent"></span>
            <h2 class="whitespace-nowrap text-sm font-semibold text-slate-900 dark:text-white">{{ col.title }}</h2>
            <span class="rounded-full bg-white px-2 text-xs font-semibold text-slate-500 dark:bg-slate-800">{{ col.orders.length }}</span>
            <span class="ml-auto hidden truncate text-[11px] text-slate-400 2xl:inline">{{ col.hint }}</span>
          </header>
          <div class="flex flex-1 flex-col gap-2">
            @for (o of col.orders; track o.id) {
              <button type="button" (click)="openId.set(o.id)" class="rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-500/50">
                <div class="flex items-center justify-between">
                  <span class="font-mono text-[11px] font-semibold text-slate-500">{{ o.orderNumber }}</span>
                  <span class="text-[11px] text-slate-400">{{ o.updatedAt | ago }}</span>
                </div>
                <p class="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">{{ o.customer.name }}</p>
                <p class="text-xs text-slate-500 dark:text-slate-400">{{ o.storeName }} · {{ o.shippingAddress.city }}</p>
                <div class="mt-2 flex items-center justify-between">
                  <gp-tier [tier]="o.customer.tier" />
                  <span class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ o.totalAmount | money }}</span>
                </div>
                @if (o.logistics.trackingNumber) {
                  <p class="mt-2 flex items-center gap-1.5 truncate rounded-lg bg-violet-50 px-2 py-1 text-[11px] text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                    <gp-icon name="truck" [size]="12" /> {{ o.logistics.carrierName }} · {{ o.logistics.trackingNumber }}
                  </p>
                }
              </button>
            } @empty {
              <div class="flex flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 dark:border-slate-800">
                <gp-icon [name]="col.icon" [size]="22" class="mb-2" /> Nothing here
              </div>
            }
          </div>
        </section>
      }
    </div>

    @if (openOrder(); as o) {
      <gp-order-drawer [order]="o" (close)="openId.set(null)" (updated)="replace($event)" />
    }
  `,
})
export class LogisticsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly orders = signal<Order[]>([]);
  readonly loading = signal(true);
  readonly openId = signal<string | null>(null);
  readonly openOrder = computed(() => this.orders().find((o) => o.id === this.openId()) ?? null);
  readonly board = computed(() => COLUMNS.map((c) => ({ ...c, orders: this.orders().filter(c.match) })));

  async ngOnInit(): Promise<void> {
    await this.load();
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

  replace(updated: Order): void {
    this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../../core/api';
import { ApiService } from '../../core/api.service';
import { AuthStore } from '../../core/auth.store';
import { Order, ORDER_STATUS_LABEL, OrderStatus } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { StatusBadgeComponent, TierBadgeComponent } from '../../ui/badges';
import { DatePipe2, MoneyPipe } from '../../ui/format';
import { IconComponent } from '../../ui/icon.component';
import { CopyValueComponent, SpinnerComponent } from '../../ui/widgets';

export const CARRIERS = ['Delhivery', 'Blue Dart', 'DTDC', 'Ekart Logistics', 'India Post', 'Shadowfax'];

const PIPELINE: OrderStatus[] = ['Pending', 'Packed', 'Out_for_Delivery', 'Delivered'];
const PAYMENT_LABEL: Record<string, string> = { CARD: 'Card', UPI: 'UPI', CASH_ON_DELIVERY: 'Cash on delivery', RAZORPAY: 'Online · Razorpay' };

type Mode = 'view' | 'dispatch' | 'cancel';

/** Slide-over with full order details and the role-appropriate next actions. */
@Component({
  selector: 'gp-order-drawer',
  imports: [FormsModule, IconComponent, StatusBadgeComponent, TierBadgeComponent, MoneyPipe, DatePipe2, CopyValueComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close.emit()' },
  template: `
    <div class="fixed inset-0 z-50 flex justify-end">
      <div class="absolute inset-0 bg-slate-950/40 backdrop-blur-sm animate-fade-in" (click)="close.emit()"></div>
      <aside class="relative flex h-full w-full max-w-xl flex-col bg-white shadow-2xl animate-slide-in-right dark:bg-slate-900" role="dialog" aria-modal="true" [attr.aria-label]="'Order ' + order().orderNumber">
        <!-- Header -->
        <div class="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5 dark:border-slate-800">
          <div>
            <p class="font-mono text-xs text-slate-500 dark:text-slate-400">{{ order().orderNumber }}</p>
            <h2 class="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">{{ order().totalAmount | money: true }}</h2>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <gp-status [status]="order().status" />
              <gp-status [status]="order().paymentStatus" />
              <span class="text-xs text-slate-500 dark:text-slate-400">{{ order().createdAt | date2: true }}</span>
            </div>
          </div>
          <button type="button" class="btn-ghost h-9 w-9 !p-0" (click)="close.emit()" aria-label="Close"><gp-icon name="x" /></button>
        </div>

        <div class="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          <!-- Progress -->
          @if (order().status !== 'Cancelled') {
            <ol class="flex items-center">
              @for (step of pipeline; track step; let i = $index; let last = $last) {
                <li class="flex flex-1 items-center" [class.flex-none]="last">
                  <div class="flex flex-col items-center gap-1.5">
                    <span class="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition"
                      [class]="i <= stepIndex() ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30' : 'bg-slate-100 text-slate-400 dark:bg-slate-800'">
                      @if (i < stepIndex() || (i === stepIndex() && order().status === 'Delivered')) { <gp-icon name="check" [size]="14" [stroke]="3" /> } @else { {{ i + 1 }} }
                    </span>
                    <span class="whitespace-nowrap text-[11px] font-medium" [class]="i <= stepIndex() ? 'text-slate-900 dark:text-white' : 'text-slate-400'">{{ label(step) }}</span>
                  </div>
                  @if (!last) {
                    <span class="mx-2 mb-5 h-0.5 flex-1 rounded" [class]="i < stepIndex() ? 'bg-brand-600' : 'bg-slate-200 dark:bg-slate-700'"></span>
                  }
                </li>
              }
            </ol>
          } @else {
            <div class="flex items-center gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              <gp-icon name="ban" /> This order was cancelled. Stock was returned to inventory{{ order().paymentStatus === 'REFUNDED' ? ' and the payment refunded' : '' }}.
            </div>
          }

          <!-- Next action -->
          @if (mode() === 'view' && actions().length) {
            <div class="rounded-2xl border border-brand-100 bg-brand-50/60 p-4 dark:border-brand-500/20 dark:bg-brand-500/5">
              <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ nextStepTitle() }}</p>
              <p class="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{{ nextStepHint() }}</p>
              <div class="mt-3 flex flex-wrap gap-2">
                @for (a of actions(); track a) {
                  @switch (a) {
                    @case ('Packed') { <button class="btn-primary btn-sm" (click)="run('Packed')" [disabled]="busy()"><gp-icon name="package" [size]="15" /> Mark as packed</button> }
                    @case ('Out_for_Delivery') { <button class="btn-primary btn-sm" (click)="startDispatch()" [disabled]="busy()"><gp-icon name="truck" [size]="15" /> Dispatch order</button> }
                    @case ('Delivered') { <button class="btn-success btn-sm" (click)="run('Delivered')" [disabled]="busy()"><gp-icon name="check-circle" [size]="15" /> Confirm delivery</button> }
                    @case ('Cancelled') { <button class="btn-secondary btn-sm !text-rose-600" (click)="mode.set('cancel')" [disabled]="busy()"><gp-icon name="ban" [size]="15" /> Cancel order</button> }
                  }
                }
                @if (busy()) { <gp-spinner class="self-center text-brand-600" /> }
              </div>
            </div>
          } @else if (mode() === 'view' && waitingOn()) {
            <div class="flex items-center gap-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
              <gp-icon name="clock" class="text-slate-400" /> {{ waitingOn() }}
            </div>
          }

          @if (mode() === 'dispatch') {
            <form class="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700" (ngSubmit)="dispatch()">
              <p class="text-sm font-semibold text-slate-900 dark:text-white">Hand over to a courier</p>
              <div class="grid gap-3 sm:grid-cols-2">
                <div>
                  <label class="label" for="carrier">Carrier</label>
                  <select id="carrier" name="carrier" class="input" [(ngModel)]="carrier">
                    @for (c of carriers; track c) { <option [value]="c">{{ c }}</option> }
                  </select>
                </div>
                <div>
                  <label class="label" for="tracking">Tracking number</label>
                  <input id="tracking" name="tracking" class="input font-mono" [(ngModel)]="tracking" />
                </div>
                <div>
                  <label class="label" for="driver">Driver name <span class="text-slate-400">(optional)</span></label>
                  <input id="driver" name="driver" class="input" [(ngModel)]="driverName" />
                </div>
                <div>
                  <label class="label" for="phone">Driver phone <span class="text-slate-400">(optional)</span></label>
                  <input id="phone" name="phone" class="input" [(ngModel)]="driverPhone" />
                </div>
                <div class="sm:col-span-2">
                  <label class="label" for="eta">Estimated delivery</label>
                  <input id="eta" name="eta" type="date" class="input" [(ngModel)]="eta" />
                </div>
              </div>
              <div class="flex justify-end gap-2 pt-1">
                <button type="button" class="btn-ghost btn-sm" (click)="mode.set('view')">Back</button>
                <button type="submit" class="btn-primary btn-sm" [disabled]="busy()">@if (busy()) { <gp-spinner /> } Dispatch</button>
              </div>
            </form>
          }

          @if (mode() === 'cancel') {
            <form class="space-y-3 rounded-2xl border border-rose-200 p-4 dark:border-rose-900" (ngSubmit)="run('Cancelled', cancelReason())">
              <p class="text-sm font-semibold text-slate-900 dark:text-white">Cancel this order?</p>
              <p class="text-xs text-slate-500 dark:text-slate-400">Items go back into stock, the customer's lifetime spend is reduced, and paid orders are marked refunded.</p>
              <input name="reason" class="input" placeholder="Reason (shown to the customer)" [(ngModel)]="cancelReason" />
              <div class="flex justify-end gap-2">
                <button type="button" class="btn-ghost btn-sm" (click)="mode.set('view')">Keep order</button>
                <button type="submit" class="btn-danger btn-sm" [disabled]="busy()">@if (busy()) { <gp-spinner /> } Cancel order</button>
              </div>
            </form>
          }

          <!-- Customer -->
          <section class="grid gap-4 sm:grid-cols-2">
            <div class="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
              <p class="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Customer</p>
              <p class="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">{{ order().customer.name }} <gp-tier [tier]="order().customer.tier" /></p>
              <p class="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">{{ order().customer.email }}</p>
              @if (auth.isSuperAdmin()) { <p class="mt-2 text-xs text-slate-500">Store: <b class="text-slate-700 dark:text-slate-300">{{ order().storeName }}</b></p> }
            </div>
            <div class="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
              <p class="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400"><gp-icon name="pin" [size]="12" /> Ship to</p>
              @let a = order().shippingAddress;
              <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ a.recipientName }}</p>
              <p class="text-sm leading-snug text-slate-500 dark:text-slate-400">{{ a.street }}@if (a.suite) {, {{ a.suite }}}<br />{{ a.city }}, {{ a.state }} {{ a.postalCode }}</p>
              @if (a.phone) { <p class="mt-1 text-xs text-slate-500">{{ a.phone }}</p> }
            </div>
          </section>

          <!-- Logistics -->
          @if (order().logistics.trackingNumber) {
            <section class="rounded-2xl border border-violet-200 p-4 dark:border-violet-500/30">
              <p class="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-500"><gp-icon name="truck" [size]="13" /> Shipment</p>
              <div class="grid grid-cols-2 gap-3 text-sm">
                <div><p class="text-xs text-slate-400">Carrier</p><p class="font-medium text-slate-900 dark:text-white">{{ order().logistics.carrierName }}</p></div>
                <div><p class="text-xs text-slate-400">Tracking</p><gp-copy [value]="order().logistics.trackingNumber!" /></div>
                @if (order().logistics.driverName) { <div><p class="text-xs text-slate-400">Driver</p><p class="font-medium text-slate-900 dark:text-white">{{ order().logistics.driverName }} {{ order().logistics.driverPhone ? '· ' + order().logistics.driverPhone : '' }}</p></div> }
                <div><p class="text-xs text-slate-400">{{ order().logistics.deliveredAt ? 'Delivered' : 'ETA' }}</p><p class="font-medium text-slate-900 dark:text-white">{{ (order().logistics.deliveredAt || order().logistics.estimatedDeliveryDate) | date2 }}</p></div>
              </div>
            </section>
          }

          <!-- Items -->
          <section>
            <p class="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Items ({{ order().items.length }})</p>
            <ul class="divide-y divide-slate-100 rounded-2xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
              @for (item of order().items; track item.productId) {
                <li class="flex items-center gap-3 p-3">
                  @if (item.imageUrl) { <img [src]="item.imageUrl" alt="" class="h-12 w-12 rounded-xl object-cover" /> }
                  @else { <span class="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800"><gp-icon name="package" /></span> }
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-medium text-slate-900 dark:text-white">{{ item.productName }}
                      @if (item.isGatedExclusive) { <gp-icon name="lock" [size]="12" class="ml-1 text-amber-500" /> }
                    </p>
                    <p class="text-xs text-slate-500 dark:text-slate-400"><span class="font-mono">{{ item.sku }}</span> · {{ item.quantity }} × {{ item.unitPrice | money }}</p>
                  </div>
                  <p class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ item.totalPrice | money }}</p>
                </li>
              }
            </ul>
            <dl class="mt-4 space-y-1.5 text-sm">
              <div class="flex justify-between text-slate-500 dark:text-slate-400"><dt>Subtotal</dt><dd class="tabular-nums">{{ order().subtotal | money: true }}</dd></div>
              @if (order().discountAmount > 0) {
                <div class="flex justify-between text-emerald-600"><dt>Tier discount ({{ order().discountPercent }}%)</dt><dd class="tabular-nums">− {{ order().discountAmount | money: true }}</dd></div>
              }
              <div class="flex justify-between text-slate-500 dark:text-slate-400"><dt>GST (18%)</dt><dd class="tabular-nums">{{ order().taxAmount | money: true }}</dd></div>
              <div class="flex justify-between text-slate-500 dark:text-slate-400"><dt>Shipping</dt><dd class="tabular-nums">{{ order().shippingFee ? (order().shippingFee | money: true) : 'Free' }}</dd></div>
              <div class="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900 dark:border-slate-800 dark:text-white"><dt>Total</dt><dd class="tabular-nums">{{ order().totalAmount | money: true }}</dd></div>
              <div class="flex justify-between text-xs text-slate-400"><dt>Payment</dt><dd>{{ paymentLabel() }}</dd></div>
              @if (order().payment; as p) {
                @if (p.razorpayPaymentId) {
                  <div class="flex justify-between gap-3 text-xs text-slate-400"><dt>Payment ID{{ p.testMode ? ' (test)' : '' }}</dt><dd class="truncate font-mono">{{ p.razorpayPaymentId }}</dd></div>
                }
                @if (p.refundId) {
                  <div class="flex justify-between gap-3 text-xs text-slate-400"><dt>Refund ID</dt><dd class="truncate font-mono">{{ p.refundId }}</dd></div>
                }
                @if (p.failureReason) {
                  <div class="flex justify-between gap-3 text-xs text-slate-400"><dt>Not paid</dt><dd class="text-right">{{ p.failureReason }}</dd></div>
                }
              }
            </dl>
            @if (order().notes) {
              <p class="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"><b>Customer note:</b> {{ order().notes }}</p>
            }
          </section>

          <!-- Timeline -->
          <section>
            <p class="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Activity</p>
            <ol class="relative space-y-4 border-l border-slate-200 pl-5 dark:border-slate-700">
              @for (h of history(); track $index) {
                <li class="relative">
                  <span class="absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-slate-900" [class]="h.status === 'Cancelled' ? 'bg-rose-500' : 'bg-brand-500'"></span>
                  <p class="text-sm font-medium text-slate-900 dark:text-white">{{ label(h.status) }}</p>
                  <p class="text-xs text-slate-500 dark:text-slate-400">{{ h.at | date2: true }}{{ h.note ? ' · ' + h.note : '' }}</p>
                </li>
              }
            </ol>
          </section>
        </div>
      </aside>
    </div>
  `,
})
export class OrderDrawerComponent {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly order = input.required<Order>();
  readonly close = output<void>();
  readonly updated = output<Order>();

  readonly pipeline = PIPELINE;
  readonly carriers = CARRIERS;
  readonly mode = signal<Mode>('view');
  readonly busy = signal(false);

  readonly carrier = signal(CARRIERS[0]);
  readonly tracking = signal('');
  readonly driverName = signal('');
  readonly driverPhone = signal('');
  readonly eta = signal('');
  readonly cancelReason = signal('');

  readonly stepIndex = computed(() => {
    const s = this.order().status === 'On the way' ? 'Out_for_Delivery' : this.order().status;
    return PIPELINE.indexOf(s);
  });
  readonly history = computed(() => [...this.order().statusHistory].reverse());
  readonly paymentLabel = computed(() => PAYMENT_LABEL[this.order().paymentMethod] ?? this.order().paymentMethod);

  /** Mirrors the backend's role-based transition table. */
  /** Online orders cannot be packed until Razorpay confirms the payment. */
  readonly awaitingPayment = computed(() => this.order().paymentMethod === 'RAZORPAY' && this.order().paymentStatus === 'PENDING');

  readonly actions = computed<OrderStatus[]>(() => {
    const s = this.order().status;
    if (s === 'Pending' && this.awaitingPayment()) return ['Cancelled'];
    if (this.auth.isSuperAdmin()) {
      if (s === 'Pending') return ['Packed', 'Cancelled'];
      if (s === 'Packed') return ['Out_for_Delivery', 'Cancelled'];
      if (s === 'Out_for_Delivery' || s === 'On the way') return ['Delivered'];
      return [];
    }
    return s === 'Pending' ? ['Packed', 'Cancelled'] : [];
  });

  readonly nextStepTitle = computed(() => {
    switch (this.order().status) {
      case 'Pending':
        return this.awaitingPayment() ? 'Waiting for the online payment' : 'Next step: pack the order';
      case 'Packed':
        return 'Next step: dispatch with a courier';
      default:
        return 'Next step: confirm delivery';
    }
  });
  readonly nextStepHint = computed(() => {
    switch (this.order().status) {
      case 'Pending':
        return this.awaitingPayment()
          ? 'The shopper is paying with Razorpay. You can pack it as soon as the payment is confirmed — unpaid checkouts expire after 30 minutes.'
          : 'Pick the items, pack them and mark the order packed — it then moves to the platform logistics queue.';
      case 'Packed':
        return 'Assign a carrier and tracking number. The customer sees the tracking details immediately.';
      default:
        return 'Once the courier confirms hand-over, mark it delivered. Cash-on-delivery orders are marked paid.';
    }
  });
  readonly waitingOn = computed(() => {
    const s = this.order().status;
    if (s === 'Packed') return 'Packed and waiting for the platform logistics team to dispatch it.';
    if (s === 'Out_for_Delivery' || s === 'On the way') return 'Out with the courier. The platform team confirms delivery.';
    return '';
  });

  label(status: OrderStatus): string {
    return ORDER_STATUS_LABEL[status] ?? status;
  }

  startDispatch(): void {
    const eta = new Date(Date.now() + 2 * 86400000);
    this.tracking.set(`${this.carrier().slice(0, 3).toUpperCase()}${Math.floor(1e9 + Math.random() * 9e9)}`);
    this.eta.set(eta.toISOString().slice(0, 10));
    this.mode.set('dispatch');
  }

  async dispatch(): Promise<void> {
    if (this.tracking().trim().length < 3) {
      this.toast.error('Enter a tracking number.');
      return;
    }
    await this.run('Out_for_Delivery', undefined, {
      carrierName: this.carrier(),
      trackingNumber: this.tracking().trim(),
      driverName: this.driverName().trim() || undefined,
      driverPhone: this.driverPhone().trim() || undefined,
      estimatedDeliveryDate: this.eta() || undefined,
    });
  }

  async run(
    status: 'Packed' | 'Out_for_Delivery' | 'Delivered' | 'Cancelled',
    note?: string,
    logistics?: NonNullable<Parameters<ApiService['setOrderStatus']>[2]>['logistics'],
  ): Promise<void> {
    this.busy.set(true);
    try {
      const res = await this.api.setOrderStatus(this.order().id, status, { note: note?.trim() || undefined, logistics });
      this.toast.success(res.message);
      this.mode.set('view');
      this.cancelReason.set('');
      this.updated.emit(res.order);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not update the order.'));
    } finally {
      this.busy.set(false);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CustomerTier, ORDER_STATUS_LABEL, OrderStatus, ProductTier, TIER_LABEL } from '../core/models';
import { IconComponent } from './icon.component';

const STATUS_STYLES: Record<string, { cls: string; dot: string; label?: string }> = {
  ACTIVE: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300', dot: 'bg-emerald-500', label: 'Active' },
  Active: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300', dot: 'bg-emerald-500' },
  Delivered: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300', dot: 'bg-emerald-500' },
  PAID: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300', dot: 'bg-emerald-500', label: 'Paid' },
  Pending: { cls: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300', dot: 'bg-amber-500 animate-pulse' },
  PENDING: { cls: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300', dot: 'bg-amber-500', label: 'Unpaid' },
  'Pending First Login': { cls: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300', dot: 'bg-amber-500', label: 'Invited' },
  PENDING_APPROVAL: { cls: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300', dot: 'bg-amber-500', label: 'Pending approval' },
  DRAFT: { cls: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300', dot: 'bg-slate-400', label: 'Draft' },
  ARCHIVED: { cls: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300', dot: 'bg-slate-400', label: 'Archived' },
  OUT_OF_STOCK: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300', dot: 'bg-rose-500', label: 'Out of stock' },
  Packed: { cls: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300', dot: 'bg-sky-500' },
  Out_for_Delivery: { cls: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300', dot: 'bg-violet-500 animate-pulse' },
  'On the way': { cls: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300', dot: 'bg-violet-500' },
  Cancelled: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300', dot: 'bg-rose-500' },
  Revoked: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300', dot: 'bg-rose-500' },
  SUSPENDED: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300', dot: 'bg-rose-500', label: 'Suspended' },
  REFUNDED: { cls: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300', dot: 'bg-slate-400', label: 'Refunded' },
  FAILED: { cls: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300', dot: 'bg-rose-500', label: 'Not paid' },
};

@Component({
  selector: 'gp-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip ring-1 ring-inset whitespace-nowrap" [class]="style().cls"><span class="h-1.5 w-1.5 rounded-full" [class]="style().dot"></span>{{ label() }}</span>`,
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();
  readonly style = computed(() => STATUS_STYLES[this.status()] ?? STATUS_STYLES['DRAFT']);
  readonly label = computed(
    () => this.style().label ?? ORDER_STATUS_LABEL[this.status() as OrderStatus] ?? this.status().replace(/_/g, ' '),
  );
}

const TIER_STYLES: Record<string, string> = {
  PUBLIC_MEMBER: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300',
  BRONZE: 'bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-500/10 dark:text-orange-300',
  SILVER: 'bg-slate-100 text-slate-700 ring-slate-400/40 dark:bg-slate-400/10 dark:text-slate-200',
  GOLD: 'bg-amber-50 text-amber-700 ring-amber-500/30 dark:bg-amber-400/10 dark:text-amber-300',
  VIP_BLACK: 'bg-slate-900 text-amber-300 ring-amber-400/40 dark:bg-black dark:text-amber-300',
};

@Component({
  selector: 'gp-tier',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip ring-1 ring-inset whitespace-nowrap" [class]="cls()">
    @if (tier() === 'VIP_BLACK') { <gp-icon name="crown" [size]="11" /> }
    @if (tier() !== 'PUBLIC_MEMBER' && locked()) { <gp-icon name="lock" [size]="11" /> }
    {{ label() }}
  </span>`,
})
export class TierBadgeComponent {
  readonly tier = input.required<CustomerTier | ProductTier>();
  /** Show a lock icon (used for product gating). */
  readonly locked = input(false);
  readonly cls = computed(() => TIER_STYLES[this.tier()] ?? TIER_STYLES['PUBLIC_MEMBER']);
  readonly label = computed(() => TIER_LABEL[this.tier()] ?? this.tier());
}

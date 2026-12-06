import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { formatCompactMoney } from './format';
import { IconComponent, IconName } from './icon.component';

@Component({
  selector: 'gp-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        @if (eyebrow()) {
          <p class="mb-1 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">{{ eyebrow() }}</p>
        }
        <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{{ title() }}</h1>
        @if (description()) {
          <p class="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{{ description() }}</p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
    </div>
  `,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly description = input('');
  readonly eyebrow = input('');
}

@Component({
  selector: 'gp-stat',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card p-5">
      <div class="flex items-center justify-between">
        <p class="text-sm font-medium text-slate-500 dark:text-slate-400">{{ label() }}</p>
        <span class="flex h-9 w-9 items-center justify-center rounded-xl" [class]="tone()"><gp-icon [name]="icon()" [size]="18" /></span>
      </div>
      <p class="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{{ value() }}</p>
      @if (hint()) {
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ hint() }}</p>
      }
    </div>
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly icon = input<IconName>('trending');
  readonly hint = input('');
  readonly tone = input('bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300');
}

@Component({
  selector: 'gp-empty',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span class="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <gp-icon [name]="icon()" [size]="26" />
      </span>
      <h3 class="text-sm font-semibold text-slate-900 dark:text-white">{{ title() }}</h3>
      @if (description()) {
        <p class="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{{ description() }}</p>
      }
      <div class="mt-4"><ng-content /></div>
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input<IconName>('package');
  readonly title = input.required<string>();
  readonly description = input('');
}

/** Revenue bar chart (pure SVG, no chart library). */
@Component({
  selector: 'gp-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <div class="flex h-48 items-end gap-1.5 sm:gap-2">
        @for (bar of bars(); track bar.date) {
          <div class="group relative flex h-full flex-1 flex-col justify-end" (mouseenter)="hover.set(bar.date)" (mouseleave)="hover.set(null)">
            <div
              class="w-full rounded-t-md bg-gradient-to-t from-brand-600 to-violet-400 transition-all duration-300 group-hover:from-brand-500 group-hover:to-violet-300"
              [style.height.%]="bar.pct"
              [class.opacity-30]="bar.value === 0"
              [style.min-height.px]="2"
            ></div>
            @if (hover() === bar.date) {
              <div class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg dark:bg-slate-700">
                <p class="font-semibold">{{ bar.money }}</p>
                <p class="text-slate-300">{{ bar.orders }} order{{ bar.orders === 1 ? '' : 's' }} · {{ bar.label }}</p>
              </div>
            }
          </div>
        }
      </div>
      <div class="mt-2 flex gap-1.5 sm:gap-2">
        @for (bar of bars(); track bar.date; let i = $index) {
          <span class="flex-1 text-center text-[10px] text-slate-400">{{ i % 2 === 0 ? bar.short : '' }}</span>
        }
      </div>
    </div>
  `,
})
export class BarChartComponent {
  readonly data = input.required<{ date: string; revenue: number; orders: number }[]>();
  readonly hover = signal<string | null>(null);
  readonly bars = computed(() => {
    const max = Math.max(1, ...this.data().map((d) => d.revenue));
    return this.data().map((d) => {
      const date = new Date(d.date + 'T00:00:00');
      return {
        date: d.date,
        value: d.revenue,
        orders: d.orders,
        pct: (d.revenue / max) * 100,
        money: formatCompactMoney(d.revenue),
        label: date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        short: date.toLocaleDateString('en-IN', { day: 'numeric' }),
      };
    });
  });
}

/** Horizontal stacked bar with legend, for status / tier breakdowns. */
@Component({
  selector: 'gp-breakdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      @for (s of segments(); track s.label) {
        <div [class]="s.color" [style.width.%]="s.pct" [title]="s.label + ': ' + s.value"></div>
      }
    </div>
    <div class="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">
      @for (s of segments(); track s.label) {
        <div class="flex items-center justify-between text-sm">
          <span class="flex items-center gap-2 text-slate-600 dark:text-slate-300"><span class="h-2.5 w-2.5 rounded-full" [class]="s.color"></span>{{ s.label }}</span>
          <span class="font-semibold tabular-nums text-slate-900 dark:text-white">{{ s.value }}</span>
        </div>
      }
    </div>
  `,
})
export class BreakdownComponent {
  readonly items = input.required<{ label: string; value: number; color: string }[]>();
  readonly segments = computed(() => {
    const total = this.items().reduce((s, i) => s + i.value, 0) || 1;
    return this.items().map((i) => ({ ...i, pct: (i.value / total) * 100 }));
  });
}

/** A value that can be copied with one click (credentials, tracking numbers). */
@Component({
  selector: 'gp-copy',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="copy()" class="group inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-800 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700">
      {{ value() }}
      <gp-icon [name]="copied() ? 'check' : 'copy'" [size]="14" class="text-slate-400 group-hover:text-slate-600" />
    </button>
  `,
})
export class CopyValueComponent {
  private readonly toast = inject(ToastService);
  readonly value = input.required<string>();
  readonly copied = signal(false);

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.value());
      this.copied.set(true);
      this.toast.success('Copied to clipboard');
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      this.toast.error('Copy failed — select the text manually.');
    }
  }
}

@Component({
  selector: 'gp-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="inline-block animate-spin rounded-full border-2 border-current border-t-transparent" [style.width.px]="size()" [style.height.px]="size()"></span>`,
})
export class SpinnerComponent {
  readonly size = input(16);
}

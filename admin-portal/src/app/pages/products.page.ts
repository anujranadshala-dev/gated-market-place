import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { AuthStore } from '../core/auth.store';
import { Product, ProductTier, Store } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusBadgeComponent, TierBadgeComponent } from '../ui/badges';
import { MoneyPipe } from '../ui/format';
import { IconComponent } from '../ui/icon.component';
import { ModalComponent } from '../ui/modal.component';
import { EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '../ui/widgets';
import { ProductFormComponent } from './products/product-form.component';

@Component({
  selector: 'gp-products-page',
  imports: [FormsModule, IconComponent, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, TierBadgeComponent, MoneyPipe, ProductFormComponent, ModalComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header title="Products" [description]="auth.isSuperAdmin() ? 'Catalogues of every store on the platform.' : 'Your private catalogue. Gate premium items behind loyalty tiers.'">
      <button class="btn-primary" (click)="openForm(null)" [disabled]="auth.isSuperAdmin() && !stores().length"><gp-icon name="plus" [size]="16" /> New product</button>
    </gp-page-header>

    <!-- Summary chips -->
    <div class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      @for (s of summary(); track s.label) {
        <div class="card px-4 py-3">
          <p class="text-xs text-slate-500 dark:text-slate-400">{{ s.label }}</p>
          <p class="text-xl font-bold text-slate-900 dark:text-white">{{ s.value }}</p>
        </div>
      }
    </div>

    <!-- Filters -->
    <div class="card mb-4 flex flex-col gap-3 p-3 md:flex-row md:items-center">
      <div class="relative flex-1">
        <gp-icon name="search" [size]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input class="input pl-9" placeholder="Search by name, SKU or category" [ngModel]="query()" (ngModelChange)="query.set($event)" />
      </div>
      @if (auth.isSuperAdmin()) {
        <select class="input md:!w-44" [ngModel]="storeId()" (ngModelChange)="storeId.set($event)" aria-label="Store">
          <option value="">All stores</option>
          @for (s of stores(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
        </select>
      }
      <select class="input md:!w-40" [ngModel]="tier()" (ngModelChange)="tier.set($event)" aria-label="Tier">
        <option value="">Any tier</option>
        <option value="PUBLIC_MEMBER">All members</option>
        <option value="SILVER">Silver</option>
        <option value="GOLD">Gold</option>
        <option value="VIP_BLACK">VIP Black</option>
      </select>
      <select class="input md:!w-40" [ngModel]="status()" (ngModelChange)="status.set($event)" aria-label="Status">
        <option value="">Any status</option>
        <option value="ACTIVE">Active</option>
        <option value="DRAFT">Draft</option>
        <option value="OUT_OF_STOCK">Out of stock</option>
        <option value="ARCHIVED">Archived</option>
        <option value="LOW">Low stock</option>
      </select>
    </div>

    @if (loading() && !products().length) {
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">@for (i of [1, 2, 3, 4, 5, 6, 7, 8]; track i) { <div class="skeleton h-80 rounded-2xl"></div> }</div>
    } @else if (!filtered().length) {
      <div class="card">
        <gp-empty icon="package" [title]="products().length ? 'No products match these filters' : 'Your catalogue is empty'" [description]="products().length ? 'Clear a filter to see more.' : 'Add your first product — shoppers you invite will see it straight away.'">
          @if (!products().length) { <button class="btn-primary btn-sm" (click)="openForm(null)"><gp-icon name="plus" [size]="14" /> Add product</button> }
        </gp-empty>
      </div>
    } @else {
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        @for (p of filtered(); track p.id) {
          <article class="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
            <div class="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
              @if (p.images[0]) { <img [src]="p.images[0]" [alt]="p.name" class="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" /> }
              @else { <div class="flex h-full items-center justify-center text-slate-300"><gp-icon name="image" [size]="36" /></div> }
              <div class="absolute left-3 top-3 flex flex-wrap gap-1.5">
                @if (p.gatedTier !== 'PUBLIC_MEMBER') { <gp-tier [tier]="p.gatedTier" [locked]="true" /> }
                @if (p.isFeatured) { <span class="chip bg-white/90 text-slate-700 backdrop-blur"><gp-icon name="sparkles" [size]="11" /> Featured</span> }
              </div>
              <div class="absolute right-3 top-3 flex gap-1.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                <button class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-slate-700 shadow backdrop-blur hover:bg-white" (click)="openForm(p)" aria-label="Edit"><gp-icon name="edit" [size]="15" /></button>
                <button class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-rose-600 shadow backdrop-blur hover:bg-white" (click)="toDelete.set(p)" aria-label="Delete"><gp-icon name="trash" [size]="15" /></button>
              </div>
            </div>
            <div class="flex flex-1 flex-col p-4">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="truncate text-xs text-slate-500 dark:text-slate-400">{{ p.category }}{{ auth.isSuperAdmin() ? ' · ' + p.storeName : '' }}</p>
                  <h3 class="mt-0.5 line-clamp-2 font-semibold text-slate-900 dark:text-white">{{ p.name }}</h3>
                </div>
                <gp-status [status]="p.status" />
              </div>
              <p class="mt-2 flex items-baseline gap-2">
                <span class="text-lg font-bold text-slate-900 dark:text-white">{{ p.price | money }}</span>
                @if (p.compareAtPrice && p.compareAtPrice > p.price) { <span class="text-xs text-slate-400 line-through">{{ p.compareAtPrice | money }}</span> }
              </p>
              <div class="mt-auto pt-4">
                <div class="mb-1 flex justify-between text-xs">
                  <span class="font-mono text-slate-400">{{ p.inventory.sku }}</span>
                  <span [class]="stockTone(p)">{{ p.inventory.stockQuantity }} in stock</span>
                </div>
                <div class="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div class="h-full rounded-full" [class]="stockBar(p)" [style.width.%]="stockPct(p)"></div>
                </div>
              </div>
            </div>
          </article>
        }
      </div>
    }

    @if (formOpen()) {
      <gp-product-form [product]="editing()" [stores]="stores()" [categories]="categories()" (close)="formOpen.set(false)" (saved)="onSaved($event)" />
    }

    @if (toDelete(); as p) {
      <gp-modal title="Delete product?" (close)="toDelete.set(null)">
        <p class="text-sm text-slate-600 dark:text-slate-300"><b>{{ p.name }}</b> will be removed from the catalogue. Past orders keep their line items.</p>
        <div modal-footer class="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <button class="btn-ghost" (click)="toDelete.set(null)">Keep it</button>
          <button class="btn-danger" (click)="remove(p)" [disabled]="busy()">@if (busy()) { <gp-spinner /> } Delete</button>
        </div>
      </gp-modal>
    }
  `,
})
export class ProductsPage implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly products = signal<Product[]>([]);
  readonly stores = signal<Store[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly query = signal('');
  readonly storeId = signal('');
  readonly tier = signal<ProductTier | ''>('');
  readonly status = signal('');
  readonly formOpen = signal(false);
  readonly editing = signal<Product | null>(null);
  readonly toDelete = signal<Product | null>(null);

  readonly categories = computed(() => [...new Set(this.products().map((p) => p.category))].sort());
  readonly scoped = computed(() => (this.storeId() ? this.products().filter((p) => p.storeId === this.storeId()) : this.products()));
  readonly summary = computed(() => {
    const list = this.scoped();
    return [
      { label: 'Products', value: list.length },
      { label: 'Live', value: list.filter((p) => p.status === 'ACTIVE').length },
      { label: 'Tier-gated', value: list.filter((p) => p.gatedTier !== 'PUBLIC_MEMBER').length },
      { label: 'Low stock', value: list.filter((p) => this.isLow(p)).length },
    ];
  });
  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.scoped().filter((p) => {
      if (this.tier() && p.gatedTier !== this.tier()) return false;
      if (this.status() === 'LOW' ? !this.isLow(p) : this.status() && p.status !== this.status()) return false;
      return !q || p.name.toLowerCase().includes(q) || p.inventory.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    });
  });

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const [products, stores] = await Promise.all([this.api.products(), this.api.stores()]);
      this.products.set(products);
      this.stores.set(stores);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not load products.'));
    } finally {
      this.loading.set(false);
    }
  }

  isLow(p: Product): boolean {
    return p.inventory.stockQuantity <= p.inventory.lowStockThreshold;
  }
  stockPct(p: Product): number {
    return Math.min(100, (p.inventory.stockQuantity / Math.max(10, p.inventory.lowStockThreshold * 4)) * 100);
  }
  stockTone(p: Product): string {
    if (p.inventory.stockQuantity === 0) return 'font-semibold text-rose-600';
    return this.isLow(p) ? 'font-semibold text-amber-600' : 'text-slate-500 dark:text-slate-400';
  }
  stockBar(p: Product): string {
    if (p.inventory.stockQuantity === 0) return 'bg-rose-500';
    return this.isLow(p) ? 'bg-amber-500' : 'bg-emerald-500';
  }

  openForm(p: Product | null): void {
    this.editing.set(p);
    this.formOpen.set(true);
  }

  onSaved(p: Product): void {
    this.products.update((list) => (list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [p, ...list]));
    this.formOpen.set(false);
  }

  async remove(p: Product): Promise<void> {
    this.busy.set(true);
    try {
      const res = await this.api.deleteProduct(p.id);
      this.products.update((list) => list.filter((x) => x.id !== p.id));
      this.toast.success(res.message);
      this.toDelete.set(null);
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not delete the product.'));
    } finally {
      this.busy.set(false);
    }
  }
}

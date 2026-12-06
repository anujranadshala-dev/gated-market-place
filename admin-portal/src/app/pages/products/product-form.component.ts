import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../../core/api';
import { ApiService } from '../../core/api.service';
import { AuthStore } from '../../core/auth.store';
import { Product, ProductInput, ProductStatus, ProductTier, Store } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { TierBadgeComponent } from '../../ui/badges';
import { MoneyPipe } from '../../ui/format';
import { IconComponent } from '../../ui/icon.component';
import { ModalComponent } from '../../ui/modal.component';
import { SpinnerComponent } from '../../ui/widgets';

const TIERS: { id: ProductTier; label: string; hint: string }[] = [
  { id: 'PUBLIC_MEMBER', label: 'All members', hint: 'Every invited shopper' },
  { id: 'SILVER', label: 'Silver+', hint: '₹2.5L lifetime spend' },
  { id: 'GOLD', label: 'Gold+', hint: '₹10L lifetime spend' },
  { id: 'VIP_BLACK', label: 'VIP Black', hint: 'Hand-picked by you' },
];

@Component({
  selector: 'gp-product-form',
  imports: [FormsModule, ModalComponent, IconComponent, TierBadgeComponent, MoneyPipe, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-modal [title]="product() ? 'Edit product' : 'New product'" [subtitle]="product() ? product()!.inventory.sku : 'Add an item to your private catalogue'" widthClass="sm:max-w-4xl" (close)="close.emit()">
      <form id="product-form" (ngSubmit)="save()" class="grid gap-6 md:grid-cols-[1fr_260px]" novalidate>
        <div class="space-y-4">
          @if (auth.isSuperAdmin() && !product()) {
            <div>
              <label class="label" for="store">Store</label>
              <select id="store" name="store" class="input" [(ngModel)]="storeId">
                @for (s of stores(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
              </select>
            </div>
          }
          <div>
            <label class="label" for="name">Product name</label>
            <input id="name" name="name" class="input" [(ngModel)]="name" placeholder="Hand-stitched leather tote" />
          </div>
          <div>
            <label class="label" for="description">Description</label>
            <textarea id="description" name="description" rows="3" class="input" [(ngModel)]="description" placeholder="What makes it special?"></textarea>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="label" for="category">Category</label>
              <input id="category" name="category" class="input" [(ngModel)]="category" placeholder="Bags" list="categories" />
            </div>
            <div>
              <label class="label" for="status">Status</label>
              <select id="status" name="status" class="input" [(ngModel)]="status">
                <option value="ACTIVE">Active — visible to shoppers</option>
                <option value="DRAFT">Draft — hidden</option>
                <option value="OUT_OF_STOCK">Out of stock</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <div>
              <label class="label" for="price">Price (₹)</label>
              <input id="price" name="price" type="number" min="0" class="input" [(ngModel)]="price" />
            </div>
            <div>
              <label class="label" for="compare">Compare-at price (₹) <span class="text-slate-400">optional</span></label>
              <input id="compare" name="compare" type="number" min="0" class="input" [(ngModel)]="compareAtPrice" placeholder="Shows a strike-through" />
            </div>
            <div>
              <label class="label" for="stock">Stock on hand</label>
              <div class="flex">
                <button type="button" class="btn-secondary rounded-r-none !px-3" (click)="stock.set(Math.max(0, +stock() - 1))" aria-label="Decrease stock"><gp-icon name="minus" [size]="14" /></button>
                <input id="stock" name="stock" type="number" min="0" class="input rounded-none text-center" [(ngModel)]="stock" />
                <button type="button" class="btn-secondary rounded-l-none !px-3" (click)="stock.set(+stock() + 1)" aria-label="Increase stock"><gp-icon name="plus" [size]="14" /></button>
              </div>
            </div>
            <div>
              <label class="label" for="threshold">Low-stock alert at</label>
              <input id="threshold" name="threshold" type="number" min="0" class="input" [(ngModel)]="lowStockThreshold" />
            </div>
          </div>
          <div>
            <label class="label" for="image">Image URL</label>
            <input id="image" name="image" class="input" [(ngModel)]="imageUrl" placeholder="https://images.unsplash.com/…" />
          </div>

          <div>
            <p class="label">Who can buy it?</p>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
              @for (t of tiers; track t.id) {
                <button type="button" (click)="gatedTier.set(t.id)"
                  class="rounded-xl border p-3 text-left transition"
                  [class]="gatedTier() === t.id ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/20 dark:bg-brand-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'">
                  <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ t.label }}</p>
                  <p class="text-[11px] text-slate-500 dark:text-slate-400">{{ t.hint }}</p>
                </button>
              }
            </div>
            <p class="hint mt-2">Shoppers below this tier still see the product — locked, with what they need to unlock it.</p>
          </div>

          <label class="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" name="featured" class="h-4 w-4 rounded accent-brand-600" [(ngModel)]="isFeatured" /> Feature this product at the top of the store
          </label>

          @if (error()) { <p class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{{ error() }}</p> }
        </div>

        <!-- Live preview -->
        <div class="md:sticky md:top-0 md:self-start">
          <p class="label">Shopper preview</p>
          <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div class="relative aspect-square bg-slate-100 dark:bg-slate-800">
              @if (imageUrl()) { <img [src]="imageUrl()" alt="" class="h-full w-full object-cover" (error)="imageBroken.set(true)" (load)="imageBroken.set(false)" /> }
              @if (!imageUrl() || imageBroken()) { <div class="absolute inset-0 flex items-center justify-center text-slate-300"><gp-icon name="image" [size]="40" /></div> }
              @if (gatedTier() !== 'PUBLIC_MEMBER') { <div class="absolute left-3 top-3"><gp-tier [tier]="gatedTier()" [locked]="true" /></div> }
            </div>
            <div class="p-4">
              <p class="text-xs text-slate-500">{{ category() || 'Category' }}</p>
              <p class="mt-0.5 font-semibold text-slate-900 dark:text-white">{{ name() || 'Product name' }}</p>
              <p class="mt-2 flex items-baseline gap-2">
                <span class="font-bold text-slate-900 dark:text-white">{{ +price() | money }}</span>
                @if (+compareAtPrice() > +price()) { <span class="text-xs text-slate-400 line-through">{{ +compareAtPrice() | money }}</span> }
              </p>
              <p class="mt-1 text-xs" [class]="+stock() > 0 ? 'text-emerald-600' : 'text-rose-500'">{{ +stock() > 0 ? stock() + ' in stock' : 'Sold out' }}</p>
            </div>
          </div>
        </div>
      </form>
      <datalist id="categories">@for (c of categories(); track c) { <option [value]="c"></option> }</datalist>

      <div modal-footer class="flex justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
        <button type="button" class="btn-ghost" (click)="close.emit()">Cancel</button>
        <button type="submit" form="product-form" class="btn-primary" [disabled]="busy()">@if (busy()) { <gp-spinner /> } {{ product() ? 'Save changes' : 'Create product' }}</button>
      </div>
    </gp-modal>
  `,
})
export class ProductFormComponent implements OnInit {
  readonly auth = inject(AuthStore);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly product = input<Product | null>(null);
  readonly stores = input<Store[]>([]);
  readonly categories = input<string[]>([]);
  readonly close = output<void>();
  readonly saved = output<Product>();

  readonly Math = Math;
  readonly tiers = TIERS;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly imageBroken = signal(false);

  readonly storeId = signal('');
  readonly name = signal('');
  readonly description = signal('');
  readonly category = signal('');
  readonly price = signal<number | string>(0);
  readonly compareAtPrice = signal<number | string>('');
  readonly stock = signal<number | string>(10);
  readonly lowStockThreshold = signal<number | string>(3);
  readonly status = signal<ProductStatus>('ACTIVE');
  readonly gatedTier = signal<ProductTier>('PUBLIC_MEMBER');
  readonly imageUrl = signal('');
  readonly isFeatured = signal(false);

  readonly valid = computed(() => this.name().trim().length >= 2 && +this.price() >= 0);

  ngOnInit(): void {
    const p = this.product();
    this.storeId.set(this.stores()[0]?.id ?? '');
    if (!p) return;
    this.name.set(p.name);
    this.description.set(p.description);
    this.category.set(p.category);
    this.price.set(p.price);
    this.compareAtPrice.set(p.compareAtPrice ?? '');
    this.stock.set(p.inventory.stockQuantity);
    this.lowStockThreshold.set(p.inventory.lowStockThreshold);
    this.status.set(p.status);
    this.gatedTier.set(p.gatedTier);
    this.imageUrl.set(p.images[0] ?? '');
    this.isFeatured.set(p.isFeatured);
  }

  async save(): Promise<void> {
    if (!this.valid()) {
      this.error.set('Give the product a name and a price.');
      return;
    }
    const compare = this.compareAtPrice() === '' || this.compareAtPrice() === null ? null : +this.compareAtPrice();
    const body: ProductInput = {
      name: this.name().trim(),
      description: this.description().trim(),
      category: this.category().trim() || 'General',
      price: +this.price(),
      compareAtPrice: compare,
      stockQuantity: Math.max(0, Math.floor(+this.stock() || 0)),
      lowStockThreshold: Math.max(0, Math.floor(+this.lowStockThreshold() || 0)),
      gatedTier: this.gatedTier(),
      status: this.status(),
      imageUrl: this.imageUrl().trim(),
      isFeatured: this.isFeatured(),
    };
    if (this.auth.isSuperAdmin() && !this.product()) body.storeId = this.storeId();

    this.busy.set(true);
    this.error.set('');
    try {
      const p = this.product();
      const res = p ? await this.api.updateProduct(p.id, body) : await this.api.createProduct(body);
      this.toast.success(res.message);
      this.saved.emit(res.product);
    } catch (e) {
      this.error.set(errorMessage(e, 'Could not save the product.'));
    } finally {
      this.busy.set(false);
    }
  }
}

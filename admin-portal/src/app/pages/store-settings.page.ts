import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CLIENT_PORTAL_URL, errorMessage } from '../core/api';
import { ApiService } from '../core/api.service';
import { Store } from '../core/models';
import { ToastService } from '../core/toast.service';
import { StatusBadgeComponent } from '../ui/badges';
import { IconComponent } from '../ui/icon.component';
import { EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '../ui/widgets';

const ACCENTS = ['#4f46e5', '#0f172a', '#b45309', '#047857', '#be123c', '#7c3aed', '#0e7490', '#c026d3'];

@Component({
  selector: 'gp-store-settings-page',
  imports: [FormsModule, IconComponent, PageHeaderComponent, EmptyStateComponent, StatusBadgeComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gp-page-header title="Store settings" description="How your storefront looks to invited shoppers.">
      <a [href]="clientPortalUrl" target="_blank" rel="noopener" class="btn-secondary"><gp-icon name="external" [size]="15" /> View as shopper</a>
    </gp-page-header>

    @if (loading()) {
      <div class="skeleton h-96 rounded-2xl"></div>
    } @else if (!store()) {
      <div class="card"><gp-empty icon="store" title="No store linked yet" description="A platform admin needs to create your store first." /></div>
    } @else {
      <div class="grid gap-6 lg:grid-cols-[1fr_380px]">
        <form class="card space-y-5 p-6" (ngSubmit)="save()" novalidate>
          <div class="flex items-center justify-between">
            <h2 class="font-semibold text-slate-900 dark:text-white">Branding</h2>
            <gp-status [status]="store()!.status" />
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="label" for="name">Store name</label>
              <input id="name" name="name" class="input" [(ngModel)]="name" />
            </div>
            <div>
              <label class="label" for="category">Category</label>
              <input id="category" name="category" class="input" [(ngModel)]="category" />
            </div>
            <div class="sm:col-span-2">
              <label class="label" for="description">Tagline / description</label>
              <textarea id="description" name="description" rows="3" class="input" [(ngModel)]="description"></textarea>
            </div>
            <div>
              <label class="label" for="logo">Logo URL</label>
              <input id="logo" name="logo" class="input" [(ngModel)]="logoUrl" placeholder="https://…" />
            </div>
            <div>
              <label class="label" for="banner">Banner URL</label>
              <input id="banner" name="banner" class="input" [(ngModel)]="bannerUrl" placeholder="https://…" />
            </div>
          </div>
          <div>
            <p class="label">Accent colour</p>
            <div class="flex flex-wrap items-center gap-2">
              @for (c of accents; track c) {
                <button type="button" class="h-9 w-9 rounded-full ring-offset-2 transition hover:scale-110 dark:ring-offset-slate-900" [style.background]="c" [class.ring-2]="accent() === c" [class.ring-brand-500]="accent() === c" (click)="accent.set(c)" [attr.aria-label]="'Accent ' + c"></button>
              }
              <input type="color" class="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 bg-transparent dark:border-slate-700" [ngModel]="accent()" (ngModelChange)="accent.set($event)" name="custom" aria-label="Custom colour" />
            </div>
          </div>
          @if (error()) { <p class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{{ error() }}</p> }
          <div class="flex justify-end gap-2 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button type="button" class="btn-ghost" (click)="reset()">Discard</button>
            <button type="submit" class="btn-primary" [disabled]="busy()">@if (busy()) { <gp-spinner /> } Save changes</button>
          </div>
        </form>

        <div class="lg:sticky lg:top-24 lg:self-start">
          <p class="label">Live preview</p>
          <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div class="relative h-36" [style.background]="accent()">
              @if (bannerUrl()) { <img [src]="bannerUrl()" alt="" class="h-full w-full object-cover" /> }
              <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent"></div>
              <div class="absolute bottom-4 left-4 right-4 flex items-end gap-3">
                <span class="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-white text-xl font-bold shadow-lg" [style.color]="accent()">
                  @if (logoUrl()) { <img [src]="logoUrl()" alt="" class="h-full w-full object-cover" /> } @else { {{ (name() || '?')[0] }} }
                </span>
                <div class="min-w-0 text-white">
                  <p class="text-xs uppercase tracking-wider text-white/70">{{ category() || 'Category' }}</p>
                  <p class="truncate text-lg font-bold">{{ name() || 'Store name' }}</p>
                </div>
              </div>
            </div>
            <div class="p-4">
              <p class="line-clamp-3 text-sm text-slate-600 dark:text-slate-300">{{ description() || 'Your tagline appears here.' }}</p>
              <button type="button" class="mt-4 w-full rounded-xl py-2.5 text-sm font-semibold text-white" [style.background]="accent()">Enter store</button>
            </div>
          </div>
          <p class="hint mt-3">Status and plan are managed by the platform team.</p>
        </div>
      </div>
    }
  `,
})
export class StoreSettingsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly clientPortalUrl = CLIENT_PORTAL_URL;
  readonly accents = ACCENTS;
  readonly store = signal<Store | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');

  readonly name = signal('');
  readonly category = signal('');
  readonly description = signal('');
  readonly logoUrl = signal('');
  readonly bannerUrl = signal('');
  readonly accent = signal('#4f46e5');

  async ngOnInit(): Promise<void> {
    try {
      const [store] = await this.api.stores();
      this.store.set(store ?? null);
      this.reset();
    } catch (e) {
      this.toast.error(errorMessage(e, 'Could not load your store.'));
    } finally {
      this.loading.set(false);
    }
  }

  reset(): void {
    const s = this.store();
    if (!s) return;
    this.name.set(s.name);
    this.category.set(s.category);
    this.description.set(s.description);
    this.logoUrl.set(s.logoUrl);
    this.bannerUrl.set(s.bannerUrl);
    this.accent.set(s.accentColor);
    this.error.set('');
  }

  async save(): Promise<void> {
    const s = this.store();
    if (!s) return;
    if (this.name().trim().length < 2) return this.error.set('Store name must be at least 2 characters.');
    this.busy.set(true);
    this.error.set('');
    try {
      const res = await this.api.updateStore(s.id, {
        name: this.name().trim(),
        category: this.category().trim(),
        description: this.description().trim(),
        logoUrl: this.logoUrl().trim(),
        bannerUrl: this.bannerUrl().trim(),
        accentColor: this.accent(),
      });
      this.store.set(res.store);
      this.toast.success('Store updated — shoppers see the new look right away.');
    } catch (e) {
      this.error.set(errorMessage(e, 'Could not save your changes.'));
    } finally {
      this.busy.set(false);
    }
  }
}

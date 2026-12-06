import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { CLIENT_PORTAL_URL } from '../core/api';
import { AuthStore } from '../core/auth.store';
import { ThemeService } from '../core/theme.service';
import { IconComponent, IconName } from '../ui/icon.component';

interface NavItem {
  path: string;
  label: string;
  icon: IconName;
  hint: string;
}

const OWNER_NAV: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard', hint: 'Revenue & activity' },
  { path: '/orders', label: 'Orders', icon: 'bag', hint: 'Pack & fulfil' },
  { path: '/products', label: 'Products', icon: 'package', hint: 'Catalogue & gating' },
  { path: '/customers', label: 'Customers', icon: 'users', hint: 'Invites & tiers' },
  { path: '/store-settings', label: 'Store settings', icon: 'sliders', hint: 'Branding' },
];

const ADMIN_NAV: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard', hint: 'Platform overview' },
  { path: '/orders', label: 'Orders', icon: 'bag', hint: 'All stores' },
  { path: '/logistics', label: 'Logistics', icon: 'truck', hint: 'Dispatch & delivery' },
  { path: '/stores', label: 'Stores', icon: 'store', hint: 'Onboard merchants' },
  { path: '/products', label: 'Products', icon: 'package', hint: 'All catalogues' },
  { path: '/customers', label: 'Customers', icon: 'users', hint: 'All shoppers' },
  { path: '/accounts', label: 'Accounts', icon: 'shield', hint: 'Admins & access' },
];

@Component({
  selector: 'gp-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-950">
      <!-- Mobile drawer backdrop -->
      @if (drawerOpen()) {
        <div class="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden animate-fade-in" (click)="drawerOpen.set(false)"></div>
      }

      <!-- Sidebar -->
      <aside
        class="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-slate-200 bg-white transition-transform duration-300 dark:border-slate-800 dark:bg-slate-900 lg:translate-x-0"
        [class.-translate-x-full]="!drawerOpen()"
      >
        <div class="flex h-16 items-center gap-3 border-b border-slate-100 px-6 dark:border-slate-800">
          <img src="/favicon.svg" alt="" class="h-9 w-9" />
          <div class="leading-tight">
            <p class="text-sm font-bold tracking-tight text-slate-900 dark:text-white">GatedPulse</p>
            <p class="text-xs text-slate-500 dark:text-slate-400">{{ auth.isSuperAdmin() ? 'Platform Admin' : 'Merchant Console' }}</p>
          </div>
        </div>

        <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <p class="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Workspace</p>
          @for (item of nav(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="!bg-brand-50 !text-brand-700 dark:!bg-brand-500/10 dark:!text-brand-300 [&_.nav-icon]:!text-brand-600 dark:[&_.nav-icon]:!text-brand-300"
              class="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <gp-icon [name]="item.icon" class="nav-icon text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200" />
              <span class="flex-1">{{ item.label }}</span>
              <span class="hidden text-[11px] font-normal text-slate-400 xl:inline">{{ item.hint }}</span>
            </a>
          }

          <p class="px-3 pb-2 pt-6 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Shopper view</p>
          <a
            [href]="clientPortalUrl"
            target="_blank"
            rel="noopener"
            class="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <gp-icon name="external" class="text-slate-400" />
            <span class="flex-1">Open shopper portal</span>
          </a>
        </nav>

        <div class="border-t border-slate-100 p-3 dark:border-slate-800">
          <a routerLink="/profile" routerLinkActive="bg-slate-100 dark:bg-slate-800" class="flex items-center gap-3 rounded-xl p-2 transition hover:bg-slate-100 dark:hover:bg-slate-800">
            <span class="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-sm font-bold text-white">{{ initials() }}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-semibold text-slate-900 dark:text-white">{{ auth.user()?.name }}</span>
              <span class="block truncate text-xs text-slate-500 dark:text-slate-400">{{ auth.user()?.email }}</span>
            </span>
          </a>
          <button type="button" (click)="auth.logout()" class="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400">
            <gp-icon name="logout" /> Sign out
          </button>
        </div>
      </aside>

      <div class="lg:pl-72">
        @if (auth.user()?.isDemo) {
          <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-gradient-to-r from-brand-600 via-violet-600 to-fuchsia-600 px-4 py-2 text-center text-xs font-medium text-white">
            <span class="inline-flex items-center gap-1.5"><gp-icon name="sparkles" [size]="14" /> You're exploring a live demo account.</span>
            <span class="text-white/80">Go ahead and change things — demo data resets automatically every day.</span>
          </div>
        }

        <!-- Top bar -->
        <header class="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-lg dark:border-slate-800 dark:bg-slate-900/80 sm:px-6 lg:px-8">
          <button type="button" class="btn-ghost h-10 w-10 !p-0 lg:hidden" (click)="drawerOpen.set(true)" aria-label="Open navigation">
            <gp-icon name="menu" [size]="20" />
          </button>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm text-slate-500 dark:text-slate-400">
              <span class="font-semibold text-slate-900 dark:text-white">{{ currentLabel() }}</span>
            </p>
          </div>
          <span class="hidden items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300 sm:inline-flex">
            <gp-icon [name]="auth.isSuperAdmin() ? 'shield' : 'store'" [size]="13" />
            {{ auth.isSuperAdmin() ? 'Super admin' : 'Store owner' }}
          </span>
          <button type="button" class="btn-ghost h-10 w-10 !p-0" (click)="theme.toggle()" [attr.aria-label]="theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode'">
            <gp-icon [name]="theme.isDark() ? 'sun' : 'moon'" [size]="19" />
          </button>
        </header>

        <main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class ShellComponent {
  readonly auth = inject(AuthStore);
  readonly theme = inject(ThemeService);
  private readonly router = inject(Router);

  readonly clientPortalUrl = CLIENT_PORTAL_URL;
  readonly drawerOpen = signal(false);
  private readonly url = signal(this.router.url);

  readonly nav = computed(() => (this.auth.isSuperAdmin() ? ADMIN_NAV : OWNER_NAV));
  readonly currentLabel = computed(() => {
    const path = this.url().split('?')[0];
    if (path.startsWith('/profile')) return 'Profile & security';
    return this.nav().find((n) => path.startsWith(n.path))?.label ?? 'Dashboard';
  });
  readonly initials = computed(() =>
    (this.auth.user()?.name ?? '?')
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  );

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe((e) => {
      this.url.set((e as NavigationEnd).urlAfterRedirects);
      this.drawerOpen.set(false);
    });
  }
}

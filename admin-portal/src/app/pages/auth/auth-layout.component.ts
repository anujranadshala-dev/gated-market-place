import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ThemeService } from '../../core/theme.service';
import { IconComponent } from '../../ui/icon.component';

/** Split-screen layout shared by sign-in, sign-up and verification screens. */
@Component({
  selector: 'gp-auth-layout',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen bg-white dark:bg-slate-950">
      <!-- Story panel -->
      <section class="relative hidden w-[46%] overflow-hidden bg-slate-950 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div class="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-600/40 blur-3xl"></div>
        <div class="absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-fuchsia-600/25 blur-3xl"></div>
        <div class="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.06)_1px,transparent_0)] [background-size:24px_24px]"></div>

        <div class="relative flex items-center gap-3">
          <img src="/favicon.svg" alt="" class="h-10 w-10" />
          <span class="text-lg font-bold tracking-tight text-white">GatedPulse</span>
        </div>

        <div class="relative max-w-md">
          <p class="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-brand-200">
            <gp-icon name="lock" [size]="13" /> Invitation-only commerce
          </p>
          <h1 class="text-4xl font-bold leading-tight tracking-tight text-white">
            Run private storefronts for the customers who matter most.
          </h1>
          <p class="mt-4 text-base leading-relaxed text-slate-300">
            Invite shoppers, gate products by loyalty tier, and move every order from packing to doorstep — all from one console.
          </p>

          <ul class="mt-10 space-y-4">
            @for (f of features; track f.title) {
              <li class="flex gap-4">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-brand-200 ring-1 ring-white/10">
                  <gp-icon [name]="f.icon" [size]="19" />
                </span>
                <div>
                  <p class="text-sm font-semibold text-white">{{ f.title }}</p>
                  <p class="text-sm text-slate-400">{{ f.body }}</p>
                </div>
              </li>
            }
          </ul>
        </div>

        <p class="relative text-xs text-slate-500">Angular 22 · Signals · Express · MongoDB · Deployed on Vercel</p>
      </section>

      <!-- Form panel -->
      <section class="relative flex flex-1 flex-col">
        <div class="flex items-center justify-between p-5 sm:p-6">
          <div class="flex items-center gap-2 lg:invisible">
            <img src="/favicon.svg" alt="" class="h-8 w-8" />
            <span class="font-bold tracking-tight text-slate-900 dark:text-white">GatedPulse</span>
          </div>
          <button type="button" class="btn-ghost h-10 w-10 !p-0" (click)="theme.toggle()" aria-label="Toggle theme">
            <gp-icon [name]="theme.isDark() ? 'sun' : 'moon'" [size]="19" />
          </button>
        </div>
        <div class="flex flex-1 items-center justify-center px-5 pb-12 sm:px-8">
          <div class="w-full max-w-md animate-fade-in"><ng-content /></div>
        </div>
      </section>
    </div>
  `,
})
export class AuthLayoutComponent {
  readonly theme = inject(ThemeService);
  readonly features = [
    { icon: 'crown' as const, title: 'Tiered access', body: 'Bronze → Silver → Gold → VIP Black. Shoppers unlock products as they spend.' },
    { icon: 'users' as const, title: 'Private invitations', body: 'Customers can only shop stores they were invited to.' },
    { icon: 'truck' as const, title: 'End-to-end fulfilment', body: 'Owners pack, platform admins dispatch and confirm delivery.' },
  ];
}

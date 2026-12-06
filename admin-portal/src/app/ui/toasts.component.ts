import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'gp-toasts',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div class="pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-xl shadow-slate-900/10 animate-slide-up dark:bg-slate-900"
             [class]="t.type === 'error' ? 'border-rose-200 dark:border-rose-900' : t.type === 'success' ? 'border-emerald-200 dark:border-emerald-900' : 'border-slate-200 dark:border-slate-800'">
          <span [class]="t.type === 'error' ? 'text-rose-500' : t.type === 'success' ? 'text-emerald-500' : 'text-brand-500'">
            <gp-icon [name]="t.type === 'error' ? 'alert' : t.type === 'success' ? 'check-circle' : 'info'" [size]="20" />
          </span>
          <p class="flex-1 text-sm font-medium text-slate-700 dark:text-slate-200">{{ t.message }}</p>
          <button type="button" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" (click)="toast.dismiss(t.id)" aria-label="Dismiss">
            <gp-icon name="x" [size]="16" />
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastsComponent {
  readonly toast = inject(ToastService);
}

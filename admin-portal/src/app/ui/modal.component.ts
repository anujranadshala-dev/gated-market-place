import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from './icon.component';

/** Accessible dialog: closes on backdrop click or Escape. Content is projected. */
@Component({
  selector: 'gp-modal',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close.emit()' },
  template: `
    <div class="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div class="absolute inset-0 bg-slate-950/50 backdrop-blur-sm animate-fade-in" (click)="close.emit()"></div>
      <div
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="title()"
        class="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-slide-up sm:rounded-3xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800"
        [class]="widthClass()"
      >
        <div class="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 class="text-base font-bold text-slate-900 dark:text-white">{{ title() }}</h2>
            @if (subtitle()) {
              <p class="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{{ subtitle() }}</p>
            }
          </div>
          <button type="button" class="btn-ghost -mr-2 h-9 w-9 !p-0" (click)="close.emit()" aria-label="Close">
            <gp-icon name="x" />
          </button>
        </div>
        <div class="overflow-y-auto px-6 py-5">
          <ng-content />
        </div>
        <ng-content select="[modal-footer]" />
      </div>
    </div>
  `,
})
export class ModalComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly widthClass = input('sm:max-w-lg');
  readonly close = output<void>();
}

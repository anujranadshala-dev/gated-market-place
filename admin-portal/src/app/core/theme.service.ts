import { Injectable, signal } from '@angular/core';

const KEY = 'gp-admin-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly isDark = signal(document.documentElement.classList.contains('dark'));

  toggle(): void {
    const dark = !this.isDark();
    this.isDark.set(dark);
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(KEY, dark ? 'dark' : 'light');
    } catch {
      // Storage may be unavailable (private mode); the toggle still works for this visit.
    }
  }
}

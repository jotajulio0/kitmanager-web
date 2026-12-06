import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'km_theme_preference';
export const DARK_MODE_CLASS = 'km-dark';

@Injectable({ providedIn: 'root' })
export class ThemeStore {
  private readonly document = inject(DOCUMENT);

  private readonly _preference = signal<ThemePreference>(this.readStoredPreference());
  private readonly _systemPrefersDark = signal<boolean>(this.detectSystemDark());
  private initialized = false;
  private mediaQuery: MediaQueryList | null = null;
  private readonly onSystemChange = (event: MediaQueryListEvent): void => {
    const nextSystemDark = event.matches;
    const nextResolved: ResolvedTheme =
      this._preference() === 'system'
        ? nextSystemDark
          ? 'dark'
          : 'light'
        : this._preference() === 'dark'
          ? 'dark'
          : 'light';
    this.applyDomClass(nextResolved);
    this._systemPrefersDark.set(nextSystemDark);
  };

  readonly preference = this._preference.asReadonly();

  readonly resolvedTheme = computed<ResolvedTheme>(() => {
    const pref = this._preference();
    if (pref === 'dark') {
      return 'dark';
    }
    if (pref === 'light') {
      return 'light';
    }
    return this._systemPrefersDark() ? 'dark' : 'light';
  });

  readonly isDark = computed<boolean>(() => this.resolvedTheme() === 'dark');

  initialize(): void {
    this.applyDomClass(this.resolvedTheme());

    if (this.initialized) {
      return;
    }
    this.initialized = true;

    const win = this.document.defaultView;
    if (!win || typeof win.matchMedia !== 'function') {
      return;
    }

    this.mediaQuery = win.matchMedia('(prefers-color-scheme: dark)');
    this._systemPrefersDark.set(this.mediaQuery.matches);
    this.applyDomClass(this.resolvedTheme());

    if (typeof this.mediaQuery.addEventListener === 'function') {
      this.mediaQuery.addEventListener('change', this.onSystemChange);
    }
  }

  setPreference(preference: ThemePreference): void {
    const nextResolved: ResolvedTheme =
      preference === 'system'
        ? this._systemPrefersDark()
          ? 'dark'
          : 'light'
        : preference;

    this.writeStoredPreference(preference);
    // Apply DOM class BEFORE updating signals so computed consumers (e.g., charts reading
    // getComputedStyle(documentElement)) immediately observe updated CSS custom properties.
    this.applyDomClass(nextResolved);
    this._preference.set(preference);
  }

  toggle(): void {
    this.setPreference(this.isDark() ? 'light' : 'dark');
  }

  private applyDomClass(theme: ResolvedTheme): void {
    this.document.documentElement?.classList.toggle(DARK_MODE_CLASS, theme === 'dark');
  }

  private detectSystemDark(): boolean {
    const win = this.document.defaultView;
    if (!win || typeof win.matchMedia !== 'function') {
      return false;
    }
    return win.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  private readStoredPreference(): ThemePreference {
    const win = this.document.defaultView;
    if (!win) {
      return 'system';
    }
    try {
      const raw = win.localStorage.getItem(THEME_STORAGE_KEY);
      if (raw === 'light' || raw === 'dark' || raw === 'system') {
        return raw;
      }
    } catch {
      // Ignore storage access errors (private browsing / restricted storage).
    }
    return 'system';
  }

  private writeStoredPreference(preference: ThemePreference): void {
    const win = this.document.defaultView;
    if (!win) {
      return;
    }
    try {
      if (preference === 'system') {
        win.localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        win.localStorage.setItem(THEME_STORAGE_KEY, preference);
      }
    } catch {
      // Ignore storage access errors.
    }
  }
}

import { TestBed } from '@angular/core/testing';
import { DARK_MODE_CLASS, THEME_STORAGE_KEY, ThemeStore } from './theme.store';

describe('ThemeStore', () => {
  let changeListeners: ((event: MediaQueryListEvent) => void)[] = [];
  let systemDark = false;
  const originalMatchMedia = window.matchMedia;

  function mockMatchMedia(matches: boolean): void {
    systemDark = matches;
    changeListeners = [];
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return systemDark;
        },
        media: query,
        onchange: null,
        addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
          changeListeners.push(cb);
        },
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }

  beforeEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove(DARK_MODE_CLASS);
  });

  afterEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove(DARK_MODE_CLASS);
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  });

  it('defaults to device dark mode when prefers-color-scheme: dark is active', () => {
    mockMatchMedia(true);
    TestBed.configureTestingModule({});
    const store = TestBed.inject(ThemeStore);

    store.initialize();

    expect(store.preference()).toBe('system');
    expect(store.resolvedTheme()).toBe('dark');
    expect(store.isDark()).toBe(true);
    expect(document.documentElement.classList.contains(DARK_MODE_CLASS)).toBe(true);
  });

  it('defaults to device light mode and reacts live to system theme changes', () => {
    mockMatchMedia(false);
    TestBed.configureTestingModule({});
    const store = TestBed.inject(ThemeStore);

    store.initialize();

    expect(store.resolvedTheme()).toBe('light');
    expect(document.documentElement.classList.contains(DARK_MODE_CLASS)).toBe(false);

    systemDark = true;
    changeListeners.forEach((cb) => cb({ matches: true } as MediaQueryListEvent));

    expect(store.resolvedTheme()).toBe('dark');
    expect(store.isDark()).toBe(true);
    expect(document.documentElement.classList.contains(DARK_MODE_CLASS)).toBe(true);
  });

  it('toggles between light and dark mode, persists choice, and updates DOM class', () => {
    mockMatchMedia(false);
    TestBed.configureTestingModule({});
    const store = TestBed.inject(ThemeStore);

    store.initialize();
    expect(store.isDark()).toBe(false);

    store.toggle();
    expect(store.preference()).toBe('dark');
    expect(store.isDark()).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.classList.contains(DARK_MODE_CLASS)).toBe(true);

    store.toggle();
    expect(store.preference()).toBe('light');
    expect(store.isDark()).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.classList.contains(DARK_MODE_CLASS)).toBe(false);
  });

  it('restores stored preference over device default', () => {
    mockMatchMedia(true);
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    TestBed.configureTestingModule({});
    const store = TestBed.inject(ThemeStore);

    store.initialize();

    expect(store.preference()).toBe('light');
    expect(store.isDark()).toBe(false);
    expect(document.documentElement.classList.contains(DARK_MODE_CLASS)).toBe(false);
  });
});

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DARK_MODE_CLASS, THEME_STORAGE_KEY, ThemeStore } from '../../../core/theme/theme.store';
import { PortalShellComponent } from '../../../features/portal/layout/portal-shell.component';
import { KmThemeToggleComponent } from './km-theme-toggle.component';

describe('KmThemeToggleComponent & PortalShell mobile account menu toggle', () => {
  beforeEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove(DARK_MODE_CLASS);
  });

  afterEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove(DARK_MODE_CLASS);
  });

  it('toggles theme on click and updates icon and aria-label', async () => {
    await TestBed.configureTestingModule({
      imports: [KmThemeToggleComponent],
    }).compileComponents();

    const themeStore = TestBed.inject(ThemeStore);
    themeStore.setPreference('light');

    const fixture = TestBed.createComponent(KmThemeToggleComponent);
    fixture.detectChanges();

    const btn = (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
    expect(btn.getAttribute('aria-label')).toBe('Alternar para modo escuro');
    expect(btn.querySelector('i')?.className).toContain('pi-moon');

    btn.click();
    fixture.detectChanges();

    expect(themeStore.isDark()).toBe(true);
    expect(document.documentElement.classList.contains(DARK_MODE_CLASS)).toBe(true);
    expect(btn.getAttribute('aria-label')).toBe('Alternar para modo claro');
    expect(btn.querySelector('i')?.className).toContain('pi-sun');
  });

  it('includes mobile theme toggle item in PortalShell account popup menu', async () => {
    await TestBed.configureTestingModule({
      imports: [PortalShellComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const themeStore = TestBed.inject(ThemeStore);
    themeStore.setPreference('light');

    const fixture = TestBed.createComponent(PortalShellComponent);
    const cmp = fixture.componentInstance as unknown as {
      userMenuItems: () => { label?: string; icon?: string; styleClass?: string; command?: () => void }[];
    };

    const lightItem = cmp.userMenuItems().find((item) => item.styleClass === 'km-menu-mobile-only-sm');
    expect(lightItem?.label).toBe('Modo escuro');
    expect(lightItem?.icon).toBe('pi pi-moon');

    lightItem?.command?.();
    expect(themeStore.isDark()).toBe(true);

    const darkItem = cmp.userMenuItems().find((item) => item.styleClass === 'km-menu-mobile-only-sm');
    expect(darkItem?.label).toBe('Modo claro');
    expect(darkItem?.icon).toBe('pi pi-sun');
  });
});

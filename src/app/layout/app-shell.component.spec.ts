import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  Event as RouterEvent,
  NavigationEnd,
  Router,
  provideRouter,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';
import { AppShellComponent } from './app-shell.component';

@Component({
  selector: 'km-stub-page',
  template: '<p>stub</p>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class StubPageComponent {}

describe('AppShellComponent', () => {
  it('instantiates and renders cleanly when ActivatedRoute has no firstChild and empty data', async () => {
    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {} },
            firstChild: null,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component).toBeTruthy();
    expect(component.resolveCurrentSection()).toBe('Visão Geral');

    const breadcrumb = (fixture.nativeElement as HTMLElement).querySelector(
      '.km-breadcrumb__current'
    );
    expect(breadcrumb?.textContent?.trim()).toBe('Visão Geral');
  });

  it('does not crash when ActivatedRoute.firstChild has an undefined snapshot during shell activation', async () => {
    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {} },
            firstChild: {
              snapshot: undefined,
              firstChild: null,
            },
          },
        },
      ],
    }).compileComponents();

    expect(() => {
      const fixture = TestBed.createComponent(AppShellComponent);
      fixture.detectChanges();
      expect(fixture.componentInstance.resolveCurrentSection()).toBe('Visão Geral');
    }).not.toThrow();
  });

  it('resolves section labels from route data keys and routeConfig fallback', async () => {
    const childRoute: {
      snapshot: { data?: Record<string, unknown>; routeConfig?: { data?: Record<string, unknown> } };
      firstChild: null;
    } = {
      snapshot: {
        data: { sectionTitle: 'Empreendimentos' },
      },
      firstChild: null,
    };

    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {} },
            firstChild: childRoute,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.resolveCurrentSection()).toBe('Empreendimentos');

    childRoute.snapshot = { data: { section: 'Faturas' } };
    expect(fixture.componentInstance.resolveCurrentSection()).toBe('Faturas');

    childRoute.snapshot = {
      data: {},
      routeConfig: { data: { title: 'Manutenção' } },
    };
    expect(fixture.componentInstance.resolveCurrentSection()).toBe('Manutenção');

    childRoute.snapshot = { data: {} };
    expect(fixture.componentInstance.resolveCurrentSection()).toBe('Visão Geral');
  });

  it('falls back to URL matching when route data is missing and updates on NavigationEnd', async () => {
    const events$ = new Subject<RouterEvent>();
    let currentUrl = '/leases';
    let currentRootSnapshot: unknown = { data: {}, firstChild: null };

    const mockRouter = {
      get url() {
        return currentUrl;
      },
      get routerState() {
        return {
          snapshot: {
            root: currentRootSnapshot,
          },
        };
      },
      events: events$.asObservable(),
      createUrlTree: () => ({}),
      serializeUrl: () => '',
      isActive: () => false,
      navigate: vi.fn().mockResolvedValue(true),
      navigateByUrl: vi.fn().mockResolvedValue(true),
    };

    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: mockRouter },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { data: {} },
            firstChild: null,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();

    const getBreadcrumb = (): string =>
      (fixture.nativeElement as HTMLElement)
        .querySelector('.km-breadcrumb__current')
        ?.textContent?.trim() ?? '';

    expect(getBreadcrumb()).toBe('Contratos');

    currentUrl = '/billing/invoices';
    currentRootSnapshot = {
      data: {},
      firstChild: {
        data: { sectionTitle: 'Faturas' },
        firstChild: null,
      },
    };
    events$.next(new NavigationEnd(1, '/billing/invoices', '/billing/invoices'));
    fixture.detectChanges();

    expect(getBreadcrumb()).toBe('Faturas');
  });

  it('activates cleanly via Angular Router and updates section label across child navigations', async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: '',
            component: AppShellComponent,
            children: [
              {
                path: 'dashboard',
                component: StubPageComponent,
                data: { sectionTitle: 'Visão Geral' },
              },
              {
                path: 'properties',
                component: StubPageComponent,
                data: { sectionTitle: 'Empreendimentos' },
              },
              {
                path: 'settings',
                data: { sectionTitle: 'Configurações' },
                children: [
                  {
                    path: 'payments',
                    component: StubPageComponent,
                    data: { sectionTitle: 'Configurações · Pagamentos (Asaas)' },
                  },
                ],
              },
            ],
          },
        ]),
      ],
    }).compileComponents();

    const harness = await RouterTestingHarness.create('/dashboard');
    const getBreadcrumb = (): string =>
      harness.routeNativeElement?.querySelector('.km-breadcrumb__current')?.textContent?.trim() ??
      '';

    expect(getBreadcrumb()).toBe('Visão Geral');

    await harness.navigateByUrl('/properties');
    expect(getBreadcrumb()).toBe('Empreendimentos');

    await harness.navigateByUrl('/settings/payments');
    expect(getBreadcrumb()).toBe('Configurações · Pagamentos (Asaas)');
  });
});

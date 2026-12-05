import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { PropertyResponse } from '../../core/api/api-types';
import { PropertyFormDialogComponent } from './property-form-dialog.component';

const EXISTING_PROPERTY: PropertyResponse = {
  id: 'prop-1',
  organization_id: 'org-1',
  name: 'Residencial Flores',
  zip_code: '01310-100',
  street: 'Av. Paulista Antiga',
  number: '1000',
  complement: 'Bloco A',
  neighborhood: 'Bela Vista Custom',
  city: 'São Paulo',
  state: 'SP',
  notes: 'Portaria digital',
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
};

@Component({
  imports: [PropertyFormDialogComponent],
  template: `
    <km-property-form-dialog
      [visible]="visible()"
      [property]="property()"
      (visibleChange)="visible.set($event)"
      (saved)="savedProperty.set($event)"
    />
  `,
})
class TestHostComponent {
  readonly visible = signal(false);
  readonly property = signal<PropertyResponse | null>(null);
  readonly savedProperty = signal<PropertyResponse | null>(null);
}

type DialogInternals = PropertyFormDialogComponent & {
  form: PropertyFormDialogComponent['form'];
  onSubmit(): void;
};

describe('PropertyFormDialogComponent ViaCEP integration', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), MessageService],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpTesting.verify();
  });

  function createOpenDialog(editing: PropertyResponse | null = null) {
    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    host.property.set(editing);
    host.visible.set(true);
    fixture.detectChanges();

    const dialogDebug = fixture.debugElement.query(By.directive(PropertyFormDialogComponent));
    const dialog = dialogDebug.componentInstance as DialogInternals;

    return { fixture, host, dialog };
  }

  it('autofills city, state, and empty street/neighborhood when a valid 8-digit CEP is entered', () => {
    vi.useFakeTimers();
    const { fixture, dialog } = createOpenDialog(null);

    dialog.form.controls.zip_code.setValue('20040-020');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(dialog.cepLookupState()).toBe('loading');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Consultando CEP...');

    const req = httpTesting.expectOne('https://viacep.com.br/ws/20040020/json/');
    req.flush({
      cep: '20040-020',
      logradouro: 'Rua da Assembleia',
      complemento: '',
      bairro: 'Centro',
      localidade: 'Rio de Janeiro',
      uf: 'RJ',
    });
    fixture.detectChanges();

    expect(dialog.cepLookupState()).toBe('found');
    expect(dialog.form.controls.city.value).toBe('Rio de Janeiro');
    expect(dialog.form.controls.state.value).toBe('RJ');
    expect(dialog.form.controls.street.value).toBe('Rua da Assembleia');
    expect(dialog.form.controls.neighborhood.value).toBe('Centro');
    expect(dialog.form.controls.zip_code.hasError('cepNotFound')).toBe(false);
  });

  it('never overwrites existing street or neighborhood when ViaCEP returns empty values for a general CEP', () => {
    vi.useFakeTimers();
    const { fixture, dialog } = createOpenDialog(null);

    dialog.form.controls.street.setValue('Rua das Palmeiras');
    dialog.form.controls.neighborhood.setValue('Jardim Central');
    dialog.form.controls.zip_code.setValue('18150-000');

    vi.advanceTimersByTime(300);
    httpTesting.expectOne('https://viacep.com.br/ws/18150000/json/').flush({
      cep: '18150-000',
      logradouro: '',
      complemento: '',
      bairro: '',
      localidade: 'Ibiúna',
      uf: 'SP',
    });
    fixture.detectChanges();

    expect(dialog.form.controls.city.value).toBe('Ibiúna');
    expect(dialog.form.controls.state.value).toBe('SP');
    expect(dialog.form.controls.street.value).toBe('Rua das Palmeiras');
    expect(dialog.form.controls.neighborhood.value).toBe('Jardim Central');
  });

  it('sets cepNotFound error, displays feedback, and blocks submission when CEP does not exist', () => {
    vi.useFakeTimers();
    const { fixture, dialog } = createOpenDialog(null);

    dialog.form.patchValue(
      {
        name: 'Residencial Novo',
        street: 'Rua Teste',
        number: '42',
        neighborhood: 'Centro',
        city: 'Curitiba',
        state: 'PR',
      },
      { emitEvent: false }
    );
    dialog.form.controls.zip_code.setValue('00000-000');

    vi.advanceTimersByTime(300);
    httpTesting.expectOne('https://viacep.com.br/ws/00000000/json/').flush({ erro: true });
    fixture.detectChanges();

    expect(dialog.cepLookupState()).toBe('not_found');
    expect(dialog.form.controls.zip_code.hasError('cepNotFound')).toBe(true);
    expect(dialog.form.controls.zip_code.touched).toBe(true);
    expect(dialog.form.controls.zip_code.dirty).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'CEP não encontrado. Verifique o número informado.'
    );

    const submitButton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[type="submit"]'
    ) as HTMLButtonElement | null;
    expect(submitButton?.disabled).toBe(true);

    dialog.onSubmit();
    httpTesting.expectNone('/api/v1/properties');

    // Editing back to < 8 digits clears cepNotFound and status immediately.
    dialog.form.controls.zip_code.setValue('00000-00');
    fixture.detectChanges();
    expect(dialog.form.controls.zip_code.hasError('cepNotFound')).toBe(false);
    expect(dialog.cepLookupState()).toBe('idle');
  });

  it('shows non-blocking warning and allows manual submission when ViaCEP is unavailable', () => {
    vi.useFakeTimers();
    const { fixture, host, dialog } = createOpenDialog(null);

    dialog.form.patchValue(
      {
        name: 'Residencial Offline',
        street: 'Rua Manual',
        number: '10',
        neighborhood: 'Centro',
        city: 'Belo Horizonte',
        state: 'MG',
      },
      { emitEvent: false }
    );
    dialog.form.controls.zip_code.setValue('30130-001');

    vi.advanceTimersByTime(300);
    httpTesting
      .expectOne('https://viacep.com.br/ws/30130001/json/')
      .error(new ProgressEvent('error'));
    fixture.detectChanges();

    expect(dialog.cepLookupState()).toBe('unavailable');
    expect(dialog.form.controls.zip_code.hasError('cepNotFound')).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Não foi possível consultar o CEP agora. Preencha cidade e UF manualmente.'
    );

    const submitButton = (fixture.nativeElement as HTMLElement).querySelector(
      'button[type="submit"]'
    ) as HTMLButtonElement | null;
    expect(submitButton?.disabled).toBe(false);

    dialog.onSubmit();
    const createReq = httpTesting.expectOne('/api/v1/properties');
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body).toMatchObject({
      name: 'Residencial Offline',
      zip_code: '30130-001',
      city: 'Belo Horizonte',
      state: 'MG',
    });
    createReq.flush({
      ...EXISTING_PROPERTY,
      id: 'prop-new',
      name: 'Residencial Offline',
      zip_code: '30130-001',
      city: 'Belo Horizonte',
      state: 'MG',
    });
    fixture.detectChanges();

    expect(host.savedProperty()?.id).toBe('prop-new');
    expect(host.visible()).toBe(false);
  });

  it('preserves saved address in Edit mode without firing an automatic ViaCEP request', () => {
    vi.useFakeTimers();
    const { fixture, dialog } = createOpenDialog(EXISTING_PROPERTY);

    vi.advanceTimersByTime(500);
    httpTesting.expectNone('https://viacep.com.br/ws/01310100/json/');

    expect(dialog.cepLookupState()).toBe('idle');
    expect(dialog.form.controls.zip_code.value).toBe('01310-100');
    expect(dialog.form.controls.street.value).toBe('Av. Paulista Antiga');
    expect(dialog.form.controls.neighborhood.value).toBe('Bela Vista Custom');
    expect(dialog.form.controls.city.value).toBe('São Paulo');
    expect(dialog.form.controls.state.value).toBe('SP');

    // If user actively edits CEP, ViaCEP runs and updates city, UF, street, and neighborhood.
    dialog.form.controls.zip_code.setValue('80010-000');
    vi.advanceTimersByTime(300);
    httpTesting.expectOne('https://viacep.com.br/ws/80010000/json/').flush({
      cep: '80010-000',
      logradouro: 'Rua XV de Novembro',
      complemento: '',
      bairro: 'Centro',
      localidade: 'Curitiba',
      uf: 'PR',
    });
    fixture.detectChanges();

    expect(dialog.form.controls.city.value).toBe('Curitiba');
    expect(dialog.form.controls.state.value).toBe('PR');
    expect(dialog.form.controls.street.value).toBe('Rua XV de Novembro');
    expect(dialog.form.controls.neighborhood.value).toBe('Centro');
  });

  it('updates street, neighborhood, city, and state when user changes from one CEP to another', () => {
    vi.useFakeTimers();
    const { fixture, dialog } = createOpenDialog(null);

    dialog.form.controls.zip_code.setValue('20040-020');
    vi.advanceTimersByTime(300);
    httpTesting.expectOne('https://viacep.com.br/ws/20040020/json/').flush({
      cep: '20040-020',
      logradouro: 'Rua da Assembleia',
      complemento: '',
      bairro: 'Centro',
      localidade: 'Rio de Janeiro',
      uf: 'RJ',
    });
    fixture.detectChanges();

    expect(dialog.form.controls.street.value).toBe('Rua da Assembleia');
    expect(dialog.form.controls.neighborhood.value).toBe('Centro');

    dialog.form.controls.zip_code.setValue('01310-100');
    vi.advanceTimersByTime(300);
    httpTesting.expectOne('https://viacep.com.br/ws/01310100/json/').flush({
      cep: '01310-100',
      logradouro: 'Avenida Paulista',
      complemento: '',
      bairro: 'Bela Vista',
      localidade: 'São Paulo',
      uf: 'SP',
    });
    fixture.detectChanges();

    expect(dialog.form.controls.street.value).toBe('Avenida Paulista');
    expect(dialog.form.controls.neighborhood.value).toBe('Bela Vista');
    expect(dialog.form.controls.city.value).toBe('São Paulo');
    expect(dialog.form.controls.state.value).toBe('SP');
  });

  it('cancels in-flight ViaCEP request and resets lookup state when dialog closes', () => {
    vi.useFakeTimers();
    const { fixture, host, dialog } = createOpenDialog(null);

    dialog.form.controls.zip_code.setValue('01310-100');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    const inFlightReq = httpTesting.expectOne('https://viacep.com.br/ws/01310100/json/');
    expect(dialog.cepLookupState()).toBe('loading');

    host.visible.set(false);
    fixture.detectChanges();

    expect(inFlightReq.cancelled).toBe(true);
    expect(dialog.cepLookupState()).toBe('idle');
  });
});

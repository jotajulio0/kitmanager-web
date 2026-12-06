import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { UnitResponse } from '../../core/api/api-types';
import { UnitFormDialogComponent } from './unit-form-dialog.component';

const EXISTING_UNIT: UnitResponse = {
  id: 'unit-1',
  organization_id: 'org-1',
  property_id: 'prop-1',
  identifier: 'Apto 101',
  area_sqm: 32,
  is_furnished: true,
  base_rent_cents: 150_000,
  condo_fee_cents: 25_000,
  estimated_value_cents: 25_000_000,
  water_meter_code: 'W-1',
  electricity_meter_code: 'E-1',
  status: 'AVAILABLE',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

@Component({
  imports: [UnitFormDialogComponent],
  template: `
    <km-unit-form-dialog
      [visible]="visible()"
      [propertyId]="propertyId()"
      [unit]="unit()"
      (visibleChange)="visible.set($event)"
    />
  `,
})
class TestHostComponent {
  readonly visible = signal(false);
  readonly propertyId = signal<string | null>('prop-1');
  readonly unit = signal<UnitResponse | null>(null);
}

type UnitDialogInternals = UnitFormDialogComponent & {
  form: UnitFormDialogComponent['form'];
  onSubmit(): void;
};

describe('UnitFormDialogComponent valuation (estimated_value_cents)', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), MessageService],
    }).compileComponents();
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('sends estimated_value_cents = 0 when optional valuation input is empty', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();

    const dialog = fixture.debugElement.query(By.directive(UnitFormDialogComponent))
      .componentInstance as UnitDialogInternals;
    dialog.form.patchValue({
      identifier: 'Kitnet 02',
      area_sqm: 24,
      base_rent_brl: 'R$ 1.200,00',
      condo_fee_brl: 'R$ 100,00',
      estimated_value_brl: '',
    });

    dialog.onSubmit();

    const req = httpTesting.expectOne('/api/v1/properties/prop-1/units');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.estimated_value_cents).toBe(0);
    expect(req.request.body.base_rent_cents).toBe(120_000);
    req.flush(EXISTING_UNIT);
  });

  it('hydrates and submits integer estimated_value_cents without float drift on edit', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.unit.set(EXISTING_UNIT);
    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();

    const dialog = fixture.debugElement.query(By.directive(UnitFormDialogComponent))
      .componentInstance as UnitDialogInternals;
    expect(dialog.form.controls.estimated_value_brl.value).toBe('R$ 250.000,00');

    dialog.form.controls.estimated_value_brl.setValue('R$ 189.999,99');
    dialog.onSubmit();

    const req = httpTesting.expectOne('/api/v1/units/unit-1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.estimated_value_cents).toBe(18_999_999);
    req.flush({ ...EXISTING_UNIT, estimated_value_cents: 18_999_999 });
  });
});

import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { formatBrlInputRealtime, parseBrlInputToCents } from '../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from './brl-money-input.directive';

@Component({
  imports: [ReactiveFormsModule, KmBrlMoneyInputDirective],
  template: `
    <form [formGroup]="form">
      <input type="text" formControlName="amount" kmBrlMoneyInput />
    </form>
  `,
})
class TestHostComponent {
  readonly form = new FormGroup({
    amount: new FormControl('R$ 0,00', { nonNullable: true }),
  });
}

describe('KmBrlMoneyInputDirective & formatBrlInputRealtime', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();
  });

  function typeIntoInput(inputEl: HTMLInputElement, nextRawValue: string): void {
    inputEl.value = nextRawValue;
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('formats digits in real time on every keystroke so the comma shifts visibly', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const inputEl = (fixture.nativeElement as HTMLElement).querySelector('input') as HTMLInputElement;
    const control = fixture.componentInstance.form.controls.amount;

    // Simulate user typing: 1 -> 0 -> 0 -> 0 -> 0 -> 0 (R$ 1.000,00)
    const steps: [string, string, number][] = [
      ['R$ 0,001', 'R$ 0,01', 1],
      ['R$ 0,010', 'R$ 0,10', 10],
      ['R$ 0,100', 'R$ 1,00', 100],
      ['R$ 1,000', 'R$ 10,00', 1000],
      ['R$ 10,000', 'R$ 100,00', 10000],
      ['R$ 100,000', 'R$ 1.000,00', 100000],
    ];

    for (const [raw, expectedText, expectedCents] of steps) {
      typeIntoInput(inputEl, raw);
      fixture.detectChanges();

      expect(inputEl.value).toBe(expectedText);
      expect(control.value).toBe(expectedText);
      expect(parseBrlInputToCents(control.value)).toBe(expectedCents);
    }
  });

  it('handles backspace, clearing, and non-numeric characters cleanly in real time', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const inputEl = (fixture.nativeElement as HTMLElement).querySelector('input') as HTMLInputElement;
    const control = fixture.componentInstance.form.controls.amount;

    typeIntoInput(inputEl, 'R$ 1.000,0');
    expect(inputEl.value).toBe('R$ 100,00');
    expect(control.value).toBe('R$ 100,00');

    typeIntoInput(inputEl, 'R$ 100,00abc');
    expect(inputEl.value).toBe('R$ 100,00');
    expect(control.value).toBe('R$ 100,00');

    typeIntoInput(inputEl, '');
    expect(inputEl.value).toBe('R$ 0,00');
    expect(control.value).toBe('R$ 0,00');
  });

  it('clamps excessive digits and ignores leading zeros in formatBrlInputRealtime', () => {
    expect(formatBrlInputRealtime('')).toBe('R$ 0,00');
    expect(formatBrlInputRealtime('00000000000005')).toBe('R$ 0,05');
    expect(formatBrlInputRealtime('1250,50')).toBe('R$ 1.250,50');
    expect(formatBrlInputRealtime('999999999999999999')).toBe('R$ 99.999.999.999,99');
  });
});

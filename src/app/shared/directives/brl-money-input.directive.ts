import { Directive, ElementRef, HostListener, inject } from '@angular/core';
import { NgControl } from '@angular/forms';
import { formatBrlInputRealtime } from '../../core/utils/money.util';

/**
 * Real-time Brazilian Real (BRL) currency input mask directive.
 *
 * Formats digits as `R$ 0,00` on every keystroke so the user immediately sees
 * the decimal comma shift as they type (e.g., typing `1` -> `R$ 0,01`,
 * `1000` -> `R$ 10,00`, `100000` -> `R$ 1.000,00`).
 */
@Directive({
  selector: 'input[kmBrlMoneyInput]',
})
export class KmBrlMoneyInputDirective {
  private readonly elementRef = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });

  @HostListener('input')
  onInput(): void {
    this.applyFormat(true);
  }

  @HostListener('blur')
  onBlur(): void {
    this.applyFormat(false);
  }

  private applyFormat(moveCaretToEnd: boolean): void {
    const inputEl = this.elementRef.nativeElement;
    const formatted = formatBrlInputRealtime(inputEl.value);

    if (inputEl.value !== formatted) {
      inputEl.value = formatted;
    }

    const control = this.ngControl?.control;
    if (control && control.value !== formatted) {
      control.setValue(formatted, { emitEvent: true, emitModelToViewChange: false });
    }

    if (moveCaretToEnd) {
      try {
        inputEl.setSelectionRange(formatted.length, formatted.length);
      } catch {
        // Ignore selection range errors on unsupported input types/environments.
      }
    }
  }
}

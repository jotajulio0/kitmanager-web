import { Pipe, PipeTransform } from '@angular/core';
import { formatPhoneBr } from '../../core/utils/document.util';

@Pipe({
  name: 'phoneBr',
})
export class PhoneBrPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatPhoneBr(value);
  }
}

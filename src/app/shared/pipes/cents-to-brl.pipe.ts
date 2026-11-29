import { Pipe, PipeTransform } from '@angular/core';
import { formatCentsToBrl } from '../../core/utils/money.util';

@Pipe({
  name: 'centsToBrl',
})
export class CentsToBrlPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatCentsToBrl(value);
  }
}

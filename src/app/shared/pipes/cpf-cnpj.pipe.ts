import { Pipe, PipeTransform } from '@angular/core';
import { formatCpfCnpj } from '../../core/utils/document.util';

@Pipe({
  name: 'cpfCnpj',
})
export class CpfCnpjPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatCpfCnpj(value);
  }
}

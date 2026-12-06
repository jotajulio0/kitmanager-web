import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  EconomicIndexCode,
  ListEconomicIndicesResponse,
  SyncIndicesReport,
} from '../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

@Injectable({ providedIn: 'root' })
export class EconomicIndicesService {
  private readonly api = inject(ApiClientService);

  listIndices(index: EconomicIndexCode, months = 12): Observable<ListEconomicIndicesResponse> {
    return this.api.get<ListEconomicIndicesResponse>('/economic-indices', {
      params: { index, months },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  syncIndices(months = 24): Observable<SyncIndicesReport> {
    return this.api.post<SyncIndicesReport>('/economic-indices/sync', null, {
      params: { months },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}

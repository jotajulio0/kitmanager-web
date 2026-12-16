import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, finalize, of } from 'rxjs';
import { PropertyResponse } from '../../core/api/api-types';
import { PropertiesService } from '../properties/properties.service';

export interface PropertyFilterOption {
  label: string;
  value: string | null;
}

@Injectable({ providedIn: 'root' })
export class ReportsFilterStore {
  private readonly propertiesService = inject(PropertiesService);

  private readonly _properties = signal<readonly PropertyResponse[]>([]);
  private readonly _loadingProperties = signal(false);
  private readonly _loaded = signal(false);

  readonly selectedPropertyId = signal<string | null>(null);
  readonly properties = this._properties.asReadonly();
  readonly loadingProperties = this._loadingProperties.asReadonly();

  readonly propertyOptions = computed<PropertyFilterOption[]>(() => [
    { label: 'Todos os empreendimentos', value: null },
    ...this._properties().map((prop) => ({
      label: prop.name,
      value: prop.id,
    })),
  ]);

  ensurePropertiesLoaded(): void {
    if (this._loaded() || this._loadingProperties()) {
      return;
    }

    this._loadingProperties.set(true);
    this.propertiesService
      .listProperties(100, 0)
      .pipe(
        catchError(() => of({ data: [], limit: 100, offset: 0 })),
        finalize(() => this._loadingProperties.set(false)),
      )
      .subscribe((res) => {
        this._properties.set(res.data ?? []);
        this._loaded.set(true);
      });
  }

  setSelectedPropertyId(propertyId: string | null): void {
    this.selectedPropertyId.set(propertyId || null);
  }
}

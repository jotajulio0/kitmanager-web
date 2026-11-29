import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  AttachmentResponse,
  CreateUnitRequest,
  ListAttachmentsResponse,
  ListPropertiesResponse,
  ListUnitsResponse,
  PropertyRequest,
  PropertyResponse,
  UnitResponse,
  UnitStatus,
  UpdateUnitRequest,
} from '../../core/api/api-types';
import { AttachmentUploadEvent, AttachmentsService } from '../../core/api/attachments.service';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

export type UnitAttachmentCategory = 'INSPECTION_IN' | 'INSPECTION_OUT' | 'OTHER';

@Injectable({ providedIn: 'root' })
export class PropertiesService {
  private readonly api = inject(ApiClientService);
  private readonly attachments = inject(AttachmentsService);

  listProperties(limit = 100, offset = 0): Observable<ListPropertiesResponse> {
    return this.api.get<ListPropertiesResponse>('/properties', { params: { limit, offset } });
  }

  createProperty(payload: PropertyRequest): Observable<PropertyResponse> {
    return this.api.post<PropertyResponse>('/properties', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateProperty(id: string, payload: PropertyRequest): Observable<PropertyResponse> {
    return this.api.put<PropertyResponse>(`/properties/${id}`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deleteProperty(id: string): Observable<void> {
    return this.api.delete<void>(`/properties/${id}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listAllUnits(limit = 100, offset = 0): Observable<ListUnitsResponse> {
    return this.api.get<ListUnitsResponse>('/units', { params: { limit, offset } });
  }

  listPropertyUnits(
    propertyId: string,
    status?: UnitStatus | null,
    limit = 100,
    offset = 0
  ): Observable<ListUnitsResponse> {
    const params: Record<string, string | number> = { limit, offset };
    if (status) {
      params['status'] = status;
    }
    return this.api.get<ListUnitsResponse>(`/properties/${propertyId}/units`, { params });
  }

  createUnit(propertyId: string, payload: CreateUnitRequest): Observable<UnitResponse> {
    return this.api.post<UnitResponse>(`/properties/${propertyId}/units`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateUnit(id: string, payload: UpdateUnitRequest): Observable<UnitResponse> {
    return this.api.put<UnitResponse>(`/units/${id}`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deleteUnit(id: string): Observable<void> {
    return this.api.delete<void>(`/units/${id}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listUnitAttachments(unitId: string): Observable<ListAttachmentsResponse> {
    return this.api.get<ListAttachmentsResponse>(`/units/${unitId}/attachments`);
  }

  uploadUnitAttachment(
    unitId: string,
    file: File,
    category: UnitAttachmentCategory
  ): Observable<AttachmentUploadEvent> {
    return this.attachments.uploadMultipart(`/units/${unitId}/attachments`, file, category);
  }

  openAttachment(attachment: AttachmentResponse) {
    return this.attachments.openAttachment(attachment.id);
  }
}

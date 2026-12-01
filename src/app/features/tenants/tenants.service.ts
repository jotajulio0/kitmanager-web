import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  AttachmentResponse,
  CreatePortalAccessRequest,
  ListAttachmentsResponse,
  ListTenantsResponse,
  PortalAccessResponse,
  TenantHistoryResponse,
  TenantRequest,
  TenantResponse,
  UpdatePortalAccessRequest,
} from '../../core/api/api-types';
import { AttachmentUploadEvent, AttachmentsService } from '../../core/api/attachments.service';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

export type TenantDocumentCategory = 'ID_DOCUMENT' | 'INCOME_PROOF';

@Injectable({ providedIn: 'root' })
export class TenantsService {
  private readonly api = inject(ApiClientService);
  private readonly attachments = inject(AttachmentsService);

  listTenants(search = '', limit = 100, offset = 0): Observable<ListTenantsResponse> {
    const params: Record<string, string | number> = { limit, offset };
    const trimmed = search.trim();
    if (trimmed) {
      params['search'] = trimmed;
    }
    return this.api.get<ListTenantsResponse>('/tenants', { params });
  }

  getTenantHistory(id: string): Observable<TenantHistoryResponse> {
    return this.api.get<TenantHistoryResponse>(`/tenants/${id}/history`);
  }

  createTenant(payload: TenantRequest): Observable<TenantResponse> {
    return this.api.post<TenantResponse>('/tenants', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateTenant(id: string, payload: TenantRequest): Observable<TenantResponse> {
    return this.api.put<TenantResponse>(`/tenants/${id}`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deleteTenant(id: string): Observable<void> {
    return this.api.delete<void>(`/tenants/${id}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listTenantDocuments(id: string): Observable<ListAttachmentsResponse> {
    return this.api.get<ListAttachmentsResponse>(`/tenants/${id}/attachments`);
  }

  uploadTenantDocument(
    id: string,
    file: File,
    category: TenantDocumentCategory
  ): Observable<AttachmentUploadEvent> {
    return this.attachments.uploadMultipart(`/tenants/${id}/attachments`, file, category);
  }

  anonymizeTenant(id: string): Observable<TenantResponse> {
    return this.api.post<TenantResponse>(`/tenants/${id}/anonymize`, null, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getPortalAccess(tenantId: string): Observable<PortalAccessResponse> {
    return this.api.get<PortalAccessResponse>(`/tenants/${tenantId}/portal-access`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  createPortalAccess(
    tenantId: string,
    payload: CreatePortalAccessRequest
  ): Observable<PortalAccessResponse> {
    return this.api.post<PortalAccessResponse>(`/tenants/${tenantId}/portal-access`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updatePortalAccess(
    tenantId: string,
    payload: UpdatePortalAccessRequest
  ): Observable<PortalAccessResponse> {
    return this.api.patch<PortalAccessResponse>(`/tenants/${tenantId}/portal-access`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  revokePortalAccess(tenantId: string): Observable<void> {
    return this.api.delete<void>(`/tenants/${tenantId}/portal-access`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  openAttachment(attachment: AttachmentResponse) {
    return this.attachments.openAttachment(attachment.id);
  }
}

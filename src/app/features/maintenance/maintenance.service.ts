import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  CompleteTicketRequest,
  CreateTicketRequest,
  ListTicketAttachmentsResponse,
  ListTicketsResponse,
  PresignedURLResponse,
  TicketPriority,
  TicketResponse,
  TicketStatus,
  UpdateTicketRequest,
} from '../../core/api/api-types';
import { AttachmentsService } from '../../core/api/attachments.service';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

export interface TicketListFilters {
  propertyId?: string | null;
  unitId?: string | null;
  status?: TicketStatus | null;
  priority?: TicketPriority | null;
  limit?: number;
  offset?: number;
}

@Injectable({ providedIn: 'root' })
export class MaintenanceService {
  private readonly api = inject(ApiClientService);
  private readonly attachments = inject(AttachmentsService);

  listTickets(filters: TicketListFilters = {}): Observable<ListTicketsResponse> {
    const params: Record<string, string | number> = {
      limit: filters.limit ?? 100,
      offset: filters.offset ?? 0,
    };
    if (filters.propertyId) {
      params['property_id'] = filters.propertyId;
    }
    if (filters.unitId) {
      params['unit_id'] = filters.unitId;
    }
    if (filters.status) {
      params['status'] = filters.status;
    }
    if (filters.priority) {
      params['priority'] = filters.priority;
    }
    return this.api.get<ListTicketsResponse>('/tickets', { params });
  }

  createTicket(payload: CreateTicketRequest): Observable<TicketResponse> {
    return this.api.post<TicketResponse>('/tickets', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateTicket(id: string, payload: UpdateTicketRequest): Observable<TicketResponse> {
    return this.api.put<TicketResponse>(`/tickets/${id}`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deleteTicket(id: string): Observable<void> {
    return this.api.delete<void>(`/tickets/${id}`);
  }

  completeTicket(id: string, payload: CompleteTicketRequest): Observable<TicketResponse> {
    return this.api.patch<TicketResponse>(`/tickets/${id}/complete`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listTicketAttachments(ticketId: string): Observable<ListTicketAttachmentsResponse> {
    return this.api.get<ListTicketAttachmentsResponse>(`/tickets/${ticketId}/attachments`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  openAttachment(attachmentId: string): Observable<PresignedURLResponse> {
    return this.attachments.openAttachment(attachmentId);
  }
}

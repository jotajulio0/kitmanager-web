import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, filter, map, tap } from 'rxjs';
import { ApiClientService } from './api-client.service';
import { AttachmentCategory, AttachmentResponse, PresignedURLResponse } from './api-types';

export type AttachmentUploadEvent =
  | { type: 'progress'; percent: number }
  | { type: 'complete'; attachment: AttachmentResponse };

@Injectable({ providedIn: 'root' })
export class AttachmentsService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  getPresignedUrl(attachmentId: string): Observable<PresignedURLResponse> {
    return this.api.get<PresignedURLResponse>(`/attachments/${attachmentId}/presigned-url`);
  }

  openAttachment(attachmentId: string): Observable<PresignedURLResponse> {
    return this.getPresignedUrl(attachmentId).pipe(
      tap((res) => {
        if (typeof window !== 'undefined' && res.url) {
          window.open(res.url, '_blank', 'noopener,noreferrer');
        }
      })
    );
  }

  uploadMultipart(
    endpointPath: string,
    file: File,
    category: AttachmentCategory
  ): Observable<AttachmentUploadEvent> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('category', category);

    const url = endpointPath.startsWith('/api/v1/') ? endpointPath : `/api/v1${endpointPath}`;

    return this.http
      .post<AttachmentResponse>(url, formData, {
        reportProgress: true,
        observe: 'events',
      })
      .pipe(
        filter(
          (event) =>
            event.type === HttpEventType.UploadProgress || event.type === HttpEventType.Response
        ),
        map((event): AttachmentUploadEvent => {
          if (event.type === HttpEventType.UploadProgress) {
            const percent =
              event.total && event.total > 0
                ? Math.min(100, Math.round((event.loaded / event.total) * 100))
                : 50;
            return { type: 'progress', percent };
          }

          return {
            type: 'complete',
            attachment: event.body as AttachmentResponse,
          };
        })
      );
  }
}

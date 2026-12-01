import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { ApiResponse } from '../models/api.model';
import { CatalogStatus } from '../models/category.model';
import { EventImage, EventImagePayload } from '../models/event-image.model';

function extractList<T>(response: ApiResponse<T[]> | null | undefined): T[] {
  const data = response?.data;
  if (!Array.isArray(data)) throw new Error('INVALID_RESPONSE');
  return data;
}

function extractData<T>(response: ApiResponse<T> | null | undefined): T {
  const data = response?.data;
  if (data === undefined || data === null) throw new Error('INVALID_RESPONSE');
  return data;
}

@Injectable({ providedIn: 'root' })
export class EventImagesService {
  private readonly api = inject(ApiService);

  list(eventId?: string, includeDeleted = false): Observable<EventImage[]> {
    let params = new HttpParams();
    if (eventId) params = params.set('event', eventId);
    if (includeDeleted) params = params.set('includeDeleted', 'true');

    return this.api
      .get<ApiResponse<EventImage[]>>('event-images', params)
      .pipe(map((response) => extractList(response)));
  }

  create(payload: EventImagePayload): Observable<EventImage> {
    return this.api
      .post<ApiResponse<EventImage>>('event-images', payload)
      .pipe(map((response) => extractData(response)));
  }

  update(id: string, payload: Partial<EventImagePayload>): Observable<EventImage> {
    return this.api
      .patch<ApiResponse<EventImage>>(`event-images/${id}`, payload)
      .pipe(map((response) => extractData(response)));
  }

  setStatus(id: string, status: CatalogStatus): Observable<EventImage> {
    return this.api
      .patch<ApiResponse<EventImage>>(`event-images/${id}/status`, { status })
      .pipe(map((response) => extractData(response)));
  }

  remove(id: string): Observable<void> {
    return this.api.delete<void>(`event-images/${id}`);
  }

  restore(id: string): Observable<EventImage> {
    return this.api
      .patch<ApiResponse<EventImage>>(`event-images/${id}/restore`, {})
      .pipe(map((response) => extractData(response)));
  }
}

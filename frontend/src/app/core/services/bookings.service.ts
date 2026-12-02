import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { ApiResponse } from '../models/api.model';
import { Booking, BookingStatus } from '../models/booking.model';

function extractList(response: ApiResponse<Booking[]> | null | undefined): Booking[] {
  const data = response?.data;
  if (!Array.isArray(data)) throw new Error('INVALID_RESPONSE');
  return data;
}

function extractData(response: ApiResponse<Booking> | null | undefined): Booking {
  const data = response?.data;
  if (data === undefined || data === null) throw new Error('INVALID_RESPONSE');
  return data;
}

@Injectable({ providedIn: 'root' })
export class BookingsService {
  private readonly api = inject(ApiService);

  getMine(): Observable<Booking[]> {
    return this.api
      .get<ApiResponse<Booking[]>>('bookings/me')
      .pipe(map((response) => extractList(response)));
  }

  list(): Observable<Booking[]> {
    return this.api
      .get<ApiResponse<Booking[]>>('bookings')
      .pipe(map((response) => extractList(response)));
  }

  updateStatus(id: string, status: BookingStatus): Observable<Booking> {
    return this.api
      .patch<ApiResponse<Booking>>(`bookings/${id}/status`, { status })
      .pipe(map((response) => extractData(response)));
  }
}

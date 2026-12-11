import { Injectable, inject } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { ApiResponse } from '../models/api.model';
import { CheckoutPayload, Order } from '../models/order.model';

function extractData<T>(response: ApiResponse<T> | null | undefined): T {
  const data = response?.data;
  if (data === undefined || data === null) throw new Error('INVALID_RESPONSE');
  return data;
}

@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly api = inject(ApiService);

  checkout(payload: CheckoutPayload, idempotencyKey: string): Observable<Order> {
    return this.api
      .post<ApiResponse<Order>>(
        'checkout',
        payload,
        new HttpHeaders({ 'Idempotency-Key': idempotencyKey })
      )
      .pipe(map((response) => extractData(response)));
  }

  attachParticipants(orderId: string, participants: CheckoutPayload['participants']): Observable<Order> {
    return this.api
      .post<ApiResponse<Order>>(`checkout/${orderId}/participants`, { participants })
      .pipe(map((response) => extractData(response)));
  }
}

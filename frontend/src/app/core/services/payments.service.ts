import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { ApiResponse } from '../models/api.model';
import { Order, PaymentIntentResult } from '../models/order.model';

function extractData<T>(response: ApiResponse<T> | null | undefined): T {
  const data = response?.data;
  if (data === undefined || data === null) throw new Error('INVALID_RESPONSE');
  return data;
}

@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private readonly api = inject(ApiService);

  createIntent(orderId: string): Observable<PaymentIntentResult> {
    return this.api
      .post<ApiResponse<PaymentIntentResult>>(`payments/${orderId}/intent`, {})
      .pipe(map((response) => extractData(response)));
  }

  confirm(orderId: string): Observable<Order> {
    return this.api
      .post<ApiResponse<Order>>(`payments/${orderId}/confirm`, {})
      .pipe(map((response) => extractData(response)));
  }
}

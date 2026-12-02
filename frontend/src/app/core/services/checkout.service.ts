import { Injectable, inject } from '@angular/core';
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

  checkout(payload: CheckoutPayload): Observable<Order> {
    return this.api
      .post<ApiResponse<Order>>('checkout', payload)
      .pipe(map((response) => extractData(response)));
  }
}

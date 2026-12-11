import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { ApiResponse } from '../models/api.model';
import { Order } from '../models/order.model';

function extractData<T>(response: ApiResponse<T> | null | undefined): T {
  const data = response?.data;
  if (data === undefined || data === null) throw new Error('INVALID_RESPONSE');
  return data;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly api = inject(ApiService);

  listMine(): Observable<Order[]> {
    return this.api
      .get<ApiResponse<Order[]>>('orders')
      .pipe(map((response) => extractData(response) ?? []));
  }

  getById(id: string): Observable<Order> {
    return this.api
      .get<ApiResponse<Order>>(`orders/${id}`)
      .pipe(map((response) => extractData(response)));
  }

  cancelPending(id: string): Observable<Order> {
    return this.api
      .post<ApiResponse<Order>>(`orders/${id}/cancel`, {})
      .pipe(map((response) => extractData(response)));
  }
}

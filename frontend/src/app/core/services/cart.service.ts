import { Injectable, inject } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import {
  Observable,
  catchError,
  map,
  switchMap,
  throwError,
  timer
} from 'rxjs';
import { ApiService } from './api.service';
import { ApiResponse } from '../models/api.model';
import { Cart } from '../models/cart.model';

function extractCart(response: ApiResponse<Cart> | null | undefined): Cart {
  const data = response?.data;
  if (!data?._id) throw new Error('INVALID_RESPONSE');
  return data;
}

function errorCode(error: unknown): string | undefined {
  const body = error as { error?: { error?: { code?: string } } };
  return body?.error?.error?.code;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly api = inject(ApiService);

  get(): Observable<Cart> {
    return this.api.get<ApiResponse<Cart>>('cart').pipe(map(extractCart));
  }

  addItem(departureId: string, version: number): Observable<Cart> {
    const key = this.newIdempotencyKey();
    return this.execute(
      (currentVersion) =>
        this.api.post<ApiResponse<Cart>>(
          'cart/items',
          { departure: departureId, version: currentVersion },
          this.idempotencyHeaders(key)
        ),
      version
    );
  }

  decreaseItem(departureId: string, version: number): Observable<Cart> {
    const key = this.newIdempotencyKey();
    return this.execute(
      (currentVersion) =>
        this.api.patch<ApiResponse<Cart>>(
          `cart/items/${departureId}`,
          { delta: -1, version: currentVersion },
          this.idempotencyHeaders(key)
        ),
      version
    );
  }

  removeItem(departureId: string, version: number): Observable<Cart> {
    const key = this.newIdempotencyKey();
    return this.execute(
      (currentVersion) =>
        this.api.delete<ApiResponse<Cart>>(
          `cart/items/${departureId}?version=${currentVersion}`,
          this.idempotencyHeaders(key)
        ),
      version
    );
  }

  private newIdempotencyKey(): string {
    return globalThis.crypto.randomUUID();
  }

  private idempotencyHeaders(key: string): HttpHeaders {
    return new HttpHeaders({ 'Idempotency-Key': key });
  }

  /**
   * Reintenta como máximo dos veces reutilizando la MISMA clave:
   * - CART_VERSION_CONFLICT: recarga el carrito y usa la versión nueva.
   * - IDEMPOTENCY_IN_PROGRESS: vuelve a enviar la petición poco después.
   */
  private execute(
    request: (version: number) => Observable<ApiResponse<Cart>>,
    version: number,
    retries = 2
  ): Observable<Cart> {
    return request(version).pipe(
      map(extractCart),
      catchError((error: unknown) => {
        const code = errorCode(error);

        if (retries > 0 && code === 'CART_VERSION_CONFLICT') {
          return this.get().pipe(
            switchMap((cart) => this.execute(request, cart.version, retries - 1))
          );
        }

        if (retries > 0 && code === 'IDEMPOTENCY_IN_PROGRESS') {
          return timer(300).pipe(
            switchMap(() => this.execute(request, version, retries - 1))
          );
        }

        return throwError(() => error);
      })
    );
  }
}

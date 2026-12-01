import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { Cart } from '../models/cart.model';
import { Departure } from '../models/departure.model';
import { CartService } from '../services/cart.service';

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly service = inject(CartService);

  private readonly _cart = signal<Cart | null>(null);
  private readonly _loading = signal(false);
  private readonly _mutating = signal(false);
  private readonly _error = signal<string | null>(null);

  readonly cart = this._cart.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly totalProducts = computed(() => this._cart()?.total_products ?? 0);
  readonly totalPrice = computed(() => this._cart()?.total_price ?? 0);
  readonly departureCount = computed(() => this._cart()?.items?.length ?? 0);

  readonly reservedDepartureIds = computed(() => {
    const ids = (this._cart()?.items ?? []).map((item) => {
      const departure = item.departure as Departure | string;
      return typeof departure === 'string' ? departure : departure._id;
    });
    return new Set(ids);
  });

  isReserved(departureId: string): boolean {
    return this.reservedDepartureIds().has(departureId);
  }

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);

    try {
      this._cart.set(await firstValueFrom(this.service.get()));
    } catch {
      this._error.set('No se ha podido cargar el carrito.');
    } finally {
      this._loading.set(false);
    }
  }

  async add(departureId: string): Promise<boolean> {
    return this.increase(departureId);
  }

  async increase(departureId: string): Promise<boolean> {
    return this.mutate(
      () => this.service.addItem(departureId, this._cart()?.version ?? 0),
      'No se ha podido añadir la reserva al carrito.'
    );
  }

  async decrease(departureId: string): Promise<boolean> {
    return this.mutate(
      () => this.service.decreaseItem(departureId, this._cart()?.version ?? 0),
      'No se ha podido actualizar la reserva.'
    );
  }

  async remove(departureId: string): Promise<boolean> {
    return this.mutate(
      () => this.service.removeItem(departureId, this._cart()?.version ?? 0),
      'No se ha podido eliminar la reserva del carrito.'
    );
  }

  private async mutate(
    request: () => Observable<Cart>,
    errorMessage: string
  ): Promise<boolean> {
    if (this._mutating()) return false;

    this._mutating.set(true);
    this._error.set(null);

    try {
      this._cart.set(await firstValueFrom(request()));
      return true;
    } catch {
      this._error.set(errorMessage);
      return false;
    } finally {
      this._mutating.set(false);
    }
  }

  clear(): void {
    this._cart.set(null);
    this._loading.set(false);
    this._error.set(null);
  }
}

import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CatalogStatus } from '../models/category.model';
import { EventImage, EventImagePayload } from '../models/event-image.model';
import { EventImagesService } from '../services/event-images.service';

@Injectable({ providedIn: 'root' })
export class EventImagesStore {
  private readonly service = inject(EventImagesService);

  private readonly _images = signal<EventImage[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _loaded = signal(false);
  private _filter: { eventId?: string; includeDeleted: boolean } = {
    includeDeleted: false
  };

  readonly images = this._images.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly count = computed(() => this._images().length);

  async load(
    force = false,
    eventId?: string,
    includeDeleted = false
  ): Promise<void> {
    const sameFilter =
      this._filter.eventId === eventId &&
      this._filter.includeDeleted === includeDeleted;

    if (this._loaded() && !force && sameFilter) return;

    this._filter = { eventId, includeDeleted };
    this._loading.set(true);
    this._error.set(null);

    try {
      this._images.set(
        await firstValueFrom(this.service.list(eventId, includeDeleted))
      );
      this._loaded.set(true);
    } catch (error) {
      this._error.set('No se han podido cargar las imágenes.');
      throw error;
    } finally {
      this._loading.set(false);
    }
  }

  async create(payload: EventImagePayload): Promise<EventImage> {
    const image = await firstValueFrom(this.service.create(payload));
    if (this.matchesFilter(image)) {
      this._images.update((items) => [...items, image]);
    }
    this._error.set(null);
    return image;
  }

  async update(id: string, payload: Partial<EventImagePayload>): Promise<EventImage> {
    const image = await firstValueFrom(this.service.update(id, payload));
    this.patch(image);
    return image;
  }

  async setStatus(id: string, status: CatalogStatus): Promise<EventImage> {
    const image = await firstValueFrom(this.service.setStatus(id, status));
    this.patch(image);
    return image;
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.service.remove(id));

    // DELETE devuelve 204: refrescamos si la vista incluye imágenes borradas.
    if (this._filter.includeDeleted) {
      await this.reload();
    } else {
      this._images.update((items) => items.filter((item) => item._id !== id));
    }
    this._error.set(null);
  }

  async restore(id: string): Promise<EventImage> {
    const image = await firstValueFrom(this.service.restore(id));
    this.patch(image);
    return image;
  }

  reset(): void {
    this._images.set([]);
    this._loading.set(false);
    this._error.set(null);
    this._loaded.set(false);
    this._filter = { includeDeleted: false };
  }

  private async reload(): Promise<void> {
    await this.load(true, this._filter.eventId, this._filter.includeDeleted);
  }

  private patch(image: EventImage): void {
    this._images.update((items) =>
      items.map((item) => (item._id === image._id ? image : item))
    );
    this._error.set(null);
  }

  private matchesFilter(image: EventImage): boolean {
    const { eventId, includeDeleted } = this._filter;
    return (
      (!eventId || image.event === eventId) &&
      (includeDeleted || !image.deleted_at)
    );
  }
}

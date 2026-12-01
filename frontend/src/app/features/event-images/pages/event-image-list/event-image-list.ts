import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import Swal from 'sweetalert2';
import { EventImage, EventImagePayload } from '../../../../core/models/event-image.model';
import { EventSummary } from '../../../../core/models/event.model';
import { AuthService } from '../../../../core/services/auth.service';
import { EventsService } from '../../../../core/services/events.service';
import { EventImagesStore } from '../../../../core/stores/event-images.store';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { Modal } from '../../../../shared/components/modal/modal';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import { EventImageForm } from '../../components/event-image-form/event-image-form';

@Component({
  selector: 'app-event-image-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SkeletonLoader,
    EmptyState,
    ErrorState,
    Modal,
    EventImageForm
  ],
  template: `
    <section class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="text-2xl font-semibold text-[#F5F0E6]">Imágenes de eventos</h1>
          <p class="mt-1 text-sm text-[#A99C8E]">
            {{ images().length }} imágenes registradas
          </p>
        </div>

        @if (isAdmin()) {
          <button type="button" class="button-primary" (click)="openCreate()">
            + Subir imagen
          </button>
        }
      </div>

      <div class="mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label class="form-label" for="image-event-filter">Evento</label>
          <select
            id="image-event-filter"
            class="form-input"
            [value]="eventFilter()"
            (change)="onEventFilterChange($event)"
          >
            <option value="">Todos los eventos</option>
            @for (event of events(); track event._id) {
              <option [value]="event._id">{{ event.name }}</option>
            }
          </select>
        </div>

        <label class="flex items-center gap-2 pb-2 text-sm text-[#A99C8E]">
          <input
            type="checkbox"
            [checked]="includeDeleted()"
            (change)="onIncludeDeletedChange($event)"
          />
          Mostrar eliminadas
        </label>
      </div>

      @if (loading()) {
        <app-skeleton-loader [count]="6" />
      } @else if (error()) {
        <app-error-state [message]="error()!" (retry)="load()" />
      } @else if (images().length === 0) {
        <app-empty-state
          title="No hay imágenes"
          message="Todavía no hay imágenes para este filtro."
        />
      } @else {
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (image of images(); track image._id) {
            <figure
              class="overflow-hidden rounded-2xl border border-[#4A3827] bg-[#24170F]"
              [class.opacity-60]="image.deleted_at"
            >
              <img
                [src]="image.url"
                [alt]="image.alt || 'Imagen de evento'"
                class="h-44 w-full object-cover"
              />
              <figcaption class="p-4">
                <p class="text-sm font-medium text-[#F5F0E6]">
                  {{ image.alt || 'Sin texto alternativo' }}
                </p>
                <p class="mt-1 text-xs text-gray-500">
                  {{ eventName(image) }} · Posición: {{ image.position }}
                </p>

                <div class="mt-3 flex flex-wrap gap-2 text-xs">
                  @if (image.isCover) {
                    <span class="rounded-full bg-[#3B2E1C] px-2.5 py-1 text-[#E0BD78]">
                      Portada
                    </span>
                  }
                  <span
                    [class]="
                      (image.status ?? 'active') === 'active'
                        ? 'rounded-full bg-[#2E3A22] px-2.5 py-1 text-[#D6E0B8]'
                        : 'rounded-full bg-[#3A211A] px-2.5 py-1 text-[#F0BDB2]'
                    "
                  >
                    {{ (image.status ?? 'active') === 'active' ? 'Activa' : 'Inactiva' }}
                  </span>
                  @if (image.deleted_at) {
                    <span class="rounded-full bg-[#3A211A] px-2.5 py-1 text-[#F0BDB2]">
                      Eliminada
                    </span>
                  }
                </div>

                @if (isAdmin()) {
                  <div class="mt-4 flex flex-wrap gap-2">
                    @if (image.deleted_at) {
                      <button
                        type="button"
                        class="button-secondary"
                        [disabled]="pendingId() !== null"
                        (click)="restore(image)"
                      >
                        Restaurar
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="button-secondary"
                        [disabled]="pendingId() !== null"
                        (click)="openEdit(image)"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        class="button-secondary"
                        [disabled]="pendingId() !== null"
                        (click)="toggleStatus(image)"
                      >
                        {{ (image.status ?? 'active') === 'active' ? 'Desactivar' : 'Activar' }}
                      </button>
                      <button
                        type="button"
                        class="button-secondary"
                        [disabled]="pendingId() !== null"
                        (click)="remove(image)"
                      >
                        Eliminar
                      </button>
                    }
                  </div>
                }
              </figcaption>
            </figure>
          }
        </div>
      }

      <app-modal
        [open]="showForm()"
        [title]="editing() ? 'Editar imagen' : 'Subir imagen'"
        (closed)="closeForm()"
      >
        @if (showForm()) {
          <app-event-image-form
            [events]="events()"
            [image]="editing()"
            (formSubmit)="save($event)"
            (cancelled)="closeForm()"
          />
        }
      </app-modal>
    </section>
  `
})
export class EventImageList implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly eventsService = inject(EventsService);

  protected readonly store = inject(EventImagesStore);

  protected readonly isAdmin = this.auth.isAdmin;
  protected readonly images = this.store.images;
  protected readonly loading = this.store.loading;
  protected readonly error = this.store.error;

  protected readonly events = signal<EventSummary[]>([]);
  protected readonly eventFilter = signal('');
  protected readonly includeDeleted = signal(false);
  protected readonly pendingId = signal<string | null>(null);
  protected readonly showForm = signal(false);
  protected readonly editing = signal<EventImage | null>(null);

  ngOnInit(): void {
    void this.loadEvents();
    this.load();
  }

  protected eventName(image: EventImage): string {
    return this.events().find((event) => event._id === image.event)?.name ?? 'Evento';
  }

  protected onEventFilterChange(event: Event): void {
    this.eventFilter.set((event.target as HTMLSelectElement).value);
    this.load();
  }

  protected onIncludeDeletedChange(event: Event): void {
    this.includeDeleted.set((event.target as HTMLInputElement).checked);
    this.load();
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.showForm.set(true);
  }

  protected openEdit(image: EventImage): void {
    this.editing.set(image);
    this.showForm.set(true);
  }

  protected closeForm(): void {
    this.showForm.set(false);
    this.editing.set(null);
  }

  protected async save(payload: EventImagePayload): Promise<void> {
    const current = this.editing();
    if (this.pendingId()) return;

    this.pendingId.set(current?._id ?? 'new');

    try {
      if (current) {
        await this.store.update(current._id, payload);
      } else {
        await this.store.create(payload);
      }
      this.closeForm();
    } catch {
      // El interceptor global muestra el error de la API.
    } finally {
      this.pendingId.set(null);
    }
  }

  protected async toggleStatus(image: EventImage): Promise<void> {
    if (this.pendingId()) return;

    this.pendingId.set(image._id);

    try {
      await this.store.setStatus(
        image._id,
        (image.status ?? 'active') === 'active' ? 'inactive' : 'active'
      );
    } catch {
      // El interceptor global muestra el error de la API.
    } finally {
      this.pendingId.set(null);
    }
  }

  protected async restore(image: EventImage): Promise<void> {
    if (this.pendingId()) return;

    this.pendingId.set(image._id);

    try {
      await this.store.restore(image._id);
    } catch {
      // El interceptor global muestra el error de la API.
    } finally {
      this.pendingId.set(null);
    }
  }

  protected async remove(image: EventImage): Promise<void> {
    if (this.pendingId()) return;

    const result = await Swal.fire({
      title: '¿Eliminar imagen?',
      text: 'Podrás restaurarla desde el listado con "Mostrar eliminadas".',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar'
    });

    if (!result.isConfirmed) return;

    this.pendingId.set(image._id);

    try {
      await this.store.remove(image._id);
    } catch {
      // El interceptor global muestra el error de la API.
    } finally {
      this.pendingId.set(null);
    }
  }

  protected async load(): Promise<void> {
    try {
      await this.store.load(
        true,
        this.eventFilter() || undefined,
        this.includeDeleted()
      );
    } catch {
      // El store expone el error de carga a la vista.
    }
  }

  private async loadEvents(): Promise<void> {
    try {
      this.events.set(await firstValueFrom(this.eventsService.list()));
    } catch {
      this.events.set([]);
    }
  }
}

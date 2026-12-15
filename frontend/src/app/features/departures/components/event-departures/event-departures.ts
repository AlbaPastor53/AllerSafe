import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked
} from '@angular/core';
import Swal from 'sweetalert2';
import {
  DEPARTURE_STATUS_LABELS,
  Departure,
  DeparturePayload,
  DepartureStatus,
  departureAvailableSpots
} from '../../../../core/models/departure.model';
import { Event } from '../../../../core/models/event.model';
import { DeparturesStore } from '../../../../core/stores/departures.store';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { Modal } from '../../../../shared/components/modal/modal';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import {
  formatDate,
  formatPrice,
  formatTime
} from '../../../../shared/utils/format.util';
import { DepartureForm } from '../departure-form/departure-form';

@Component({
  selector: 'app-event-departures',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SkeletonLoader,
    EmptyState,
    ErrorState,
    Modal,
    DepartureForm
  ],
  template: `
    <section class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold text-[#F5F0E6]">Salidas</h2>
          <p class="mt-1 text-sm text-[#A99C8E]">
            {{ visibleDepartures().length }} salidas programadas
          </p>
        </div>

        @if (canManage()) {
          <button type="button" class="button-primary" (click)="openCreate()">
            + Nueva salida
          </button>
        }
      </div>

      @if (store.loading()) {
        <app-skeleton-loader tone="dark" [count]="2" />
      } @else if (store.error()) {
        <app-error-state
          tone="dark"
          [message]="store.error()!"
          (retry)="reload()"
        />
      } @else if (visibleDepartures().length === 0) {
        <app-empty-state
          tone="dark"
          title="Sin salidas"
          [message]="
            canManage()
              ? 'Todavía no hay salidas para este evento. Crea la primera.'
              : 'Este evento todavía no tiene salidas disponibles.'
          "
        />
      } @else {
        <div class="space-y-3">
          @for (departure of visibleDepartures(); track departure._id) {
            <article class="rounded-xl border border-[#4A3827]/60 bg-[#1E140D] px-4 py-3">
              <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div class="min-w-0">
                  <p class="text-sm text-[#F5F0E6]">
                    <span class="text-[#8E7F6F]">↳</span>
                    {{ formatDate(departure.start_datetime) }} ·
                    {{ formatTime(departure.start_datetime) }}
                    <span class="text-[#8E7F6F]">
                      → {{ formatTime(departure.end_datetime) }}
                    </span>
                  </p>
                  <p class="mt-1 text-xs text-[#A99C8E]">
                    Plazas: {{ departure.booked_participants }}/{{ departure.capacity }}
                    <span class="text-[#8E7F6F]">
                      · Disponibles: {{ availableSpots(departure) }}
                    </span>
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-2 sm:justify-end">
                  <span [class]="statusClass(departure)">
                    {{ statusLabel(departure) }}
                  </span>
                  <span class="text-sm font-medium text-[#E0BD78]">
                    {{ formatPrice(departure.price) }}
                  </span>
                </div>
              </div>

              @if (canManage()) {
                <div class="mt-3 flex flex-wrap gap-2 border-t border-[#4A3827]/60 pt-3">
                  <button
                    type="button"
                    class="button-secondary"
                    [disabled]="pendingId() === departure._id"
                    (click)="openEdit(departure)"
                  >
                    Editar
                  </button>

                  @if (departure.status === 'cancelled') {
                    <button
                      type="button"
                      class="button-secondary"
                      [disabled]="pendingId() === departure._id"
                      (click)="activate(departure)"
                    >
                      Activar
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="button-danger"
                      [disabled]="pendingId() === departure._id"
                      (click)="cancel(departure)"
                    >
                      Cancelar
                    </button>
                  }

                  <button
                    type="button"
                    class="button-danger"
                    [disabled]="pendingId() === departure._id"
                    (click)="remove(departure)"
                  >
                    Eliminar
                  </button>
                </div>
              }
            </article>
          }
        </div>
      }
    </section>

    <app-modal
      [open]="showForm()"
      [title]="editing() ? 'Editar salida' : 'Nueva salida'"
      (closed)="closeForm()"
    >
      @if (showForm()) {
        <app-departure-form
          [departure]="editing()"
          [events]="[event()]"
          [defaultEventId]="event()._id"
          (formSubmit)="save($event)"
          (cancelled)="closeForm()"
        />
      }
    </app-modal>
  `
})
export class EventDepartures {
  protected readonly store = inject(DeparturesStore);

  readonly event = input.required<Event>();
  readonly canManage = input(false);

  protected readonly showForm = signal(false);
  protected readonly editing = signal<Departure | null>(null);
  protected readonly pendingId = signal<string | null>(null);

  protected readonly formatDate = formatDate;
  protected readonly formatTime = formatTime;
  protected readonly formatPrice = formatPrice;
  protected readonly availableSpots = departureAvailableSpots;

  protected readonly visibleDepartures = computed(() => {
    const eventId = this.event()._id;

    return this.store
      .departures()
      .filter((departure) => this.departureEventId(departure) === eventId)
      .filter(
        (departure) =>
          this.canManage() ||
          (departure.is_active &&
            departure.status !== 'cancelled')
      )
      .sort(
        (a, b) =>
          new Date(a.start_datetime).getTime() -
          new Date(b.start_datetime).getTime()
      );
  });

  constructor() {
    effect(() => {
      const eventId = this.event()._id;
      untracked(() => this.reload(eventId));
    });
  }

  protected reload(eventId = this.event()._id): void {
    void this.store.load({ event: eventId }, true).catch(() => undefined);
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.showForm.set(true);
  }

  protected openEdit(departure: Departure): void {
    this.editing.set(departure);
    this.showForm.set(true);
  }

  protected closeForm(): void {
    this.showForm.set(false);
    this.editing.set(null);
  }

  protected async save(payload: DeparturePayload): Promise<void> {
    const current = this.editing();

    try {
      if (current) {
        await this.store.update(current._id, payload);
      } else {
        await this.store.create(payload);
      }

      this.closeForm();
    } catch {
      // El interceptor global muestra el error de la API.
    }
  }

  protected async cancel(departure: Departure): Promise<void> {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'Cancelar salida',
      text: 'La salida dejará de estar disponible para los clientes.',
      showCancelButton: true,
      confirmButtonText: 'Sí, cancelar',
      cancelButtonText: 'Volver',
      confirmButtonColor: '#FF385C'
    });

    if (result.isConfirmed) {
      await this.changeStatus(departure, 'cancelled');
    }
  }

  protected async activate(departure: Departure): Promise<void> {
    await this.changeStatus(departure, 'scheduled');
  }

  protected async remove(departure: Departure): Promise<void> {
    const result = await Swal.fire({
      icon: 'warning',
      title: '¿Eliminar salida?',
      text: `La salida del ${formatDate(departure.start_datetime)} dejará de aparecer en la lista.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#FF385C'
    });

    if (!result.isConfirmed) return;

    this.pendingId.set(departure._id);

    try {
      await this.store.remove(departure._id);
    } catch {
      // El interceptor global muestra el error de la API.
    } finally {
      this.pendingId.set(null);
    }
  }

  protected statusLabel(departure: Departure): string {
    return DEPARTURE_STATUS_LABELS[departure.status] ?? departure.status;
  }

  protected statusClass(departure: Departure): string {
    const base = 'rounded-full px-2.5 py-1 text-xs';

    if (departure.status === 'cancelled') {
      return `${base} bg-[#3A211A] text-[#F0BDB2]`;
    }

    if (departure.status === 'full') {
      return `${base} bg-[#3B2E1C] text-[#E0BD78]`;
    }

    if (departure.status === 'completed') {
      return `${base} bg-[#332A20] text-[#A99C8E]`;
    }

    return `${base} bg-[#2E3A22] text-[#D6E0B8]`;
  }

  private async changeStatus(
    departure: Departure,
    status: DepartureStatus
  ): Promise<void> {
    if (this.pendingId()) return;

    this.pendingId.set(departure._id);

    try {
      await this.store.setStatus(departure._id, status);
    } catch {
      // El interceptor global muestra el error de la API.
    } finally {
      this.pendingId.set(null);
    }
  }

  private departureEventId(departure: Departure): string {
    return typeof departure.event === 'string'
      ? departure.event
      : departure.event._id;
  }
}

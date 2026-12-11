import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  Booking,
  BookingStatus,
  bookingDeparture,
  bookingEventName,
  bookingEventSlug,
  bookingOrder,
  bookingParticipantName,
  bookingUserEmail,
  bookingUserName
} from '../../../../core/models/booking.model';
import { ORDER_STATUS_LABELS, OrderStatus } from '../../../../core/models/order.model';
import { BookingsService } from '../../../../core/services/bookings.service';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import {
  formatDate,
  formatPrice,
  formatTime
} from '../../../../shared/utils/format.util';

interface BookingGroup {
  key: string;
  eventName: string;
  departure: NonNullable<ReturnType<typeof bookingDeparture>>;
  bookings: Booking[];
}

@Component({
  selector: 'app-booking-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SkeletonLoader, ErrorState, EmptyState],
  template: `
    <section class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold text-[#F5F0E6]">Reservas</h1>
          <p class="mt-1 text-sm text-[#A99C8E]">
            {{ bookings().length }} reservas registradas
          </p>
        </div>

        <div class="w-full max-w-md">
          <label class="form-label" for="booking-event-filter">Filtrar por experiencia</label>
          <select
            id="booking-event-filter"
            class="form-input"
            [value]="selectedEvent()"
            (change)="selectedEvent.set($any($event.target).value)"
          >
            <option value="">Todas las experiencias</option>
            @for (eventName of eventOptions(); track eventName) {
              <option [value]="eventName">{{ eventName }}</option>
            }
          </select>
        </div>
      </div>

      @if (loading()) {
        <app-skeleton-loader [count]="5" />
      } @else if (error()) {
        <app-error-state [message]="error()!" (retry)="load()" />
      } @else if (bookings().length === 0) {
        <app-empty-state
          title="No hay reservas"
          message="Todavía no se ha realizado ninguna reserva."
        />
      } @else {
        @if (statusError()) {
          <p
            role="alert"
            class="mb-4 rounded-xl border border-[#7A4A3C] bg-[#3A211A] px-3 py-2 text-sm text-[#F0BDB2]"
          >
            {{ statusError() }}
          </p>
        }

        <p class="mb-4 text-sm text-[#A99C8E]">
          Mostrando {{ filteredBookingsCount() }} reservas en {{ groupedBookings().length }} salida(s)
          @if (selectedEvent()) {
            <span>para <strong class="text-[#F5F0E6]">{{ selectedEvent() }}</strong>.</span>
            <button type="button" class="ml-2 text-[#E0BD78] underline" (click)="selectedEvent.set('')">Quitar filtro</button>
          }
        </p>

        @if (groupedBookings().length === 0) {
          <app-empty-state
            title="No hay reservas para esta experiencia"
            message="Prueba con otra experiencia o quita el filtro."
          />
        } @else {
        <div class="space-y-4">
          @for (group of groupedBookings(); track group.key) {
            <section class="overflow-hidden rounded-2xl border border-[#4A3827] bg-[#24170F]">
              <header class="border-b border-[#4A3827] px-5 py-4">
                <h2 class="font-semibold text-[#F5F0E6]">{{ group.eventName }}</h2>
                <p class="mt-1 text-sm text-[#A99C8E]">
                  Salida: {{ formatDate(group.departure.start_datetime) }} ·
                  {{ formatTime(group.departure.start_datetime) }} ·
                  {{ group.departure.booked_participants }}/{{ group.departure.capacity }} plazas
                </p>
              </header>
              <div class="divide-y divide-[#4A3827]">
          @for (booking of group.bookings; track booking._id) {
            <article class="p-5">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  @if (bookingEventSlug(booking); as slug) {
                    <a
                      [routerLink]="['/shop', slug]"
                      class="font-semibold text-[#F5F0E6] transition-colors hover:text-[#E0BD78] hover:underline"
                    >
                      {{ bookingEventName(booking) }}
                    </a>
                  } @else {
                    <h2 class="font-semibold text-[#F5F0E6]">
                      {{ bookingEventName(booking) }}
                    </h2>
                  }

                  <p class="mt-1 text-sm text-[#A99C8E]">
                    Participante: {{ bookingParticipantName(booking) }}
                  </p>
                  <p class="text-sm text-[#A99C8E]">
                    Usuario: {{ bookingUserName(booking) }}
                    @if (bookingUserEmail(booking)) {
                      <span>· {{ bookingUserEmail(booking) }}</span>
                    }
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <span [class]="statusClass(booking.status)">
                    {{ BOOKING_STATUS_LABELS[booking.status] }}
                  </span>

                  <select
                    class="form-input w-auto py-1 text-sm"
                    [value]="booking.status"
                    [disabled]="pendingId() === booking._id"
                    (change)="changeStatus(booking, $event)"
                  >
                    @for (status of BOOKING_STATUSES; track status) {
                      <option [value]="status">
                        {{ BOOKING_STATUS_LABELS[status] }}
                      </option>
                    }
                  </select>
                </div>
              </div>

              @if (bookingDeparture(booking); as departure) {
                <div class="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p class="text-xs text-[#8E7F6F]">Fecha y hora</p>
                    <strong class="text-[#F5F0E6]">
                      {{ formatDate(departure.start_datetime) }} ·
                      {{ formatTime(departure.start_datetime) }}
                    </strong>
                  </div>

                  <div>
                    <p class="text-xs text-[#8E7F6F]">Importe</p>
                    <strong class="text-[#E0BD78]">
                      {{ formatPrice(booking.amount) }}
                    </strong>
                  </div>

                  <div>
                    <p class="text-xs text-[#8E7F6F]">Pedido</p>
                    @if (bookingOrder(booking); as order) {
                      <strong class="text-[#F5F0E6]">{{ order._id }}</strong>
                      <p class="text-[#A99C8E]">
                        {{ formatPrice(order.amount) }} ·
                        {{ orderStatusLabel(order.status) }}
                      </p>
                    } @else {
                      <strong class="text-[#F5F0E6]">-</strong>
                    }
                  </div>

                  <div>
                    <p class="text-xs text-[#8E7F6F]">Plazas de la salida</p>
                    <strong class="text-[#F5F0E6]">
                      {{ departure.booked_participants }}/{{ departure.capacity }}
                    </strong>
                    <p class="text-[#A99C8E]">
                      {{ availableSpots(departure.capacity, departure.booked_participants) }}
                      disponibles
                    </p>
                  </div>
                </div>
              }

              @if (booking.participant.allergies.length > 0) {
                <p class="mt-3 text-sm text-[#A99C8E]">
                  Alergias: {{ booking.participant.allergies.join(', ') }}
                </p>
              }

              @if (booking.participant.dietary_restrictions.length > 0) {
                <p class="mt-1 text-sm text-[#A99C8E]">
                  Restricciones:
                  {{ booking.participant.dietary_restrictions.join(', ') }}
                </p>
              }

              @if (booking.participant.notes) {
                <p class="mt-1 text-sm text-[#A99C8E]">
                  Notas: {{ booking.participant.notes }}
                </p>
              }
            </article>
          }
              </div>
            </section>
          }
        </div>
        }
      }
    </section>
  `
})
export class BookingList implements OnInit {
  private readonly service = inject(BookingsService);

  protected readonly bookings = signal<Booking[]>([]);
  protected readonly selectedEvent = signal('');

  protected readonly eventOptions = computed(() => {
    const names = new Set<string>();
    for (const booking of this.bookings()) {
      const name = bookingEventName(booking);
      if (name) names.add(name);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  });

  protected readonly groupedBookings = computed<BookingGroup[]>(() => {
    const groups = new Map<string, BookingGroup>();
    const selected = this.selectedEvent();

    for (const booking of this.bookings()) {
      const departure = this.bookingDeparture(booking);
      if (!departure) continue;

      const eventName = bookingEventName(booking);
      if (selected && eventName !== selected) continue;

      const key = `${eventName}-${departure._id}`;
      const existing = groups.get(key);
      if (existing) {
        existing.bookings.push(booking);
      } else {
        groups.set(key, {
          key,
          eventName,
          departure,
          bookings: [booking]
        });
      }
    }

    return [...groups.values()];
  });

  protected readonly filteredBookingsCount = computed(() =>
    this.groupedBookings().reduce((total, group) => total + group.bookings.length, 0)
  );
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly statusError = signal<string | null>(null);
  protected readonly pendingId = signal<string | null>(null);

  protected readonly BOOKING_STATUSES = BOOKING_STATUSES;
  protected readonly BOOKING_STATUS_LABELS = BOOKING_STATUS_LABELS;
  protected readonly bookingEventName = bookingEventName;
  protected readonly bookingEventSlug = bookingEventSlug;
  protected readonly bookingParticipantName = bookingParticipantName;
  protected readonly bookingDeparture = bookingDeparture;
  protected readonly bookingOrder = bookingOrder;
  protected readonly bookingUserName = bookingUserName;
  protected readonly bookingUserEmail = bookingUserEmail;
  protected readonly formatDate = formatDate;
  protected readonly formatTime = formatTime;
  protected readonly formatPrice = formatPrice;

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      this.bookings.set(await firstValueFrom(this.service.list()));
    } catch {
      this.error.set('No se han podido cargar las reservas.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async changeStatus(booking: Booking, event: Event): Promise<void> {
    if (this.pendingId()) return;

    const status = (event.target as HTMLSelectElement).value as BookingStatus;
    if (status === booking.status) return;

    this.pendingId.set(booking._id);
    this.statusError.set(null);

    try {
      const updated = await firstValueFrom(
        this.service.updateStatus(booking._id, status)
      );

      this.bookings.set(
        this.bookings().map((current) =>
          current._id === booking._id ? updated : current
        )
      );
    } catch {
      this.statusError.set(
        'No se ha podido actualizar el estado de la reserva.'
      );
    } finally {
      this.pendingId.set(null);
    }
  }

  protected availableSpots(capacity: number, booked: number): number {
    return Math.max(0, capacity - booked);
  }

  protected orderStatusLabel(status: string): string {
    return ORDER_STATUS_LABELS[status as OrderStatus] ?? status;
  }

  protected statusClass(status: BookingStatus): string {
    if (status === 'cancelled') {
      return 'rounded-full bg-[#3A211A] px-2.5 py-1 text-xs text-[#F0BDB2]';
    }

    if (status === 'completed') {
      return 'rounded-full bg-[#3B2E1C] px-2.5 py-1 text-xs text-[#E0BD78]';
    }

    if (status === 'pending') {
      return 'rounded-full bg-[#3B2E1C] px-2.5 py-1 text-xs text-[#E0BD78]';
    }

    return 'rounded-full bg-[#2E3A22] px-2.5 py-1 text-xs text-[#D6E0B8]';
  }
}

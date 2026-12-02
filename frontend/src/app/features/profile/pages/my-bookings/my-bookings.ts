import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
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

@Component({
  selector: 'app-my-bookings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SkeletonLoader, ErrorState, EmptyState],
  template: `
    <section class="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-sm font-semibold uppercase tracking-wider text-brand">
            Perfil
          </p>
          <h1 class="mt-2 text-3xl font-semibold">Mis reservas</h1>
          <p class="mt-1 text-sm text-[#A99C8E]">
            Consulta las plazas que has reservado y su estado.
          </p>
        </div>

        <a routerLink="/profile" class="button-secondary">Volver al perfil</a>
      </div>

      @if (loading()) {
        <app-skeleton-loader tone="dark" [count]="4" />
      } @else if (error()) {
        <app-error-state
          tone="dark"
          [message]="error() ?? ''"
          (retry)="load()"
        />
      } @else if (bookings().length === 0) {
        <app-empty-state
          tone="dark"
          title="Todavía no tienes reservas"
          message="Reserva una salida desde la tienda y aparecerá aquí."
        >
          <a routerLink="/shop" class="button-primary">Ir a la tienda</a>
        </app-empty-state>
      } @else {
        <div class="space-y-4">
          @for (booking of bookings(); track booking._id) {
            <article
              class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  @if (bookingEventSlug(booking); as slug) {
                    <a
                      [routerLink]="['/shop', slug]"
                      class="text-lg font-semibold text-[#F5F0E6] transition-colors hover:text-[#E0BD78] hover:underline"
                    >
                      {{ bookingEventName(booking) }}
                    </a>
                  } @else {
                    <h2 class="text-lg font-semibold text-[#F5F0E6]">
                      {{ bookingEventName(booking) }}
                    </h2>
                  }

                  <p class="mt-1 text-sm text-[#A99C8E]">
                    {{ bookingParticipantName(booking) }}
                  </p>
                </div>

                <span [class]="statusClass(booking.status)">
                  {{ BOOKING_STATUS_LABELS[booking.status] }}
                </span>
              </div>

              @if (bookingDeparture(booking); as departure) {
                <div class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <p class="text-xs text-[#8E7F6F]">Fecha y hora</p>
                    <strong class="text-[#F5F0E6]">
                      {{ formatDate(departure.start_datetime) }} ·
                      {{ formatTime(departure.start_datetime) }}
                    </strong>
                  </div>

                  <div>
                    <p class="text-xs text-[#8E7F6F]">Plazas de la salida</p>
                    <strong class="text-[#F5F0E6]">
                      {{ departure.booked_participants }}/{{ departure.capacity }}
                      reservadas
                    </strong>
                    <span class="text-[#A99C8E]">
                      ({{ availableSpots(departure.capacity, departure.booked_participants) }}
                      disponibles)
                    </span>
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
                      <span class="text-[#A99C8E]">
                        · {{ orderStatusLabel(order.status) }}
                      </span>
                    } @else {
                      <strong class="text-[#F5F0E6]">-</strong>
                    }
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

              <p class="mt-3 text-xs text-[#8E7F6F]">
                Reservado por {{ bookingUserName(booking) }}
                @if (bookingUserEmail(booking)) {
                  <span>· {{ bookingUserEmail(booking) }}</span>
                }
              </p>
            </article>
          }
        </div>
      }
    </section>
  `
})
export class MyBookings implements OnInit {
  private readonly service = inject(BookingsService);

  protected readonly bookings = signal<Booking[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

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
      this.bookings.set(await firstValueFrom(this.service.getMine()));
    } catch {
      this.error.set('No se han podido cargar tus reservas.');
    } finally {
      this.loading.set(false);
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

    return 'rounded-full bg-[#2E3A22] px-2.5 py-1 text-xs text-[#D6E0B8]';
  }
}

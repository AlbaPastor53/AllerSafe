import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Event, STATUS_LABELS, categoryNames } from '../../../../core/models/event.model';
import {
  Departure,
  DEPARTURE_STATUS_LABELS,
  departureAvailableSpots
} from '../../../../core/models/departure.model';
import { formatDate, formatPrice, formatTime } from '../../../../shared/utils/format.util';

@Component({
  selector: 'app-event-grid-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <article
      class="flex h-full flex-col rounded-2xl border border-[#4A3827] bg-[#24170F] p-5 shadow-xl shadow-black/10 transition-colors hover:bg-[#2A1D14]"
      [class.opacity-60]="!event().is_active">

      <div class="flex items-start gap-4">
        <div class="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#8C6A3E]/40 bg-[#3B2E1C] text-[#E0BD78]">
          @if (coverImage(); as cover) {
            <img
              [src]="cover.url"
              [alt]="cover.alt || event().name"
              class="h-full w-full object-cover"
              loading="lazy"
            />
          } @else {
            <span class="text-lg font-bold">{{ event().name.slice(0, 1).toUpperCase() }}</span>
          }
        </div>

        <div class="min-w-0 flex-1">
          <a
            [routerLink]="['/events', event()._id]"
            class="font-semibold text-[#F5F0E6] transition-colors hover:text-[#E0BD78] hover:underline">
            {{ event().name }}
          </a>
          <p class="mt-1 line-clamp-2 text-sm text-[#A99C8E]">{{ event().description }}</p>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap gap-2 text-xs">
        <span class="rounded-full bg-[#3B2E1C] px-2.5 py-1 text-[#E0BD78]">{{ categoryLabel() }}</span>
        <span class="rounded-full bg-[#3B2E1C] px-2.5 py-1 text-[#E0BD78]">{{ statusLabel() }}</span>
        <span [class]="activeClass()">{{ event().is_active ? 'Activo' : 'Inactivo' }}</span>
      </div>

      <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt class="text-xs text-[#8E7F6F]">Precio</dt>
          <dd class="font-medium text-[#F5F0E6]">{{ formatPrice(event().price) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-[#8E7F6F]">Aforo</dt>
          <dd class="font-medium text-[#F5F0E6]">{{ event().capacity }}</dd>
        </div>
      </dl>

      <div class="mt-4 border-t border-[#4A3827] pt-4">
        <div class="mb-2 flex items-center justify-between gap-2">
          <p class="text-xs font-semibold uppercase tracking-wide text-[#A99C8E]">
            Salidas
          </p>
          <span class="text-xs text-[#8E7F6F]">{{ departures().length }}</span>
        </div>

        @if (departures().length === 0) {
          <p class="text-sm text-[#8E7F6F]">Sin salidas programadas.</p>
        } @else {
          <div class="space-y-0">
            @for (departure of departures(); track departure._id) {
              <div class="grid gap-1 border-b border-[#4A3827]/60 py-2 last:border-b-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                <div class="min-w-0">
                  <p class="text-sm text-[#F5F0E6]">
                    {{ formatDate(departure.start_datetime) }} · {{ formatTime(departure.start_datetime) }}
                    <span class="text-[#8E7F6F]">→ {{ formatTime(departure.end_datetime) }}</span>
                  </p>
                  <p class="text-xs text-[#A99C8E]">
                    Plazas: {{ departure.booked_participants }}/{{ departure.capacity }}
                    <span class="text-[#8E7F6F]">· Disponibles: {{ departureAvailableSpots(departure) }}</span>
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2 sm:justify-end">
                  <span [class]="departureStatusClass(departure)">
                    {{ departureStatusLabel(departure) }}
                  </span>
                  <span class="text-sm font-medium text-[#E0BD78]">{{ formatPrice(departure.price) }}</span>
                </div>
              </div>
            }
          </div>
        }
      </div>

      @if (canManage()) {
        <div class="mt-4 flex flex-wrap gap-2 border-t border-[#4A3827] pt-4">
          <button class="button-secondary" type="button" [disabled]="pending()" (click)="edit.emit(event())">Editar</button>
          <button class="button-secondary" type="button" [disabled]="pending()" (click)="toggleStatus.emit(event())">
            {{ event().is_active ? 'Desactivar' : 'Activar' }}
          </button>
          <button class="button-danger" type="button" [disabled]="pending()" (click)="remove.emit(event())">Eliminar</button>
        </div>
      }
    </article>
  `
})
export class EventGridCard {
  event = input.required<Event>();
  departures = input<Departure[]>([]);
  pending = input(false);
  canManage = input(false);

  edit = output<Event>();
  remove = output<Event>();
  toggleStatus = output<Event>();

  protected readonly formatDate = formatDate;
  protected readonly formatTime = formatTime;
  protected readonly formatPrice = formatPrice;
  protected readonly departureAvailableSpots = departureAvailableSpots;

  protected readonly coverImage = computed(() => {
    const images = this.event().images ?? [];
    return images.find((image) => image.isCover) ?? images[0] ?? null;
  });

  protected readonly activeClass = computed(() =>
    this.event().is_active
      ? 'rounded-full bg-[#2E3A22] px-2.5 py-1 text-[#D6E0B8]'
      : 'rounded-full bg-[#3A211A] px-2.5 py-1 text-[#F0BDB2]');

  protected readonly categoryLabel = computed(() => categoryNames(this.event().categories));
  protected readonly statusLabel = computed(() => STATUS_LABELS[this.event().status] ?? this.event().status);

  protected departureStatusLabel(departure: Departure): string {
    return DEPARTURE_STATUS_LABELS[departure.status] ?? departure.status;
  }

  protected departureStatusClass(departure: Departure): string {
    const base = 'rounded-full px-2.5 py-1 text-xs';
    if (departure.status === 'cancelled') return `${base} bg-[#3A211A] text-[#F0BDB2]`;
    if (departure.status === 'full') return `${base} bg-[#3B2E1C] text-[#E0BD78]`;
    if (departure.status === 'completed') return `${base} bg-[#332A20] text-[#A99C8E]`;
    return `${base} bg-[#2E3A22] text-[#D6E0B8]`;
  }
}

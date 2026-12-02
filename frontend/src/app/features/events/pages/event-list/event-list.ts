import {
    ChangeDetectionStrategy,
    Component,
    OnInit,
    computed,
    inject,
    signal
} from '@angular/core';

import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import Swal from 'sweetalert2';

import { EventsStore } from '../../../../core/stores/events.store';
import { AuthService } from '../../../../core/services/auth.service';
import { DeparturesService } from '../../../../core/services/departures.service';
import { Event } from '../../../../core/models/event.model';
import {
    Departure,
    DEPARTURE_STATUS_LABELS,
    departureAvailableSpots
} from '../../../../core/models/departure.model';

import { EventRow } from '../../components/event-row/event-row';
import { EventGridCard } from '../../components/event-grid-card/event-grid-card';

import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../../shared/components/error-state/error-state';

import {
    isHttpError,
    showUnexpectedError
} from '../../../../shared/utils/error.util';
import { formatDate, formatPrice, formatTime } from '../../../../shared/utils/format.util';


type EventViewMode = 'list' | 'grid';


@Component({
    selector: 'app-event-list',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,

    imports: [
        RouterLink,
        EventRow,
        EventGridCard,
        SkeletonLoader,
        EmptyState,
        ErrorState
    ],

    template: `
        <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

            <div class="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">

                <div>
                    <h1 class="text-2xl font-semibold tracking-tight text-[#F5F0E6]">
                        Eventos AllerSafe
                    </h1>

                    <p class="mt-1 text-sm text-[#A99C8E]">
                        {{ events().length }} eventos encontrados
                    </p>
                </div>

                <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div class="inline-flex rounded-xl border border-[#4A3827] bg-[#24170F] p-1" role="group" aria-label="Modo de vista">
                        <button
                            type="button"
                            class="rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                            [class]="viewMode() === 'list'
                                ? 'rounded-lg px-3 py-2 text-sm font-medium transition-colors bg-[#3B2E1C] text-[#E0BD78]'
                                : 'rounded-lg px-3 py-2 text-sm font-medium transition-colors text-[#A99C8E] hover:text-[#F5F0E6]'"
                            [attr.aria-pressed]="viewMode() === 'list'"
                            (click)="viewMode.set('list')">
                            Lista
                        </button>
                        <button
                            type="button"
                            class="rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                            [class]="viewMode() === 'grid'
                                ? 'rounded-lg px-3 py-2 text-sm font-medium transition-colors bg-[#3B2E1C] text-[#E0BD78]'
                                : 'rounded-lg px-3 py-2 text-sm font-medium transition-colors text-[#A99C8E] hover:text-[#F5F0E6]'"
                            [attr.aria-pressed]="viewMode() === 'grid'"
                            (click)="viewMode.set('grid')">
                            Grid
                        </button>
                    </div>

                    @if (isAdmin()) {
                        <a
                            routerLink="/events/create"
                            class="button-primary whitespace-nowrap"
                        >
                            + Nuevo evento
                        </a>
                    }
                </div>

            </div>

            @if (departuresError()) {
                <div class="mb-4 flex flex-col gap-2 rounded-xl border border-[#5A3A2A] bg-[#2A1A12] px-4 py-3 text-sm text-[#F0BDB2] sm:flex-row sm:items-center sm:justify-between">
                    <span>{{ departuresError() }}</span>
                    <button type="button" class="button-secondary shrink-0" (click)="loadDepartures()">Reintentar salidas</button>
                </div>
            }

            @if (store.loading()) {
                <app-skeleton-loader [count]="8" />

            } @else if (store.error()) {
                <app-error-state
                    [message]="store.error()!"
                    (retry)="load()"
                />

            } @else if (events().length === 0) {
                <app-empty-state
                    title="No hay eventos"
                    message="Todavía no hay eventos para mostrar."
                >
                    @if (isAdmin()) {
                        <a
                            routerLink="/events/create"
                            class="button-primary"
                        >
                            Crear evento
                        </a>
                    }
                </app-empty-state>

            } @else if (viewMode() === 'list') {
                <div class="divide-y divide-[#4A3827] overflow-hidden rounded-2xl border border-[#4A3827] bg-[#24170F] shadow-xl shadow-black/10">
                    @for (event of events(); track event._id) {
                        <div>
                            <app-event-row
                                [event]="event"
                                [pending]="isPending(event._id)"
                                [canManage]="isAdmin()"
                                (edit)="onEdit($event)"
                                (remove)="onDelete($event)"
                                (toggleStatus)="onToggleStatus($event)"
                            />

                            <div class="border-t border-[#4A3827]/60 bg-[#1E140D] px-5 py-4 sm:pl-24">
                                <div class="mb-2 flex items-center gap-2">
                                    <p class="text-xs font-semibold uppercase tracking-wide text-[#A99C8E]">
                                        Salidas del evento
                                    </p>
                                    <span class="rounded-full bg-[#3B2E1C] px-2 py-0.5 text-xs text-[#E0BD78]">
                                        {{ eventDepartures(event._id).length }}
                                    </span>
                                    @if (departuresLoading()) {
                                        <span class="text-xs text-[#8E7F6F]">Cargando...</span>
                                    }
                                </div>

                                @if (eventDepartures(event._id).length === 0 && !departuresLoading()) {
                                    <p class="text-sm text-[#8E7F6F]">Sin salidas programadas.</p>
                                } @else {
                                    <div class="space-y-2">
                                        @for (departure of eventDepartures(event._id); track departure._id) {
                                            <div class="grid gap-2 rounded-xl border border-[#4A3827]/50 bg-[#24170F]/60 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                                                <div class="min-w-0">
                                                    <p class="text-sm text-[#F5F0E6]">
                                                        <span class="text-[#8E7F6F]">↳</span>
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
                        </div>
                    }
                </div>

            } @else {
                <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    @for (event of events(); track event._id) {
                        <app-event-grid-card
                            [event]="event"
                            [departures]="eventDepartures(event._id)"
                            [pending]="isPending(event._id)"
                            [canManage]="isAdmin()"
                            (edit)="onEdit($event)"
                            (remove)="onDelete($event)"
                            (toggleStatus)="onToggleStatus($event)"
                        />
                    }
                </div>
            }

        </div>
    `
})


export class EventList implements OnInit {

    protected readonly store = inject(EventsStore);

    private readonly auth = inject(AuthService);

    private readonly departuresService = inject(DeparturesService);

    private readonly router = inject(Router);

    private readonly pending = signal<ReadonlySet<string>>(new Set());

    private readonly departuresLoaded = signal(false);

    protected readonly events = this.store.events;

    protected readonly isAdmin = this.auth.isAdmin;

    protected readonly viewMode = signal<EventViewMode>('list');

    protected readonly departures = signal<Departure[]>([]);

    protected readonly departuresLoading = signal(false);

    protected readonly departuresError = signal<string | null>(null);

    protected readonly departuresByEvent = computed(() => {
        const map = new Map<string, Departure[]>();

        for (const departure of this.departures()) {
            const eventId = this.departureEventId(departure);
            if (!eventId) continue;

            const current = map.get(eventId);
            if (current) {
                current.push(departure);
            } else {
                map.set(eventId, [departure]);
            }
        }

        for (const list of map.values()) {
            list.sort((a, b) => new Date(a.start_datetime).getTime() - new Date(b.start_datetime).getTime());
        }

        return map;
    });


    ngOnInit(): void {
        if (!this.store.loaded() || this.store.stale() || !this.departuresLoaded()) {
            this.load();
        }
    }


    protected async load(): Promise<void> {
        this.departuresError.set(null);

        const departuresPromise = this.loadDepartures();
        try {
            await this.store.load(true);
        } catch {
            // The store exposes the load error to the view.
        }

        await departuresPromise;
    }


    protected async loadDepartures(): Promise<void> {
        this.departuresLoading.set(true);
        this.departuresError.set(null);

        try {
            const departures = await firstValueFrom(this.departuresService.list());
            this.departures.set(departures);
            this.departuresLoaded.set(true);
        } catch (error) {
            this.departuresLoaded.set(false);
            this.departuresError.set('No se han podido cargar las salidas de los eventos.');
            if (!isHttpError(error)) {
                showUnexpectedError(error);
            }
        } finally {
            this.departuresLoading.set(false);
        }
    }


    protected eventDepartures(eventId: string): Departure[] {
        return this.departuresByEvent().get(eventId) ?? [];
    }


    protected departureStatusLabel(departure: Departure): string {
        return DEPARTURE_STATUS_LABELS[departure.status] ?? departure.status;
    }


    protected departureStatusClass(departure: Departure): string {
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


    protected readonly formatDate = formatDate;
    protected readonly formatTime = formatTime;
    protected readonly formatPrice = formatPrice;
    protected readonly departureAvailableSpots = departureAvailableSpots;


    protected onEdit(event: Event): void {
        this.store.setSelectedEvent(event);

        this.router.navigate([
            '/events',
            event._id,
            'edit'
        ]);
    }


    protected isPending(id: string): boolean {
        return this.pending().has(id);
    }


    protected async onToggleStatus(event: Event): Promise<void> {
        await this.withPending(event._id, async () => {
            try {
                await this.store.setActive(event._id, !event.is_active);

            } catch (error) {
                if (!isHttpError(error)) {
                    showUnexpectedError(error);
                }
            }
        });
    }


    private async withPending(
        id: string,
        action: () => Promise<void>
    ): Promise<void> {
        if (this.pending().has(id)) return;

        this.pending.update(s => new Set(s).add(id));

        try {
            await action();

        } finally {
            this.pending.update(s => {
                const n = new Set(s);
                n.delete(id);
                return n;
            });
        }
    }


    protected async onDelete(event: Event): Promise<void> {
        const result = await Swal.fire({
            title: '¿Eliminar evento?',
            text: `"${event.name}" se eliminará lógicamente y dejará de aparecer en la lista habitual.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#FF385C',
            cancelButtonColor: '#6b7280',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });

        if (!result.isConfirmed) return;

        try {
            await this.store.remove(event._id);

            Swal.fire({
                icon: 'success',
                title: 'Evento eliminado',
                text: 'Se ha realizado el borrado lógico.',
                timer: 2000,
                showConfirmButton: false
            });

        } catch (error) {
            if (!isHttpError(error)) {
                showUnexpectedError(error);
            }
        }
    }

    private departureEventId(departure: Departure): string {
        return typeof departure.event === 'string' ? departure.event : departure.event._id;
    }

}
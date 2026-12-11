import {
    ChangeDetectionStrategy,
    Component,
    OnInit,
    inject,
    signal
} from '@angular/core';

import {
    Router,
    RouterLink
} from '@angular/router';

import Swal from 'sweetalert2';

import { EventPayload } from '../../../../core/models/event.model';
import { CategoriesStore } from '../../../../core/stores/categories.store';
import { EventsStore } from '../../../../core/stores/events.store';
import { HostsStore } from '../../../../core/stores/hosts.store';
import { LocationsStore } from '../../../../core/stores/locations.store';

import {
    isHttpError,
    showUnexpectedError
} from '../../../../shared/utils/error.util';

import { EventForm } from '../../components/event-form/event-form';


@Component({
    selector: 'app-event-create',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,

    imports: [
        RouterLink,
        EventForm
    ],

    template: `
        <div class="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">

            <nav class="mb-6 flex items-center gap-2 text-sm text-[#CFC3B2]">
                <a
                    routerLink="/events"
                    class="hover:text-[#F5F0E6] hover:underline"
                >
                    Eventos
                </a>
                <span>/</span>
                <span class="font-medium text-[#F5F0E6]">
                    Nuevo evento
                </span>
            </nav>

            <div class="mb-6 rounded-2xl border border-[#4A3827] bg-[#24170F] p-5">
                <p class="text-sm font-semibold uppercase tracking-wider text-[#E0BD78]">Gestión</p>
                <h1 class="mt-2 text-2xl font-semibold text-[#F5F0E6]">
                    Crear evento
                </h1>
                <p class="mt-1 text-sm text-[#CFC3B2]">
                    Rellena los datos obligatorios para dar de alta un evento.
                </p>
            </div>

            <app-event-form
                [event]="null"
                [hosts]="hosts()"
                [categories]="categories()"
                [locations]="locations()"
                [catalogError]="catalogError()"
                (formSubmit)="onCreate($event)"
                (cancelled)="onCancel()"
            />

        </div>
    `
})


export class EventCreate implements OnInit {

    private readonly store = inject(EventsStore);

    private readonly hostsStore = inject(HostsStore);

    private readonly categoriesStore = inject(CategoriesStore);

    private readonly locationsStore = inject(LocationsStore);

    private readonly router = inject(Router);


    protected readonly submitting = signal(false);

    protected readonly catalogError = signal<string | null>(null);

    protected readonly hosts = this.hostsStore.hosts;

    protected readonly categories = this.categoriesStore.categories;

    protected readonly locations = this.locationsStore.locations;


    ngOnInit(): void {
        void this.loadCatalogs();
    }


    protected async onCreate(payload: EventPayload): Promise<void> {

        if (this.submitting()) return;

        this.submitting.set(true);

        try {
            const created = await this.store.create(payload);

            this.router.navigate([
                '/events',
                created._id
            ]);

            Swal.fire({
                icon: 'success',
                title: 'Evento creado',
                text: `"${created.name}" se ha guardado correctamente.`,
                timer: 2000,
                showConfirmButton: false
            });

        } catch (error) {
            if (!isHttpError(error)) {
                showUnexpectedError(error);
            }

        } finally {
            this.submitting.set(false);
        }
    }


    protected onCancel(): void {
        this.router.navigate(['/events']);
    }


    private async loadCatalogs(): Promise<void> {
        try {
            await Promise.all([
                this.hostsStore.load(),
                this.categoriesStore.load(),
                this.locationsStore.load()
            ]);

        } catch {
            this.catalogError.set(
                'No se han podido cargar anfitriones, categorías y ubicaciones. ' +
                'Comprueba que el backend esté iniciado.'
            );
        }
    }

}

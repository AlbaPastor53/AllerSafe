import {
    ChangeDetectionStrategy,
    Component,
    effect,
    inject,
    input,
    output
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Category } from '../../../../core/models/category.model';
import { Event, EventPayload, EventStatus, refId } from '../../../../core/models/event.model';
import { Host } from '../../../../core/models/host.model';
import { Location } from '../../../../core/models/location.model';


@Component({
    selector: 'app-event-form',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        ReactiveFormsModule
    ],
    template: `
        <form
            [formGroup]="form"
            (ngSubmit)="submit()"
            class="space-y-8 rounded-2xl border border-[#5A4530] bg-[#1B130D] p-6 shadow-lg shadow-black/20"
        >
            @if (catalogError()) {
                <p class="rounded-lg border border-[#7A4A3C] bg-[#3A211A] px-3 py-2 text-sm text-[#F0BDB2]">
                    {{ catalogError() }}
                </p>
            }

            <section class="space-y-4 border-b border-[#3A2C1F] pb-6">
                <h2 class="text-base font-semibold text-[#F5F0E6]">
                    Datos del evento
                </h2>

                <div class="grid gap-4 sm:grid-cols-2">

                    <div class="sm:col-span-2">
                        <label class="form-label" for="name">
                            Nombre *
                        </label>

                        <input
                            id="name"
                            class="form-input"
                            formControlName="name"
                            maxlength="120"
                            placeholder="Ej.: Taller de cocina sin gluten"
                        />

                        @if (errorFor('name')) {
                            <p class="form-error">
                                {{ errorFor('name') }}
                            </p>
                        }
                    </div>

                    <div class="sm:col-span-2">
                        <label class="form-label" for="description">
                            Descripción *
                        </label>

                        <textarea
                            id="description"
                            rows="4"
                            class="form-input"
                            formControlName="description"
                            maxlength="2000"
                            placeholder="Describe el contenido del evento..."
                        ></textarea>

                        @if (errorFor('description')) {
                            <p class="form-error">
                                {{ errorFor('description') }}
                            </p>
                        }
                    </div>

                    <div class="sm:col-span-2">
                        <label class="form-label" for="slug">
                            Slug (opcional)
                        </label>

                        <input
                            id="slug"
                            class="form-input"
                            formControlName="slug"
                            placeholder="Se genera automáticamente si se deja vacío"
                        />
                    </div>

                </div>
            </section>

            <section class="space-y-4 border-b border-[#3A2C1F] pb-6">
                <h2 class="text-base font-semibold text-[#F5F0E6]">
                    Programación
                </h2>

                <div class="grid gap-4 sm:grid-cols-2">

                    <div>
                        <label class="form-label" for="classNumber">
                            Número de clase *
                        </label>

                        <input
                            id="classNumber"
                            type="number"
                            min="1"
                            step="1"
                            class="form-input"
                            formControlName="classNumber"
                        />

                        @if (errorFor('classNumber')) {
                            <p class="form-error">
                                {{ errorFor('classNumber') }}
                            </p>
                        }
                    </div>

                    <div>
                        <label class="form-label" for="price">
                            Precio (€) *
                        </label>

                        <input
                            id="price"
                            type="number"
                            min="0"
                            step="0.01"
                            class="form-input"
                            formControlName="price"
                        />

                        @if (errorFor('price')) {
                            <p class="form-error">
                                {{ errorFor('price') }}
                            </p>
                        }
                    </div>

                    <div>
                        <label class="form-label" for="capacity">
                            Aforo *
                        </label>

                        <input
                            id="capacity"
                            type="number"
                            min="1"
                            step="1"
                            class="form-input"
                            formControlName="capacity"
                        />

                        @if (errorFor('capacity')) {
                            <p class="form-error">
                                {{ errorFor('capacity') }}
                            </p>
                        }
                    </div>

                    <div>
                        <label class="form-label" for="status">
                            Estado del evento
                        </label>

                        <select
                            id="status"
                            class="form-input"
                            formControlName="status"
                        >
                            @for (option of statuses; track option.value) {
                                <option [value]="option.value">
                                    {{ option.label }}
                                </option>
                            }
                        </select>
                    </div>

                </div>
            </section>

            <section class="space-y-4">
                <h2 class="text-base font-semibold text-[#F5F0E6]">
                    Relaciones
                </h2>

                <div class="grid gap-4 sm:grid-cols-2">

                    <div>
                        <label class="form-label" for="host">
                            Anfitrión *
                        </label>

                        <select
                            id="host"
                            class="form-input"
                            formControlName="host"
                        >
                            <option value="">Selecciona un anfitrión</option>

                            @for (host of hosts(); track host._id) {
                                <option
                                    [value]="host._id"
                                    [disabled]="!isHostAvailable(host)"
                                >
                                    {{ hostLabel(host) }}
                                    {{ isHostAvailable(host) ? '' : ' (inactivo)' }}
                                </option>
                            }
                        </select>

                        @if (errorFor('host')) {
                            <p class="form-error">
                                {{ errorFor('host') }}
                            </p>
                        }
                    </div>

                    <div>
                        <label class="form-label" for="location">
                            Ubicación *
                        </label>

                        <select
                            id="location"
                            class="form-input"
                            formControlName="location"
                        >
                            <option value="">Selecciona una ubicación</option>

                            @for (location of locations(); track location._id) {
                                <option
                                    [value]="location._id"
                                    [disabled]="!isLocationAvailable(location)"
                                >
                                    {{ location.name }} — {{ location.address }}
                                    {{ isLocationAvailable(location) ? '' : ' (inactiva)' }}
                                </option>
                            }
                        </select>

                        @if (errorFor('location')) {
                            <p class="form-error">
                                {{ errorFor('location') }}
                            </p>
                        }
                    </div>

                    <div class="sm:col-span-2">
                        <label class="form-label" for="categories">
                            Categorías *
                        </label>

                        <select
                            id="categories"
                            class="form-input min-h-32"
                            formControlName="categories"
                            multiple
                            size="5"
                        >
                            @for (category of categories(); track category._id) {
                                <option
                                    [value]="category._id"
                                    [disabled]="!isCategoryAvailable(category)"
                                >
                                    {{ category.name }}
                                    {{ isCategoryAvailable(category) ? '' : ' (inactiva)' }}
                                </option>
                            }
                        </select>

                        <p class="mt-1 text-xs text-[#A99C8E]">
                            Puedes seleccionar varias categorías. En escritorio, mantén pulsado Ctrl (o Cmd en Mac) para elegir más de una.
                        </p>

                        @if (errorFor('categories')) {
                            <p class="form-error">
                                {{ errorFor('categories') }}
                            </p>
                        }
                    </div>

                </div>
            </section>

            <div class="flex justify-end gap-3">
                <button
                    type="button"
                    class="button-secondary"
                    (click)="cancelled.emit()"
                >
                    Cancelar
                </button>

                <button
                    type="submit"
                    class="button-primary"
                >
                    {{ event() ? 'Guardar cambios' : 'Crear evento' }}
                </button>
            </div>
        </form>
    `
})


export class EventForm {

    private readonly fb = inject(FormBuilder);


    event = input<Event | null>(null);

    hosts = input<Host[]>([]);

    categories = input<Category[]>([]);

    locations = input<Location[]>([]);

    catalogError = input<string | null>(null);

    formSubmit = output<EventPayload>();

    cancelled = output<void>();


    protected readonly statuses: Array<{
        value: EventStatus;
        label: string;
    }> = [
        {
            value: 'draft',
            label: 'Borrador'
        },
        {
            value: 'published',
            label: 'Publicado'
        }
    ];


    protected readonly form = this.fb.nonNullable.group({
        name: [
            '',
            [
                Validators.required,
                Validators.minLength(2),
                Validators.maxLength(120)
            ]
        ],
        description: [
            '',
            [
                Validators.required,
                Validators.minLength(5),
                Validators.maxLength(2000)
            ]
        ],
        classNumber: [
            1,
            [
                Validators.required,
                Validators.min(1)
            ]
        ],
        price: [
            0,
            [
                Validators.required,
                Validators.min(0)
            ]
        ],
        capacity: [
            1,
            [
                Validators.required,
                Validators.min(1)
            ]
        ],
        slug: [''],
        status: [
            'draft' as EventStatus,
            [
                Validators.required
            ]
        ],
        host: [
            '',
            [
                Validators.required
            ]
        ],
        categories: this.fb.nonNullable.control<string[]>(
            [],
            [
                Validators.required
            ]
        ),
        location: [
            '',
            [
                Validators.required
            ]
        ]
    });


    constructor() {
        effect(() => {
            const e = this.event();

            if (e) {
                this.form.patchValue({
                    name: e.name,
                    description: e.description,
                    classNumber: e.classNumber,
                    price: e.price,
                    capacity: e.capacity,
                    slug: e.slug,
                    status: e.status,
                    host: refId(e.host),
                    categories: (e.categories ?? []).map(category => category._id),
                    location: refId(e.location)
                });
            }
        });
    }


    protected isHostAvailable(host: Host): boolean {
        return host.is_active || refId(this.event()?.host) === host._id;
    }


    protected isLocationAvailable(location: Location): boolean {
        return location.is_active || refId(this.event()?.location) === location._id;
    }


    protected isCategoryAvailable(category: Category): boolean {
        return (
            category.is_active ||
            (this.event()?.categories ?? []).some((item) => item._id === category._id)
        );
    }


    protected hostLabel(host: Host): string {
        if (!host.user_id || typeof host.user_id === 'string') {
            return host.slug;
        }

        return host.user_id.name;
    }


    protected errorFor(name: string): string | null {
        const c = this.form.get(name);

        if (!c || !c.touched || c.valid) {
            return null;
        }

        if (c.errors?.['required']) {
            return name === 'categories'
                ? 'Selecciona al menos una categoría.'
                : 'Este campo es obligatorio.';
        }

        if (c.errors?.['minlength']) {
            return 'Introduce más caracteres.';
        }

        if (c.errors?.['maxlength']) {
            return 'Has superado la longitud máxima.';
        }

        if (c.errors?.['min']) {
            return 'El valor debe ser igual o superior al mínimo permitido.';
        }

        return 'Revisa este campo.';
    }


    protected submit(): void {
        this.form.markAllAsTouched();

        if (this.form.invalid) {
            return;
        }

        const v = this.form.getRawValue();

        const payload: EventPayload = {
            name: v.name.trim(),
            description: v.description.trim(),
            classNumber: Number(v.classNumber),
            price: Number(v.price),
            capacity: Number(v.capacity),
            status: v.status,
            host: v.host,
            categories: v.categories,
            location: v.location
        };

        if (v.slug.trim()) {
            payload.slug = v.slug.trim();
        }

        this.formSubmit.emit(payload);
    }

}

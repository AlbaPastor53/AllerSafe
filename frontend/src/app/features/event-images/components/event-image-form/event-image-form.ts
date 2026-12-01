import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CatalogStatus } from '../../../../core/models/category.model';
import { EventImage, EventImagePayload } from '../../../../core/models/event-image.model';
import { EventSummary } from '../../../../core/models/event.model';

@Component({
  selector: 'app-event-image-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
      <div>
        <label class="form-label" for="image-event">Evento *</label>
        <select id="image-event" class="form-input" formControlName="event">
          <option value="" disabled>Selecciona un evento</option>
          @for (event of events(); track event._id) {
            <option [value]="event._id">{{ event.name }}</option>
          }
        </select>
        @if (errorFor('event')) {
          <p class="form-error">{{ errorFor('event') }}</p>
        }
      </div>

      <div>
        <label class="form-label" for="image-url">URL de la imagen *</label>
        <input
          id="image-url"
          class="form-input"
          formControlName="url"
          placeholder="https://..."
        />
        @if (errorFor('url')) {
          <p class="form-error">{{ errorFor('url') }}</p>
        }
      </div>

      <div>
        <label class="form-label" for="image-alt">Texto alternativo</label>
        <input
          id="image-alt"
          class="form-input"
          formControlName="alt"
          maxlength="160"
          placeholder="Descripción de la imagen"
        />
        @if (errorFor('alt')) {
          <p class="form-error">{{ errorFor('alt') }}</p>
        }
      </div>

      <div>
        <label class="form-label" for="image-position">Posición</label>
        <input
          id="image-position"
          type="number"
          class="form-input"
          formControlName="position"
          min="0"
        />
        @if (errorFor('position')) {
          <p class="form-error">{{ errorFor('position') }}</p>
        }
      </div>

      <div class="flex flex-wrap gap-6">
        <label class="flex items-center gap-2 text-sm text-[#A99C8E]">
          <input type="checkbox" formControlName="isCover" />
          Imagen de portada
        </label>

        <div>
          <label class="form-label" for="image-status">Estado</label>
          <select id="image-status" class="form-input" formControlName="status">
            <option value="active">Activa</option>
            <option value="inactive">Inactiva</option>
          </select>
        </div>
      </div>

      <div class="flex justify-end gap-3 pt-2">
        <button type="button" class="button-secondary" (click)="cancelled.emit()">
          Cancelar
        </button>
        <button type="submit" class="button-primary">
          {{ image() ? 'Guardar cambios' : 'Subir imagen' }}
        </button>
      </div>
    </form>
  `
})
export class EventImageForm {
  private readonly fb = inject(FormBuilder);

  readonly events = input<EventSummary[]>([]);
  readonly image = input<EventImage | null>(null);
  readonly formSubmit = output<EventImagePayload>();
  readonly cancelled = output<void>();

  protected readonly form = this.fb.nonNullable.group({
    event: ['', [Validators.required]],
    url: ['', [Validators.required, Validators.pattern(/^https?:\/\/.+/i)]],
    alt: ['', [Validators.maxLength(160)]],
    position: [0, [Validators.required, Validators.min(0)]],
    isCover: [false],
    status: ['active' as CatalogStatus, [Validators.required]]
  });

  constructor() {
    effect(() => {
      const image = this.image();
      if (!image) return;

      this.form.patchValue({
        event: image.event,
        url: image.url,
        alt: image.alt ?? '',
        position: image.position,
        isCover: image.isCover ?? false,
        status: image.status ?? 'active'
      });
    });
  }

  protected errorFor(name: string): string | null {
    const control = this.form.get(name);

    if (!control || !control.touched || control.valid) return null;

    if (control.errors?.['required']) return 'Este campo es obligatorio.';
    if (control.errors?.['minlength']) return 'Introduce al menos 2 caracteres.';
    if (control.errors?.['maxlength']) return 'Has superado la longitud máxima.';
    if (control.errors?.['min']) return 'La posición no puede ser negativa.';
    if (control.errors?.['pattern']) return 'Introduce una URL válida (http o https).';

    return 'Revisa este campo.';
  }

  protected submit(): void {
    this.form.markAllAsTouched();

    if (this.form.invalid) return;

    const value = this.form.getRawValue();

    this.formSubmit.emit({
      event: value.event,
      url: value.url.trim(),
      alt: value.alt.trim() || undefined,
      position: value.position,
      isCover: value.isCover,
      status: value.status,
      is_active: value.status === 'active'
    });
  }
}

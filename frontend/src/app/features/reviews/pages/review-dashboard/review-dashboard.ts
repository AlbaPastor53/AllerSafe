import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  SentimentAnalysis,
  SentimentLabel
} from '../../../../core/models/comment.model';
import { Event } from '../../../../core/models/event.model';
import { CommentsService } from '../../../../core/services/comments.service';
import { EventsService } from '../../../../core/services/events.service';

@Component({
  selector: 'app-review-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="rounded-3xl border border-[#4A3827] bg-gradient-to-br from-[#24170F] via-[#1E1711] to-[#17130F] p-6 sm:p-8">
        <p class="text-sm font-semibold uppercase tracking-wider text-[#E0BD78]">Valoraciones</p>
        <h1 class="mt-2 text-3xl font-semibold text-[#F5F0E6]">Opinión de las experiencias</h1>
        <p class="mt-2 max-w-3xl text-sm leading-relaxed text-[#CFC3B2]">
          Consulta el sentimiento de una experiencia concreta o analiza la opinión general de todas las experiencias.
          El análisis se genera a partir de los comentarios activos.
        </p>

        <div class="mt-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          <label class="block">
            <span class="form-label">Experiencia</span>
            <select
              class="form-input"
              [value]="selectedId()"
              (change)="onSelect($any($event.target).value)"
            >
              <option value="">Todas las experiencias (opinión general)</option>
              @for (event of events(); track event._id) {
                <option [value]="event._id">{{ event.name }}</option>
              }
            </select>
          </label>

          <div class="flex items-end">
            <button
              type="button"
              class="button-primary w-full lg:w-auto"
              [disabled]="loading()"
              (click)="analyze()"
            >
              {{ loading() ? 'Analizando…' : (selectedId() ? 'Analizar experiencia' : 'Analizar opinión general') }}
            </button>
          </div>
        </div>

        <p class="mt-3 text-xs text-[#A99C8E]">
          {{ selectedId() ? 'Modo: experiencia concreta' : 'Modo: opinión general de todas las experiencias' }}
        </p>
      </div>

      @if (error()) {
        <p class="mt-4 rounded-xl border border-[#7A4A3C] bg-[#3A211A] px-4 py-3 text-sm text-[#F0BDB2]">
          {{ error() }}
        </p>
      }

      @if (loading() && !analysis()) {
        <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          @for (_ of [1,2,3,4]; track $index) {
            <div class="h-28 animate-pulse rounded-2xl border border-[#4A3827] bg-[#24170F]"></div>
          }
        </div>
      }

      @if (analysis(); as data) {
        <div class="mt-6 space-y-6">
          <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-5">
              <p class="text-xs font-semibold uppercase tracking-wider text-[#A99C8E]">Ámbito</p>
              <p class="mt-2 text-lg font-semibold text-[#F5F0E6]">
                {{ selectedName() }}
              </p>
              <p class="mt-1 text-sm text-[#CFC3B2]">
                {{ selectedId() ? 'Análisis de una experiencia' : 'Análisis global del catálogo' }}
              </p>
            </article>

            <article class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-5">
              <p class="text-xs font-semibold uppercase tracking-wider text-[#A99C8E]">Valoración media</p>
              <p class="mt-2 text-3xl font-semibold text-[#E0BD78]">{{ data.average || 0 }}</p>
              <p class="mt-1 text-sm text-[#CFC3B2]">{{ stars(data.average || 0) }}</p>
            </article>

            <article class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-5">
              <p class="text-xs font-semibold uppercase tracking-wider text-[#A99C8E]">Comentarios activos</p>
              <p class="mt-2 text-3xl font-semibold text-[#F5F0E6]">{{ data.total }}</p>
              <p class="mt-1 text-sm text-[#CFC3B2]">{{ data.analyzed }} analizados por IA</p>
            </article>

            <article class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-5">
              <p class="text-xs font-semibold uppercase tracking-wider text-[#A99C8E]">Sentimiento dominante</p>
              <div class="mt-3">
                <span
                  class="inline-flex rounded-full px-3 py-1 text-sm font-medium"
                  [class]="sentimentClass(data.sentiment)"
                >
                  {{ data.sentiment || 'Sin datos' }}
                </span>
              </div>
              <p class="mt-2 text-sm text-[#CFC3B2]">
                {{ data.enoughData ? 'Basado en comentarios analizados' : 'Aún no hay datos suficientes' }}
              </p>
            </article>
          </div>

          <div class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
            @if (!data.enoughData) {
              <p class="text-sm text-[#F0BDB2]">{{ data.message || 'No hay datos suficientes para analizar.' }}</p>
            } @else {
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 class="text-xl font-semibold text-[#F5F0E6]">Resumen del sentimiento</h2>
                  <p class="mt-1 text-sm text-[#A99C8E]">
                    {{ selectedId() ? 'Resultado para la experiencia seleccionada.' : 'Resultado global de todas las experiencias.' }}
                  </p>
                </div>
                <span
                  class="rounded-full px-3 py-1 text-sm font-medium"
                  [class]="sentimentClass(data.sentiment)"
                >
                  {{ data.sentiment }}
                </span>
              </div>

              @if (data.summary) {
                <p class="mt-4 rounded-xl border border-[#4A3827] bg-[#1B130D] px-4 py-3 text-sm leading-relaxed text-[#D9CDBD]">
                  {{ data.summary }}
                </p>
              }

              <div class="mt-6 grid gap-6 lg:grid-cols-2">
                <div>
                  <h3 class="text-sm font-semibold text-[#F5F0E6]">Distribución de sentimiento</h3>
                  <div class="mt-3 space-y-3">
                    @for (item of data.sentiments; track item.label) {
                      <div class="flex items-center gap-3 text-sm">
                        <span class="w-20 text-[#D9CDBD]">{{ item.label }}</span>
                        <div class="h-2 flex-1 rounded-full bg-[#3A291D]">
                          <div
                            class="h-2 rounded-full"
                            [class]="sentimentBarClass(item.label)"
                            [style.width.%]="item.percentage"
                          ></div>
                        </div>
                        <span class="w-24 text-right text-[#A99C8E]">
                          {{ item.count }} · {{ item.percentage }}%
                        </span>
                      </div>
                    }
                  </div>
                </div>

                <div>
                  <h3 class="text-sm font-semibold text-[#F5F0E6]">Distribución de estrellas</h3>
                  <div class="mt-3 space-y-3">
                    @for (item of data.distribution; track item.stars) {
                      <div class="flex items-center gap-3 text-sm">
                        <span class="w-20 text-[#D9CDBD]">{{ item.stars }} ★</span>
                        <div class="h-2 flex-1 rounded-full bg-[#3A291D]">
                          <div class="h-2 rounded-full bg-[#E0BD78]" [style.width.%]="item.percentage"></div>
                        </div>
                        <span class="w-24 text-right text-[#A99C8E]">
                          {{ item.count }} · {{ item.percentage }}%
                        </span>
                      </div>
                    }
                  </div>
                </div>
              </div>

              <div class="mt-6 grid gap-4 md:grid-cols-2">
                <div class="rounded-xl border border-[#44502D] bg-[#232B19] p-4">
                  <h3 class="text-sm font-semibold text-[#D6E0B8]">Aspectos positivos</h3>
                  <p class="mt-2 text-sm leading-relaxed text-[#D9CDBD]">
                    {{ data.positiveAspects || 'No se han detectado aspectos positivos.' }}
                  </p>
                </div>
                <div class="rounded-xl border border-[#5A3A32] bg-[#2A1C18] p-4">
                  <h3 class="text-sm font-semibold text-[#F0BDB2]">Aspectos negativos</h3>
                  <p class="mt-2 text-sm leading-relaxed text-[#D9CDBD]">
                    {{ data.negativeAspects || 'No se han detectado aspectos negativos.' }}
                  </p>
                </div>
              </div>
            }
          </div>
        </div>
      }
    </section>
  `
})
export class ReviewDashboard implements OnInit {
  private readonly eventsService = inject(EventsService);
  private readonly commentsService = inject(CommentsService);

  protected readonly events = signal<Event[]>([]);
  protected readonly selectedId = signal('');
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly analysis = signal<SentimentAnalysis | null>(null);

  protected readonly selectedName = computed(() => {
    const id = this.selectedId();
    if (!id) return 'Todas las experiencias';
    return this.events().find((event) => event._id === id)?.name ?? 'Experiencia seleccionada';
  });

  ngOnInit(): void {
    void this.loadEvents();
    void this.analyze();
  }

  protected onSelect(value: string): void {
    this.selectedId.set(value);
    this.analysis.set(null);
    this.error.set(null);
  }

  protected async analyze(): Promise<void> {
    const eventId = this.selectedId();
    this.loading.set(true);
    this.error.set(null);

    try {
      const result = await firstValueFrom(this.commentsService.sentiment(eventId || undefined));
      this.analysis.set(result);
    } catch {
      this.error.set('No se ha podido analizar el sentimiento. Inténtalo de nuevo.');
    } finally {
      this.loading.set(false);
    }
  }

  protected sentimentClass(label: SentimentLabel | null): string {
    if (label === 'Positivo') return 'bg-[#2E3A22] text-[#D6E0B8]';
    if (label === 'Negativo') return 'bg-[#3A211A] text-[#F0BDB2]';
    return 'bg-[#3A291D] text-[#E0BD78]';
  }

  protected sentimentBarClass(label: SentimentLabel): string {
    if (label === 'Positivo') return 'bg-[#8FA766]';
    if (label === 'Negativo') return 'bg-[#D08A7A]';
    return 'bg-[#E0BD78]';
  }

  protected stars(average: number): string {
    const safe = Math.max(0, Math.min(5, Math.round(average)));
    return '★'.repeat(safe) + '☆'.repeat(5 - safe);
  }

  private async loadEvents(): Promise<void> {
    try {
      this.events.set(await firstValueFrom(this.eventsService.list()));
    } catch {
      // El selector seguirá permitiendo análisis global aunque falle la lista.
      this.error.set('No se ha podido cargar la lista de experiencias. Puedes analizar la opinión general.');
    }
  }
}

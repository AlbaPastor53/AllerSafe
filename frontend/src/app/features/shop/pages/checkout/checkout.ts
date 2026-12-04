import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadStripe } from '@stripe/stripe-js';
import type { Stripe, StripeCardElement } from '@stripe/stripe-js';
import {
  Departure,
  departureEventName
} from '../../../../core/models/departure.model';
import {
  CheckoutParticipant,
  CheckoutPayload,
  Order,
  PAYMENT_STATUS_LABELS
} from '../../../../core/models/order.model';
import { CheckoutService } from '../../../../core/services/checkout.service';
import { OrdersService } from '../../../../core/services/orders.service';
import { PaymentsService } from '../../../../core/services/payments.service';
import { ProfileService } from '../../../../core/services/profile.service';
import { AuthStore } from '../../../../core/stores/auth.store';
import { CartStore } from '../../../../core/stores/cart.store';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import {
  formatDate,
  formatPrice,
  formatTime
} from '../../../../shared/utils/format.util';
import { Details } from '../../details/details';
import { environment } from '../../../../../environments/environment';

type Step = 1 | 2 | 3 | 4 | 5;

interface StepDefinition {
  id: Step;
  label: string;
  short: string;
}

interface ExtraParticipant {
  key: string;
  eventName: string;
  start_datetime: string;
  first_name: string;
  last_name: string;
}

interface ConfirmationItem {
  name: string;
  date: string;
  time: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface ConfirmationSnapshot {
  items: ConfirmationItem[];
  assistantName: string;
  assistantEmail: string;
  assistantPhone: string;
  extraNames: string[];
  modality: string;
  locations: string[];
  paymentMethodLabel: string;
}

interface PendingCheckout {
  orderId: string;
  snapshot: ConfirmationSnapshot;
  createdAt: string;
}

interface PendingPayment {
  order: Order;
  snapshot: ConfirmationSnapshot;
}

const CHECKOUT_STEPS: StepDefinition[] = [
  { id: 1, label: 'Tu cesta', short: 'Cesta' },
  { id: 2, label: 'Datos del asistente', short: 'Asistente' },
  { id: 3, label: 'Modalidad y acceso', short: 'Acceso' },
  { id: 4, label: 'Método de pago', short: 'Pago' },
  { id: 5, label: 'Resumen', short: 'Resumen' }
];

const PENDING_CHECKOUT_KEY = 'allersafe.pendingCheckout';
const PHONE_PATTERN = /^[+]?[\d\s().-]{6,30}$/;

@Component({
  selector: 'app-checkout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    Details,
    SkeletonLoader,
    ErrorState,
    EmptyState
  ],
  template: `
    <section class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="text-sm font-semibold uppercase tracking-wider text-brand">Checkout</p>
          <h1 class="mt-2 text-3xl font-semibold">Confirma tu reserva</h1>
        </div>
        <a routerLink="/cart" class="button-secondary">Volver al carrito</a>
      </div>

      @if (confirmed(); as order) {
        <div class="rounded-2xl border border-[#5A6A3E] bg-[#2E3A22] p-6">
          <h2 class="text-xl font-semibold text-[#D6E0B8]">Reserva realizada</h2>
          <p class="mt-2 text-sm text-[#D6E0B8]">
            Referencia: <strong>{{ order._id }}</strong> · {{ formatPrice(order.amount) }}
          </p>
          <p class="mt-1 text-sm text-[#D6E0B8]">
            Estado del pago: {{ paymentLabel(order) }} · Procesado de forma segura con Stripe.
          </p>
          <p class="mt-1 text-sm text-[#D6E0B8]">
            Reservas confirmadas: {{ order.bookings?.length ?? 0 }}
          </p>

          @if (confirmation(); as snapshot) {
            <div class="mt-5 space-y-4 rounded-xl border border-[#5A6A3E] bg-[#2E3A22]/60 p-4 text-sm text-[#D6E0B8]">
              <div>
                <p class="text-xs font-semibold uppercase tracking-wider text-[#D6E0B8]/70">Artículos</p>
                <ul class="mt-2 space-y-1">
                  @for (item of snapshot.items; track $index) {
                    <li class="flex justify-between gap-3">
                      <span>{{ item.quantity }} × {{ item.name }} · {{ item.date }} {{ item.time }}</span>
                      <span>{{ formatPrice(item.lineTotal) }}</span>
                    </li>
                  }
                </ul>
              </div>
              <div>
                <p class="text-xs font-semibold uppercase tracking-wider text-[#D6E0B8]/70">Asistente</p>
                <p>{{ snapshot.assistantName }} · {{ snapshot.assistantEmail }} · {{ snapshot.assistantPhone }}</p>
                @if (snapshot.extraNames.length > 0) {
                  <p class="mt-1">Otros asistentes: {{ snapshot.extraNames.join(', ') }}</p>
                }
              </div>
              <div>
                <p class="text-xs font-semibold uppercase tracking-wider text-[#D6E0B8]/70">Modalidad y acceso</p>
                <p>{{ snapshot.modality }}</p>
                @if (snapshot.locations.length > 0) {
                  <p>Ubicación: {{ snapshot.locations.join(', ') }}</p>
                }
                <p class="mt-1">Consulta tu reserva en «Mis reservas».</p>
              </div>
              <div>
                <p class="text-xs font-semibold uppercase tracking-wider text-[#D6E0B8]/70">Pago</p>
                <p>{{ snapshot.paymentMethodLabel }} · Pago seguro mediante Stripe.</p>
              </div>
            </div>
          }

          <div class="mt-6 flex flex-wrap gap-3">
            <a routerLink="/profile/reservations" class="button-primary">Ver mis reservas</a>
            <a routerLink="/shop" class="button-secondary">Seguir explorando</a>
          </div>
        </div>
      } @else {
        @if (pendingResume(); as resume) {
        <div class="rounded-2xl border border-[#5A4530] bg-[#24170F] p-6">
          <h2 class="text-xl font-semibold text-[#F5F0E6]">Tienes un pago pendiente</h2>
          <p class="mt-2 text-sm text-[#A99C8E]">
            Hemos guardado tu reserva. Completa el pago para confirmarla y no perder las plazas.
          </p>
          <p class="mt-1 text-sm text-[#A99C8E]">
            Pedido: <strong class="text-[#F5F0E6]">{{ resume.order._id }}</strong> ·
            Total: <strong class="text-[#E0BD78]">{{ formatPrice(resume.order.amount) }}</strong>
          </p>

          <div class="mt-5 space-y-4 rounded-xl border border-[#4A3827] bg-[#1B130D] p-4 text-sm text-[#D9CDBD]">
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-[#A99C8E]">Artículos</p>
              <ul class="mt-2 space-y-1">
                @for (item of resume.snapshot.items; track $index) {
                  <li class="flex justify-between gap-3">
                    <span>{{ item.quantity }} × {{ item.name }} · {{ item.date }} {{ item.time }}</span>
                    <span>{{ formatPrice(item.lineTotal) }}</span>
                  </li>
                }
              </ul>
            </div>
            @if (resume.snapshot.extraNames.length > 0) {
              <div>
                <p class="text-xs font-semibold uppercase tracking-wider text-[#A99C8E]">Asistentes</p>
                <p>{{ resume.snapshot.assistantName }} · {{ resume.snapshot.extraNames.join(', ') }}</p>
              </div>
            }
          </div>

          <div class="mt-5 grid gap-4">
            <div>
              <label class="form-label" for="resume_card_holder">Titular de la tarjeta *</label>
              <input
                id="resume_card_holder"
                class="form-input"
                autocomplete="cc-name"
                maxlength="80"
                placeholder="Nombre como aparece en la tarjeta"
                [value]="cardHolder()"
                (input)="onHolderInput($event)"
              />
            </div>
            <div>
              <label class="form-label">Datos de la tarjeta *</label>
              <div
                #resumeCardElement
                class="rounded-xl border border-[#5A4530] bg-[#1B130D] px-3 py-3"
              ></div>
              @if (cardElementError()) {
                <p class="mt-1 text-sm text-[#F0BDB2]">{{ cardElementError() }}</p>
              }
            </div>
          </div>

          @if (resumeError()) {
            <p role="alert" class="mt-4 rounded-xl border border-[#7A4A3C] bg-[#3A211A] px-3 py-2 text-sm text-[#F0BDB2]">
              {{ resumeError() }}
            </p>
          }

          <p class="mt-4 text-sm text-[#A99C8E]">
            Pago seguro con tarjeta mediante Stripe. Si tu banco lo requiere, se abrirá la verificación 3D Secure.
          </p>

          <div class="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              class="button-primary"
              [disabled]="resumeBusy()"
              (click)="payPending()"
            >
              {{ resumeBusy() ? 'Procesando...' : 'Pagar ' + formatPrice(resume.order.amount) }}
            </button>
            <button
              type="button"
              class="button-secondary"
              [disabled]="resumeBusy()"
              (click)="dismissPending()"
            >
              Descartar
            </button>
          </div>
        </div>
      } @else if (store.loading() && !store.cart()) {
        <app-skeleton-loader tone="dark" [count]="3" />
      } @else if (store.error() && !store.cart()) {
        <app-error-state tone="dark" [message]="store.error() ?? ''" (retry)="reload()" />
      } @else if (items().length === 0) {
        <app-empty-state
          tone="dark"
          title="No hay reservas en el carrito"
          message="Añade una salida desde la tienda para poder completar el checkout."
        >
          <a routerLink="/shop" class="button-primary">Ir a la tienda</a>
        </app-empty-state>
      } @else {
        @if (store.error()) {
          <p role="alert" class="mb-4 rounded-xl border border-[#7A4A3C] bg-[#3A211A] px-3 py-2 text-sm text-[#F0BDB2]">
            {{ store.error() }}
          </p>
        }

        <nav aria-label="Pasos del checkout">
          <ol class="flex items-center gap-2 overflow-x-auto pb-1">
            @for (s of steps; track s.id; let last = $last) {
              <li class="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  [class]="stepClass(s.id)"
                  [disabled]="s.id > maxStep()"
                  [attr.aria-current]="step() === s.id ? 'step' : null"
                  (click)="goTo(s.id)"
                >
                  <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-current text-xs font-semibold">
                    {{ s.id }}
                  </span>
                  <span class="hidden truncate text-xs font-medium sm:inline">{{ s.label }}</span>
                  <span class="truncate text-xs font-medium sm:hidden">{{ s.short }}</span>
                </button>
                @if (!last) {
                  <span class="hidden h-px w-4 shrink-0 bg-[#4A3827] sm:block"></span>
                }
              </li>
            }
          </ol>
        </nav>

        <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div class="min-w-0 space-y-6">
            <!--
              El contenedor de Stripe se mantiene montado aunque el usuario avance
              al resumen: así conserva los datos de la tarjeta y no hay que volver
              a introducirlos antes de pagar.
            -->
            <section
              [class.hidden]="step() !== 4"
              class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6"
            >
              <h2 class="text-lg font-semibold text-[#F5F0E6]">Pago con tarjeta</h2>
              <p class="mt-1 text-sm text-[#A99C8E]">
                El cobro se realiza de forma segura mediante Stripe. AllerSafe no almacena los datos de tu tarjeta.
              </p>

              <p class="mt-4 rounded-xl border border-[#5A4530] bg-[#1B130D] px-3 py-2 text-sm text-[#E0BD78]">
                Pago seguro con tarjeta mediante Stripe. Si tu banco lo requiere, se abrirá la verificación 3D Secure.
              </p>

              <div class="mt-5 grid gap-4">
                <div>
                  <label class="form-label" for="card_holder">Titular de la tarjeta *</label>
                  <input
                    id="card_holder"
                    class="form-input"
                    autocomplete="cc-name"
                    maxlength="80"
                    placeholder="Nombre como aparece en la tarjeta"
                    [value]="cardHolder()"
                    (input)="onHolderInput($event)"
                  />
                </div>
                <div>
                  <label class="form-label">Datos de la tarjeta *</label>
                  <div
                    #stripeCardElement
                    class="rounded-xl border border-[#5A4530] bg-[#1B130D] px-3 py-3"
                  ></div>
                  @if (cardElementError()) {
                    <p class="mt-1 text-sm text-[#F0BDB2]">{{ cardElementError() }}</p>
                  }
                  @if (!cardElementReady() && !cardElementError()) {
                    <p class="mt-1 text-xs text-[#8E7F6F]">Cargando formulario de pago seguro...</p>
                  }
                </div>
              </div>
            </section>

            @switch (step()) {
              @case (1) {
                <section class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                  <h2 class="text-lg font-semibold text-[#F5F0E6]">Tu cesta</h2>
                  <p class="mt-1 text-sm text-[#A99C8E]">
                    Ajusta las plazas o elimina artículos. El resumen se actualiza automáticamente.
                  </p>
                  <div class="mt-4">
                    <app-cart-details
                      [items]="items()"
                      [busy]="cartBusy()"
                      (increase)="increase($event)"
                      (decrease)="decrease($event)"
                      (remove)="remove($event)"
                    />
                  </div>
                </section>
              }

              @case (2) {
                <section class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                  <h2 class="text-lg font-semibold text-[#F5F0E6]">Datos del asistente</h2>
                  <p class="mt-1 text-sm text-[#A99C8E]">
                    Usaremos estos datos para identificar la reserva. El correo y el teléfono no se almacenan en el pedido.
                  </p>

                  <form [formGroup]="assistantForm" (ngSubmit)="next()" class="mt-5 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label class="form-label" for="assistant_first_name">Nombre *</label>
                      <input
                        id="assistant_first_name"
                        class="form-input"
                        formControlName="first_name"
                        maxlength="80"
                        (input)="clearStepError()"
                      />
                      @if (assistantErrorFor('first_name'); as error) {
                        <p class="mt-1 text-sm text-[#F0BDB2]">{{ error }}</p>
                      }
                    </div>
                    <div>
                      <label class="form-label" for="assistant_last_name">Apellidos *</label>
                      <input
                        id="assistant_last_name"
                        class="form-input"
                        formControlName="last_name"
                        maxlength="80"
                        (input)="clearStepError()"
                      />
                      @if (assistantErrorFor('last_name'); as error) {
                        <p class="mt-1 text-sm text-[#F0BDB2]">{{ error }}</p>
                      }
                    </div>
                    <div>
                      <label class="form-label" for="assistant_email">Correo electrónico *</label>
                      <input
                        id="assistant_email"
                        type="email"
                        class="form-input"
                        formControlName="email"
                        maxlength="120"
                        (input)="clearStepError()"
                      />
                      @if (assistantErrorFor('email'); as error) {
                        <p class="mt-1 text-sm text-[#F0BDB2]">{{ error }}</p>
                      }
                    </div>
                    <div>
                      <label class="form-label" for="assistant_phone">Teléfono *</label>
                      <input
                        id="assistant_phone"
                        type="tel"
                        class="form-input"
                        formControlName="phone"
                        maxlength="30"
                        (input)="clearStepError()"
                      />
                      @if (assistantErrorFor('phone'); as error) {
                        <p class="mt-1 text-sm text-[#F0BDB2]">{{ error }}</p>
                      }
                    </div>
                  </form>

                  @if (extraParticipants().length > 0) {
                    <div class="mt-6 space-y-4">
                      <div>
                        <h3 class="text-base font-semibold text-[#F5F0E6]">Otros asistentes</h3>
                        <p class="mt-1 text-sm text-[#A99C8E]">
                          Indica el nombre y los apellidos de cada plaza adicional.
                        </p>
                      </div>
                      @for (extra of extraParticipants(); track extra.key; let index = $index) {
                        <div class="rounded-xl border border-[#4A3827] bg-[#1B130D] p-4">
                          <p class="text-sm font-semibold text-[#F5F0E6]">Asistente {{ index + 2 }}</p>
                          <p class="text-xs text-[#A99C8E]">
                            {{ extra.eventName }} · {{ formatDate(extra.start_datetime) }} ·
                            {{ formatTime(extra.start_datetime) }}
                          </p>
                          <div class="mt-3 grid gap-3 sm:grid-cols-2">
                            <div>
                              <label class="form-label" [for]="'extra_first_name_' + index">Nombre *</label>
                              <input
                                [id]="'extra_first_name_' + index"
                                class="form-input"
                                maxlength="80"
                                [value]="extra.first_name"
                                (input)="updateExtra(index, 'first_name', $event)"
                              />
                            </div>
                            <div>
                              <label class="form-label" [for]="'extra_last_name_' + index">Apellidos *</label>
                              <input
                                [id]="'extra_last_name_' + index"
                                class="form-input"
                                maxlength="80"
                                [value]="extra.last_name"
                                (input)="updateExtra(index, 'last_name', $event)"
                              />
                            </div>
                          </div>
                        </div>
                      }
                    </div>
                  }
                </section>
              }

              @case (3) {
                <section class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                  <h2 class="text-lg font-semibold text-[#F5F0E6]">Modalidad y acceso</h2>
                  <p class="mt-1 text-sm text-[#A99C8E]">
                    Esta experiencia se imparte de forma presencial en el aula.
                  </p>

                  <div class="mt-5 rounded-xl border border-brand/60 bg-brand/10 p-4">
                    <div class="flex items-start gap-3">
                      <span class="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-gray-950">✓</span>
                      <div>
                        <p class="font-semibold text-[#F5F0E6]">Presencial en el aula</p>
                        <p class="mt-1 text-sm text-[#A99C8E]">
                          Asistirás a la experiencia en la ubicación indicada para cada salida.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div class="mt-5 space-y-2">
                    @for (item of items(); track item._id) {
                      <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#4A3827] px-4 py-3 text-sm">
                        <span class="text-[#F5F0E6]">{{ departureEventName(item.departure) }}</span>
                        <span class="text-[#A99C8E]">{{ locationName(item.departure) }}</span>
                      </div>
                    }
                  </div>

                  <div class="mt-5 rounded-xl border border-[#4A3827] bg-[#1B130D] p-4">
                    <p class="font-semibold text-[#F5F0E6]">Acceso a tu reserva</p>
                    <p class="mt-1 text-sm text-[#A99C8E]">
                      Al finalizar la compra, tu reserva aparecerá en «Mis reservas» dentro de tu perfil.
                      Desde allí podrás consultar los detalles y el estado de cada plaza.
                    </p>
                  </div>
                </section>
              }

              @case (5) {
                <section class="space-y-4">
                  <div class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                    <div class="flex items-center justify-between gap-3">
                      <h2 class="text-lg font-semibold text-[#F5F0E6]">Artículos</h2>
                      <button type="button" class="text-sm text-[#E0BD78] hover:underline" (click)="goTo(1)">Editar</button>
                    </div>
                    <ul class="mt-3 divide-y divide-[#4A3827]">
                      @for (item of items(); track item._id) {
                        <li class="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                          <div>
                            <p class="font-medium text-[#F5F0E6]">{{ departureEventName(item.departure) }}</p>
                            <p class="text-[#A99C8E]">
                              {{ item.quantity }} plaza(s) · {{ formatPrice(item.departure.price) }} c/u
                            </p>
                          </div>
                          <span class="font-semibold text-[#E0BD78]">
                            {{ formatPrice(item.quantity * item.departure.price) }}
                          </span>
                        </li>
                      }
                    </ul>
                  </div>

                  <div class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                    <div class="flex items-center justify-between gap-3">
                      <h2 class="text-lg font-semibold text-[#F5F0E6]">Asistente</h2>
                      <button type="button" class="text-sm text-[#E0BD78] hover:underline" (click)="goTo(2)">Editar</button>
                    </div>
                    <div class="mt-3 space-y-1 text-sm">
                      <p class="font-medium text-[#F5F0E6]">{{ assistantName() }}</p>
                      <p class="text-[#A99C8E]">
                        {{ assistantForm.controls.email.value }} · {{ assistantForm.controls.phone.value }}
                      </p>
                      @if (extraParticipants().length > 0) {
                        <p class="text-[#A99C8E]">Otros asistentes: {{ extraNames().join(', ') }}</p>
                      }
                    </div>
                  </div>

                  <div class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                    <div class="flex items-center justify-between gap-3">
                      <h2 class="text-lg font-semibold text-[#F5F0E6]">Modalidad y acceso</h2>
                      <button type="button" class="text-sm text-[#E0BD78] hover:underline" (click)="goTo(3)">Editar</button>
                    </div>
                    <p class="mt-3 text-sm text-[#F5F0E6]">Presencial en el aula</p>
                    <p class="text-sm text-[#A99C8E]">{{ locations().join(' · ') }}</p>
                    <p class="mt-1 text-sm text-[#A99C8E]">Acceso disponible en «Mis reservas».</p>
                  </div>

                  <div class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                    <div class="flex items-center justify-between gap-3">
                      <h2 class="text-lg font-semibold text-[#F5F0E6]">Método de pago</h2>
                      <button type="button" class="text-sm text-[#E0BD78] hover:underline" (click)="goTo(4)">Editar</button>
                    </div>
                    <p class="mt-3 text-sm text-[#F5F0E6]">Tarjeta (Stripe)</p>
                    <p class="text-sm text-[#A99C8E]">
                      Pago seguro mediante Stripe. Si tu banco lo requiere, se abrirá la verificación 3D Secure.
                    </p>
                  </div>

                  <div class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                    <h2 class="text-lg font-semibold text-[#F5F0E6]">Desglose</h2>
                    <div class="mt-3 space-y-2 text-sm">
                      <div class="flex justify-between gap-3">
                        <span class="text-[#A99C8E]">Subtotal ({{ store.totalProducts() }} plazas)</span>
                        <span class="text-[#F5F0E6]">{{ formatPrice(store.totalPrice()) }}</span>
                      </div>
                      <div class="flex justify-between gap-3 border-t border-[#4A3827] pt-2 text-base font-semibold">
                        <span class="text-[#F5F0E6]">Total</span>
                        <span class="text-[#E0BD78]">{{ formatPrice(store.totalPrice()) }}</span>
                      </div>
                    </div>
                  </div>
                </section>
              }
            }

            @if (stepError()) {
              <p role="alert" class="rounded-xl border border-[#7A4A3C] bg-[#3A211A] px-3 py-2 text-sm text-[#F0BDB2]">
                {{ stepError() }}
              </p>
            }

            @if (submitError()) {
              <p role="alert" class="rounded-xl border border-[#7A4A3C] bg-[#3A211A] px-3 py-2 text-sm text-[#F0BDB2]">
                {{ submitError() }}
              </p>
            }

            <div class="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                class="button-secondary"
                [disabled]="step() === 1 || submitting()"
                (click)="back()"
              >
                Volver
              </button>
              <a routerLink="/cart" class="text-sm text-[#A99C8E] hover:text-[#E0BD78]">Volver al carrito</a>
            </div>
          </div>

          <aside class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-5 lg:sticky lg:top-24">
            <h2 class="text-lg font-semibold text-[#F5F0E6]">Resumen de compra</h2>
            <ul class="mt-4 space-y-3">
              @for (item of items(); track item._id) {
                <li class="flex items-start justify-between gap-3 text-sm">
                  <div class="min-w-0">
                    <p class="truncate font-medium text-[#F5F0E6]">{{ departureEventName(item.departure) }}</p>
                    <p class="text-xs text-[#A99C8E]">
                      {{ item.quantity }} plaza(s) · {{ formatPrice(item.departure.price) }} c/u
                    </p>
                  </div>
                  <span class="whitespace-nowrap font-semibold text-[#E0BD78]">
                    {{ formatPrice(item.quantity * item.departure.price) }}
                  </span>
                </li>
              }
            </ul>
            <div class="mt-4 space-y-2 border-t border-[#4A3827] pt-4 text-sm">
              <div class="flex justify-between gap-3">
                <span class="text-[#A99C8E]">Plazas</span>
                <span class="text-[#F5F0E6]">{{ store.totalProducts() }}</span>
              </div>
              <div class="flex justify-between gap-3">
                <span class="text-[#A99C8E]">Subtotal</span>
                <span class="text-[#F5F0E6]">{{ formatPrice(store.totalPrice()) }}</span>
              </div>
              <div class="flex justify-between gap-3 border-t border-[#4A3827] pt-2 text-base font-semibold">
                <span class="text-[#F5F0E6]">Total</span>
                <span class="text-[#E0BD78]">{{ formatPrice(store.totalPrice()) }}</span>
              </div>
            </div>
            <button
              type="button"
              class="button-primary mt-5 w-full"
              [disabled]="primaryDisabled()"
              (click)="next()"
            >
              {{ primaryLabel() }}
            </button>
            <p class="mt-3 text-center text-xs text-[#8E7F6F]">
              Pago seguro con tarjeta mediante Stripe. No almacenamos los datos de tu tarjeta.
            </p>
          </aside>
        </div>
        }
      }
    </section>
  `
})
export class Checkout implements OnInit, OnDestroy {
  protected readonly store = inject(CartStore);
  private readonly service = inject(CheckoutService);
  private readonly ordersService = inject(OrdersService);
  private readonly paymentsService = inject(PaymentsService);
  private checkoutAttempt: { fingerprint: string; key: string } | null = null;
  private readonly auth = inject(AuthStore);
  private readonly profileService = inject(ProfileService);
  private readonly fb = inject(FormBuilder);

  private readonly stripeCardElement =
    viewChild<ElementRef<HTMLDivElement>>('stripeCardElement');
  private readonly resumeCardElement =
    viewChild<ElementRef<HTMLDivElement>>('resumeCardElement');

  private stripe: Stripe | null = null;
  private stripeLoadPromise: Promise<Stripe | null> | null = null;
  private cardElement: StripeCardElement | null = null;
  private cardHost: HTMLElement | null = null;
  private destroyed = false;

  protected readonly steps = CHECKOUT_STEPS;

  protected readonly step = signal<Step>(1);
  protected readonly maxStep = signal<Step>(1);
  protected readonly cartBusy = signal(false);
  protected readonly submitting = signal(false);
  protected readonly stepError = signal<string | null>(null);
  protected readonly submitError = signal<string | null>(null);
  protected readonly confirmed = signal<Order | null>(null);
  protected readonly confirmation = signal<ConfirmationSnapshot | null>(null);
  protected readonly extraParticipants = signal<ExtraParticipant[]>([]);

  protected readonly pendingOrder = signal<Order | null>(null);
  protected readonly pendingResume = signal<PendingPayment | null>(null);
  protected readonly resumeBusy = signal(false);
  protected readonly resumeError = signal<string | null>(null);

  protected readonly cardHolder = signal('');
  protected readonly cardComplete = signal(false);
  protected readonly cardElementError = signal<string | null>(null);
  protected readonly cardElementReady = signal(false);

  protected readonly assistantForm = this.fb.nonNullable.group({
    first_name: ['', [Validators.required, Validators.maxLength(80)]],
    last_name: ['', [Validators.required, Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    phone: ['', [Validators.required, Validators.pattern(PHONE_PATTERN)]]
  });

  protected readonly items = computed(() => this.store.cart()?.items ?? []);

  protected readonly locations = computed(() => {
    const names = new Set<string>();
    for (const item of this.items()) {
      names.add(this.locationName(item.departure));
    }
    return [...names];
  });

  protected readonly primaryLabel = computed(() => {
    if (this.submitting()) return 'Procesando...';
    return this.step() === 5 ? 'Confirmar y pagar' : 'Continuar';
  });

  protected readonly primaryDisabled = computed(
    () => this.submitting() || this.cartBusy() || this.items().length === 0
  );

  protected readonly departureEventName = departureEventName;
  protected readonly formatDate = formatDate;
  protected readonly formatTime = formatTime;
  protected readonly formatPrice = formatPrice;

  ngOnInit(): void {
    void this.init();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.destroyCardElement();
  }

  private async init(): Promise<void> {
    await this.reload();
    await this.restorePending();
    await this.prefillAssistant();
  }

  protected async reload(): Promise<void> {
    this.confirmed.set(null);
    this.confirmation.set(null);
    this.submitError.set(null);
    this.stepError.set(null);
    await this.store.load();
    this.syncExtraParticipants();
  }

  protected async increase(departureId: string): Promise<void> {
    await this.mutateCart(() => this.store.increase(departureId));
  }

  protected async decrease(departureId: string): Promise<void> {
    await this.mutateCart(() => this.store.decrease(departureId));
  }

  protected async remove(departureId: string): Promise<void> {
    await this.mutateCart(() => this.store.remove(departureId));
  }

  protected goTo(step: number): void {
    if (step < 1 || step > 5 || step > this.maxStep()) return;
    this.step.set(step as Step);
    this.stepError.set(null);
    this.submitError.set(null);
    if (step === 4) this.scheduleCardMount();
    this.scrollTop();
  }

  protected next(): void {
    if (this.submitting()) return;
    if (!this.validateCurrentStep()) return;

    if (this.step() === 5) {
      void this.submit();
      return;
    }

    const nextStep = (this.step() + 1) as Step;
    this.step.set(nextStep);
    this.maxStep.set(Math.max(this.maxStep(), nextStep) as Step);
    this.stepError.set(null);
    this.submitError.set(null);
    if (nextStep === 4) this.scheduleCardMount();
    this.scrollTop();
  }

  protected back(): void {
    if (this.step() === 1) return;
    const previous = (this.step() - 1) as Step;
    this.step.set(previous);
    this.stepError.set(null);
    this.submitError.set(null);
    if (previous === 4) this.scheduleCardMount();
    this.scrollTop();
  }

  protected stepClass(id: Step): string {
    const base =
      'flex w-full min-w-[7.5rem] items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed ';
    if (this.step() === id) return base + 'border-brand bg-brand/10 text-[#E0BD78]';
    if (id <= this.maxStep()) return base + 'border-[#5A6A3E] bg-[#2E3A22] text-[#D6E0B8]';
    return base + 'border-[#4A3827] bg-[#24170F] text-[#A99C8E] opacity-60';
  }

  protected clearStepError(): void {
    if (this.stepError()) this.stepError.set(null);
  }

  protected updateExtra(
    index: number,
    field: 'first_name' | 'last_name',
    event: Event
  ): void {
    const value = (event.target as HTMLInputElement).value;
    this.extraParticipants.set(
      this.extraParticipants().map((participant, current) =>
        current === index ? { ...participant, [field]: value } : participant
      )
    );
    this.clearStepError();
  }

  protected onHolderInput(event: Event): void {
    this.cardHolder.set((event.target as HTMLInputElement).value);
    this.clearStepError();
    this.submitError.set(null);
    this.resumeError.set(null);
  }

  protected assistantErrorFor(
    name: 'first_name' | 'last_name' | 'email' | 'phone'
  ): string | null {
    const control = this.assistantForm.controls[name];
    if (!control || !control.touched || control.valid) return null;
    if (control.hasError('required')) return 'Este campo es obligatorio.';
    if (control.hasError('email')) return 'Introduce un correo electrónico válido.';
    if (control.hasError('pattern')) return 'Introduce un teléfono válido.';
    if (control.hasError('maxlength')) return 'El valor es demasiado largo.';
    return 'Valor no válido.';
  }

  protected locationName(departure: Departure): string {
    const event = departure.event;
    if (!event || typeof event === 'string') return 'Ubicación por confirmar';
    const location = event.location;
    if (!location) return 'Ubicación por confirmar';
    return typeof location === 'string' ? location : location.name;
  }

  protected assistantName(): string {
    const main = this.assistantForm.getRawValue();
    const name = [main.first_name, main.last_name]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' ');
    return name || 'Asistente sin nombre';
  }

  protected extraNames(): string[] {
    return this.extraParticipants()
      .map((participant) =>
        [participant.first_name, participant.last_name]
          .map((part) => part.trim())
          .filter(Boolean)
          .join(' ')
      )
      .filter(Boolean);
  }

  protected paymentLabel(order: Order): string {
    return order.payment ? PAYMENT_STATUS_LABELS[order.payment.status] : '—';
  }

  protected async payPending(): Promise<void> {
    const resume = this.pendingResume();
    if (!resume || this.resumeBusy()) return;

    this.resumeBusy.set(true);
    this.resumeError.set(null);

    try {
      const paid = await this.payOrder(resume.order);
      this.completePayment(paid, resume.snapshot);
    } catch (error) {
      this.resumeError.set(this.describePaymentError(error));
    } finally {
      this.resumeBusy.set(false);
    }
  }

  protected dismissPending(): void {
    if (this.resumeBusy()) return;
    this.clearPendingCheckout();
    this.pendingResume.set(null);
    this.destroyCardElement();
    this.resumeError.set(null);
    void this.store.load();
  }

  private async prefillAssistant(): Promise<void> {
    const user = this.auth.user();
    if (user) {
      const parts = user.name.trim().split(/\s+/);
      const first = parts.shift() ?? '';
      const last = parts.join(' ');
      this.assistantForm.patchValue({
        first_name: first,
        last_name: last,
        email: user.email
      });
    }

    try {
      const profile = await firstValueFrom(this.profileService.get());
      this.assistantForm.patchValue({
        first_name:
          profile.first_name?.trim() || this.assistantForm.controls.first_name.value,
        last_name:
          profile.last_name?.trim() || this.assistantForm.controls.last_name.value,
        phone: profile.phone?.trim() || ''
      });
    } catch {
      // El perfil es opcional: el checkout funciona sin él.
    }
  }

  private async mutateCart(action: () => Promise<boolean>): Promise<void> {
    if (this.cartBusy()) return;
    this.cartBusy.set(true);
    const ok = await action();
    if (ok) this.syncExtraParticipants();
    this.cartBusy.set(false);
  }

  private syncExtraParticipants(): void {
    const existing = new Map(
      this.extraParticipants().map((participant) => [participant.key, participant])
    );
    const next: ExtraParticipant[] = [];
    let isFirstSeat = true;

    for (const item of this.items()) {
      for (let seat = 0; seat < item.quantity; seat += 1) {
        if (isFirstSeat) {
          isFirstSeat = false;
          continue;
        }
        const key = `${item._id}-${seat}`;
        next.push(
          existing.get(key) ?? {
            key,
            eventName: departureEventName(item.departure),
            start_datetime: item.departure.start_datetime,
            first_name: '',
            last_name: ''
          }
        );
      }
    }

    this.extraParticipants.set(next);
  }

  private validateCurrentStep(): boolean {
    this.stepError.set(null);

    if (this.step() === 1) {
      if (this.items().length === 0) {
        this.stepError.set('Tu cesta está vacía. Añade una salida desde la tienda.');
        return false;
      }
      return true;
    }

    if (this.step() === 2) {
      this.assistantForm.markAllAsTouched();
      if (this.assistantForm.invalid) {
        this.stepError.set('Revisa los datos del asistente.');
        return false;
      }
      if (
        this.extraParticipants().some(
          (participant) => !participant.first_name.trim() || !participant.last_name.trim()
        )
      ) {
        this.stepError.set('Indica el nombre y los apellidos de cada asistente adicional.');
        return false;
      }
      return true;
    }

    if (this.step() === 3) return true;
    if (this.step() === 4) return this.validatePayment();

    return true;
  }

  private validatePayment(): boolean {
    this.stepError.set(null);

    if (!this.cardHolder().trim()) {
      this.stepError.set('Indica el titular de la tarjeta.');
      return false;
    }

    if (this.cardElementError()) {
      this.stepError.set(this.cardElementError() ?? 'Revisa los datos de la tarjeta.');
      return false;
    }

    if (!this.cardComplete()) {
      this.stepError.set('Completa los datos de la tarjeta.');
      return false;
    }

    return true;
  }

  private buildParticipants(): CheckoutParticipant[] {
    const main = this.assistantForm.getRawValue();
    const extras = this.extraParticipants();
    const participants: CheckoutParticipant[] = [];
    let isFirstSeat = true;
    let extraIndex = 0;

    for (const item of this.items()) {
      for (let seat = 0; seat < item.quantity; seat += 1) {
        const participant = isFirstSeat
          ? { first_name: main.first_name, last_name: main.last_name }
          : {
              first_name: extras[extraIndex]?.first_name ?? '',
              last_name: extras[extraIndex]?.last_name ?? ''
            };

        if (!isFirstSeat) extraIndex += 1;

        participants.push({
          departure: item.departure._id,
          first_name: participant.first_name.trim(),
          last_name: participant.last_name.trim(),
          allergies: [],
          dietary_restrictions: [],
          notes: ''
        });

        isFirstSeat = false;
      }
    }

    return participants;
  }

  private buildSnapshot(): ConfirmationSnapshot {
    const main = this.assistantForm.getRawValue();
    return {
      items: this.items().map((item) => ({
        name: departureEventName(item.departure),
        date: formatDate(item.departure.start_datetime),
        time: formatTime(item.departure.start_datetime),
        quantity: item.quantity,
        unitPrice: item.departure.price,
        lineTotal: item.quantity * item.departure.price
      })),
      assistantName: this.assistantName(),
      assistantEmail: main.email.trim(),
      assistantPhone: main.phone.trim(),
      extraNames: this.extraNames(),
      modality: 'Presencial en el aula',
      locations: this.locations(),
      paymentMethodLabel: 'Tarjeta (Stripe)'
    };
  }

  private async submit(): Promise<void> {
    if (this.submitting()) return;

    this.assistantForm.markAllAsTouched();
    if (this.assistantForm.invalid) {
      this.step.set(2);
      this.stepError.set('Revisa los datos del asistente.');
      return;
    }

    if (
      this.extraParticipants().some(
        (participant) => !participant.first_name.trim() || !participant.last_name.trim()
      )
    ) {
      this.step.set(2);
      this.stepError.set('Indica el nombre y los apellidos de cada asistente adicional.');
      return;
    }

    if (!this.validatePayment()) {
      this.step.set(4);
      this.maxStep.set(Math.max(this.maxStep(), 4) as Step);
      this.scheduleCardMount();
      return;
    }

    if (this.items().length === 0 && !this.pendingOrder()) {
      this.stepError.set('Tu cesta está vacía.');
      return;
    }

    const participants = this.buildParticipants();
    if (participants.some((participant) => !participant.first_name)) {
      this.step.set(2);
      this.stepError.set('Faltan datos de algún asistente.');
      return;
    }

    const snapshot = this.buildSnapshot();
    this.submitting.set(true);
    this.submitError.set(null);

    try {
      let order = this.pendingOrder();

      if (!order) {
        const payload: CheckoutPayload = {
          version: this.store.cart()?.version,
          participants
        };
        const fingerprint = JSON.stringify(payload);
        if (
          !this.checkoutAttempt ||
          this.checkoutAttempt.fingerprint !== fingerprint
        ) {
          this.checkoutAttempt = {
            fingerprint,
            key: globalThis.crypto.randomUUID()
          };
        }

        order = await firstValueFrom(
          this.service.checkout(payload, this.checkoutAttempt.key)
        );

        this.pendingOrder.set(order);
        this.confirmation.set(snapshot);
        this.savePendingCheckout(order, snapshot);
      }

      const paid = await this.payOrder(order);
      this.completePayment(paid, snapshot);
    } catch (error) {
      this.submitError.set(this.describePaymentError(error));
    } finally {
      this.submitting.set(false);
    }
  }

  private async payOrder(order: Order): Promise<Order> {
    const fresh = await firstValueFrom(this.ordersService.getById(order._id));

    if (fresh.status === 'paid') {
      return fresh;
    }

    if (fresh.status !== 'pending') {
      throw new Error('El pedido ya no está pendiente de pago.');
    }

    if (fresh.payment?.status !== 'paid') {
      const intent = await firstValueFrom(
        this.paymentsService.createIntent(order._id)
      );

      if (intent.status !== 'succeeded') {
        const stripe = await this.ensureStripe();

        if (!stripe) {
          throw new Error(
            'No se ha podido cargar Stripe. Revisa la configuración del pago.'
          );
        }

        if (!this.cardElement) {
          throw new Error(
            'No se ha podido cargar el formulario de pago. Recarga la página e inténtalo de nuevo.'
          );
        }

        if (!this.cardHolder().trim()) {
          throw new Error('Indica el titular de la tarjeta.');
        }

        const result = await stripe.confirmCardPayment(intent.client_secret, {
          payment_method: {
            card: this.cardElement,
            billing_details: { name: this.cardHolder().trim() }
          }
        });

        if (result.error) {
          throw new Error(
            result.error.message ?? 'El pago no se ha completado.'
          );
        }

        if (result.paymentIntent?.status !== 'succeeded') {
          throw new Error(
            'El pago no se ha completado. Revisa los datos de la tarjeta o inténtalo de nuevo.'
          );
        }
      }
    }

    return firstValueFrom(this.paymentsService.confirm(order._id));
  }

  private completePayment(
    order: Order,
    snapshot: ConfirmationSnapshot
  ): void {
    this.clearPendingCheckout();
    this.pendingOrder.set(null);
    this.pendingResume.set(null);
    this.checkoutAttempt = null;
    this.destroyCardElement();
    this.confirmation.set(snapshot);
    this.confirmed.set(order);
    this.submitError.set(null);
    this.stepError.set(null);
    this.resumeError.set(null);
    this.step.set(5);
    void this.store.load();
    this.scrollTop();
  }

  private describePaymentError(error: unknown): string {
    if (error instanceof Error && error.message) {
      return error.message;
    }

    const httpMessage = (
      error as { error?: { error?: { message?: string } } } | null
    )?.error?.error?.message;

    if (httpMessage) return httpMessage;

    if ((error as { name?: string } | null)?.name === 'TimeoutError') {
      return 'La operación ha tardado demasiado. Si el pago se completó, vuelve a intentarlo para confirmarlo.';
    }

    return 'No se ha podido completar el pago. Inténtalo de nuevo.';
  }

  private async restorePending(): Promise<void> {
    const stored = this.readPendingCheckout();
    if (!stored) return;

    try {
      const order = await firstValueFrom(
        this.ordersService.getById(stored.orderId)
      );

      if (order.status === 'paid') {
        this.clearPendingCheckout();
        this.confirmation.set(stored.snapshot);
        this.confirmed.set(order);
        return;
      }

      if (order.status === 'pending') {
        this.pendingResume.set({ order, snapshot: stored.snapshot });
        this.scheduleCardMount();
        return;
      }

      this.clearPendingCheckout();
    } catch {
      this.clearPendingCheckout();
    }
  }

  private savePendingCheckout(
    order: Order,
    snapshot: ConfirmationSnapshot
  ): void {
    if (typeof sessionStorage === 'undefined') return;

    const payload: PendingCheckout = {
      orderId: order._id,
      snapshot,
      createdAt: new Date().toISOString()
    };

    try {
      sessionStorage.setItem(PENDING_CHECKOUT_KEY, JSON.stringify(payload));
    } catch {
      // El almacenamiento puede estar deshabilitado; el pago sigue funcionando.
    }
  }

  private readPendingCheckout(): PendingCheckout | null {
    if (typeof sessionStorage === 'undefined') return null;

    try {
      const raw = sessionStorage.getItem(PENDING_CHECKOUT_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as Partial<PendingCheckout> | null;

      if (
        !parsed ||
        typeof parsed.orderId !== 'string' ||
        !parsed.snapshot
      ) {
        sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
        return null;
      }

      return parsed as PendingCheckout;
    } catch {
      return null;
    }
  }

  private clearPendingCheckout(): void {
    if (typeof sessionStorage === 'undefined') return;

    try {
      sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
    } catch {
      // Sin almacenamiento no hay nada que limpiar.
    }
  }

  private scheduleCardMount(): void {
    setTimeout(() => void this.mountStripeCard(), 0);
  }

  private async ensureStripe(): Promise<Stripe | null> {
    if (this.stripe) return this.stripe;

    const key = environment.STRIPE_PUBLISHABLE_KEY?.trim();

    if (!key || key.includes('REPLACE_ME')) {
      this.cardElementError.set(
        'Stripe no está configurado. Añade STRIPE_PUBLISHABLE_KEY en el entorno.'
      );
      return null;
    }

    try {
      this.stripeLoadPromise ??= loadStripe(key);
      this.stripe = await this.stripeLoadPromise;
      return this.stripe;
    } catch {
      this.stripeLoadPromise = null;
      this.cardElementError.set(
        'No se ha podido cargar Stripe. Revisa la clave publicable.'
      );
      return null;
    }
  }

  private async mountStripeCard(): Promise<void> {
    if (this.destroyed) return;

    const host =
      this.stripeCardElement()?.nativeElement ??
      this.resumeCardElement()?.nativeElement ??
      null;

    if (!host || host === this.cardHost) return;

    const stripe = await this.ensureStripe();
    if (!stripe || this.destroyed) return;

    this.destroyCardElement();

    const elements = stripe.elements();
    const card = elements.create('card', {
      hidePostalCode: true,
      style: {
        base: {
          color: '#F5F0E6',
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          fontSize: '16px',
          '::placeholder': { color: '#8E7F6F' }
        },
        invalid: { color: '#F0BDB2' }
      }
    });

    card.on('change', (event) => {
      this.cardComplete.set(Boolean(event.complete));
      this.cardElementError.set(event.error?.message ?? null);
    });

    card.mount(host);
    this.cardElement = card;
    this.cardHost = host;
    this.cardElementReady.set(true);
  }

  private destroyCardElement(): void {
    if (this.cardElement) {
      try {
        this.cardElement.destroy();
      } catch {
        // El elemento ya no existe en el DOM.
      }
    }

    this.cardElement = null;
    this.cardHost = null;
    this.cardComplete.set(false);
    this.cardElementError.set(null);
    this.cardElementReady.set(false);
  }

  private scrollTop(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
}

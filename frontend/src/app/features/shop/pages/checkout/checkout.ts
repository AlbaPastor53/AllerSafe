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
import { Router, RouterLink } from '@angular/router';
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

type Step = 1 | 2 | 3 | 4;

interface StepDefinition {
  id: Step;
  label: string;
  short: string;
}

interface CheckoutAttendee {
  key: string;
  departureId: string;
  eventName: string;
  start_datetime: string;
  seatIndex: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
}

interface AttendeeGroup {
  departureId: string;
  eventName: string;
  start_datetime: string;
  attendees: CheckoutAttendee[];
}

interface CustomerDefaults {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
}

interface ConfirmationItem {
  name: string;
  date: string;
  time: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface ConfirmationAttendee {
  name: string;
  email: string;
  phone: string;
  eventName: string;
  date: string;
  time: string;
}

interface ConfirmationSnapshot {
  items: ConfirmationItem[];
  attendees: ConfirmationAttendee[];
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
  { id: 3, label: 'Método de pago', short: 'Pago' },
  { id: 4, label: 'Resumen', short: 'Resumen' }
];

const PENDING_CHECKOUT_KEY = 'allersafe.pendingCheckout';
const CHECKOUT_DEADLINE_KEY = 'allersafe.checkoutDeadline';
const PHONE_PATTERN = /^[+]?[\d\s().-]{6,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-checkout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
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
        <a
          href="/cart"
          class="button-secondary"
          (click)="leaveCheckout($event)"
        >Volver al carrito</a>
      </div>

      @if (remainingSeconds() !== null) {
        <div class="mb-6 rounded-xl border border-[#5A4530] bg-[#24170F] px-4 py-3 text-sm font-semibold text-[#E0BD78]">
          Tiempo restante de reserva: {{ countdownLabel() }}
        </div>
      }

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
                <p class="text-xs font-semibold uppercase tracking-wider text-[#D6E0B8]/70">Asistentes</p>
                <ul class="mt-2 space-y-2">
                  @for (attendee of snapshot.attendees; track $index) {
                    <li>
                      <p class="font-medium">{{ attendee.name }}</p>
                      <p class="text-[#D6E0B8]/80">
                        {{ attendee.eventName }} · {{ attendee.date }} {{ attendee.time }}
                      </p>
                      <p class="text-[#D6E0B8]/80">{{ attendee.email }} · {{ attendee.phone }}</p>
                    </li>
                  }
                </ul>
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
            @if (resume.snapshot.attendees.length > 0) {
              <div>
                <p class="text-xs font-semibold uppercase tracking-wider text-[#A99C8E]">Asistentes</p>
                <ul class="mt-2 space-y-1">
                  @for (attendee of resume.snapshot.attendees; track $index) {
                    <li>{{ attendee.name }} · {{ attendee.eventName }} ({{ attendee.date }} {{ attendee.time }})</li>
                  }
                </ul>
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
              [disabled]="resumeBusy() || remainingSeconds() === 0"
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
              [class.hidden]="step() !== 3"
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
                    Indica los datos de cada asistente. El primer asistente de cada salida se rellena con tus datos, pero puedes modificarlo.
                  </p>

                  <div class="mt-5 space-y-6">
                    @for (group of attendeeGroups(); track group.departureId) {
                      <div class="space-y-4">
                        <div class="rounded-xl border border-[#5A4530] bg-[#1B130D] px-4 py-3">
                          <p class="text-sm font-semibold text-[#F5F0E6]">{{ group.eventName }}</p>
                          <p class="text-xs text-[#A99C8E]">
                            {{ formatDate(group.start_datetime) }} · {{ formatTime(group.start_datetime) }}
                          </p>
                        </div>

                        @for (attendee of group.attendees; track attendee.key; let i = $index) {
                          <div class="rounded-xl border border-[#4A3827] bg-[#1B130D] p-4">
                            <p class="text-sm font-semibold text-[#F5F0E6]">Asistente {{ i + 1 }}</p>
                            <p class="text-xs text-[#A99C8E]">
                              {{ group.eventName }} · {{ formatDate(group.start_datetime) }} · {{ formatTime(group.start_datetime) }}
                            </p>

                            <div class="mt-3 grid gap-3 sm:grid-cols-2">
                              <div>
                                <label class="form-label" [for]="'attendee_first_name_' + attendee.key">Nombre *</label>
                                <input
                                  [id]="'attendee_first_name_' + attendee.key"
                                  class="form-input"
                                  maxlength="80"
                                  [value]="attendee.first_name"
                                  (input)="updateAttendee(attendee.key, 'first_name', $event)"
                                />
                              </div>
                              <div>
                                <label class="form-label" [for]="'attendee_last_name_' + attendee.key">Apellidos *</label>
                                <input
                                  [id]="'attendee_last_name_' + attendee.key"
                                  class="form-input"
                                  maxlength="80"
                                  [value]="attendee.last_name"
                                  (input)="updateAttendee(attendee.key, 'last_name', $event)"
                                />
                              </div>
                              <div>
                                <label class="form-label" [for]="'attendee_email_' + attendee.key">Correo electrónico *</label>
                                <input
                                  [id]="'attendee_email_' + attendee.key"
                                  type="email"
                                  class="form-input"
                                  maxlength="120"
                                  [value]="attendee.email"
                                  (input)="updateAttendee(attendee.key, 'email', $event)"
                                />
                              </div>
                              <div>
                                <label class="form-label" [for]="'attendee_phone_' + attendee.key">Teléfono *</label>
                                <input
                                  [id]="'attendee_phone_' + attendee.key"
                                  type="tel"
                                  class="form-input"
                                  maxlength="30"
                                  [value]="attendee.phone"
                                  (input)="updateAttendee(attendee.key, 'phone', $event)"
                                />
                              </div>
                            </div>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </section>
              }

              @case (4) {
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
                      <h2 class="text-lg font-semibold text-[#F5F0E6]">Asistentes</h2>
                      <button type="button" class="text-sm text-[#E0BD78] hover:underline" (click)="goTo(2)">Editar</button>
                    </div>
                    <div class="mt-3 space-y-3">
                      @for (group of attendeeGroups(); track group.departureId) {
                        <div>
                          <p class="text-sm font-medium text-[#F5F0E6]">{{ group.eventName }}</p>
                          <p class="text-xs text-[#A99C8E]">
                            {{ formatDate(group.start_datetime) }} · {{ formatTime(group.start_datetime) }}
                          </p>
                          <ul class="mt-2 space-y-1 text-sm text-[#A99C8E]">
                            @for (attendee of group.attendees; track attendee.key; let i = $index) {
                              <li>
                                Asistente {{ i + 1 }}: {{ attendeeName(attendee) }} · {{ attendee.email }} · {{ attendee.phone }}
                              </li>
                            }
                          </ul>
                        </div>
                      }
                    </div>
                  </div>

                  <div class="rounded-2xl border border-[#4A3827] bg-[#24170F] p-6">
                    <div class="flex items-center justify-between gap-3">
                      <h2 class="text-lg font-semibold text-[#F5F0E6]">Método de pago</h2>
                      <button type="button" class="text-sm text-[#E0BD78] hover:underline" (click)="goTo(3)">Editar</button>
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
              <a
                href="/cart"
                class="text-sm text-[#A99C8E] hover:text-[#E0BD78]"
                (click)="leaveCheckout($event)"
              >Volver al carrito</a>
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
  private readonly router = inject(Router);
  private readonly service = inject(CheckoutService);
  private readonly ordersService = inject(OrdersService);
  private readonly paymentsService = inject(PaymentsService);
  private checkoutAttempt: { fingerprint: string; key: string } | null = null;
  private readonly auth = inject(AuthStore);
  private readonly profileService = inject(ProfileService);

  private readonly stripeCardElement =
    viewChild<ElementRef<HTMLDivElement>>('stripeCardElement');
  private readonly resumeCardElement =
    viewChild<ElementRef<HTMLDivElement>>('resumeCardElement');

  private stripe: Stripe | null = null;
  private stripeLoadPromise: Promise<Stripe | null> | null = null;
  private cardElement: StripeCardElement | null = null;
  private cardHost: HTMLElement | null = null;
  private destroyed = false;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private participantsAttached = false;
  private creatingInitialPending = false;

  protected readonly steps = CHECKOUT_STEPS;

  protected readonly step = signal<Step>(1);
  protected readonly maxStep = signal<Step>(1);
  protected readonly cartBusy = signal(false);
  protected readonly submitting = signal(false);
  protected readonly stepError = signal<string | null>(null);
  protected readonly submitError = signal<string | null>(null);
  protected readonly confirmed = signal<Order | null>(null);
  protected readonly confirmation = signal<ConfirmationSnapshot | null>(null);
  protected readonly attendees = signal<CheckoutAttendee[]>([]);
  protected readonly customerDefaults = signal<CustomerDefaults>({
    first_name: '',
    last_name: '',
    email: '',
    phone: ''
  });

  protected readonly pendingOrder = signal<Order | null>(null);
  protected readonly pendingResume = signal<PendingPayment | null>(null);
  protected readonly resumeBusy = signal(false);
  protected readonly resumeError = signal<string | null>(null);

  protected readonly cardHolder = signal('');
  protected readonly cardComplete = signal(false);
  protected readonly cardElementError = signal<string | null>(null);
  protected readonly cardElementReady = signal(false);
  protected readonly remainingSeconds = signal<number | null>(null);

  protected readonly items = computed(() => this.store.cart()?.items ?? []);

  protected readonly attendeeGroups = computed<AttendeeGroup[]>(() => {
    const groups: AttendeeGroup[] = [];
    const byDeparture = new Map<string, AttendeeGroup>();

    for (const attendee of this.attendees()) {
      let group = byDeparture.get(attendee.departureId);
      if (!group) {
        group = {
          departureId: attendee.departureId,
          eventName: attendee.eventName,
          start_datetime: attendee.start_datetime,
          attendees: []
        };
        byDeparture.set(attendee.departureId, group);
        groups.push(group);
      }
      group.attendees.push(attendee);
    }

    return groups;
  });

  protected readonly primaryLabel = computed(() => {
    if (this.submitting()) return 'Procesando...';
    return this.step() === 4 ? 'Confirmar y pagar' : 'Continuar';
  });

  protected readonly primaryDisabled = computed(
    () =>
      this.submitting() ||
      this.cartBusy() ||
      this.items().length === 0 ||
      (this.pendingOrder() !== null && this.remainingSeconds() === 0)
  );

  protected countdownLabel(): string {
    const seconds = this.remainingSeconds();
    if (seconds === null) return '';
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${minutes}:${rest.toString().padStart(2, '0')}`;
  }

  protected readonly departureEventName = departureEventName;
  protected readonly formatDate = formatDate;
  protected readonly formatTime = formatTime;
  protected readonly formatPrice = formatPrice;

  ngOnInit(): void {
    void this.init();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.countdownTimer) clearInterval(this.countdownTimer);
    this.destroyCardElement();
  }

  private async createInitialPending(): Promise<void> {
    if (this.creatingInitialPending || this.pendingOrder() || this.pendingResume() || this.confirmed()) return;
    if (this.items().length === 0) return;

    this.creatingInitialPending = true;
    const snapshot = this.buildSnapshot();
    const fingerprint = JSON.stringify({
      version: this.store.cart()?.version,
      participants: []
    });
    this.checkoutAttempt = {
      fingerprint,
      key: globalThis.crypto.randomUUID()
    };

    try {
      const order = await firstValueFrom(
        this.service.checkout(
          { version: this.store.cart()?.version, participants: [] },
          this.checkoutAttempt.key
        )
      );
      this.pendingOrder.set(order);
      this.confirmation.set(snapshot);
      this.savePendingCheckout(order, snapshot);
      this.startCountdown(order);
    } catch (error) {
      this.submitError.set(this.describePaymentError(error));
    } finally {
      this.creatingInitialPending = false;
    }
  }

  private async init(): Promise<void> {
    await this.reload();
    await this.restorePending();
    if (!this.confirmed() && !this.pendingResume() && this.items().length > 0 && this.remainingSeconds() !== 0) {
      await this.createInitialPending();
    }
    await this.prefillAssistant();
  }

  protected async reload(): Promise<void> {
    this.confirmed.set(null);
    this.confirmation.set(null);
    this.submitError.set(null);
    this.stepError.set(null);
    await this.store.load();
    this.syncAttendees();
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
    if (step < 1 || step > 4 || step > this.maxStep()) return;
    this.step.set(step as Step);
    this.stepError.set(null);
    this.submitError.set(null);
    if (step === 3) this.scheduleCardMount();
    this.scrollTop();
  }

  protected next(): void {
    if (this.submitting()) return;
    if (!this.validateCurrentStep()) return;

    if (this.step() === 4) {
      void this.submit();
      return;
    }

    const nextStep = (this.step() + 1) as Step;
    this.step.set(nextStep);
    this.maxStep.set(Math.max(this.maxStep(), nextStep) as Step);
    this.stepError.set(null);
    this.submitError.set(null);
    if (nextStep === 3) this.scheduleCardMount();
    this.scrollTop();
  }

  protected back(): void {
    if (this.step() === 1) return;
    const previous = (this.step() - 1) as Step;
    this.step.set(previous);
    this.stepError.set(null);
    this.submitError.set(null);
    if (previous === 3) this.scheduleCardMount();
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

  protected updateAttendee(
    key: string,
    field: 'first_name' | 'last_name' | 'email' | 'phone',
    event: Event
  ): void {
    const value = (event.target as HTMLInputElement).value;
    this.attendees.set(
      this.attendees().map((attendee) =>
        attendee.key === key ? { ...attendee, [field]: value } : attendee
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

  protected attendeeName(attendee: CheckoutAttendee): string {
    const name = [attendee.first_name, attendee.last_name]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' ');
    return name || 'Asistente sin nombre';
  }

  protected paymentLabel(order: Order): string {
    return order.payment ? PAYMENT_STATUS_LABELS[order.payment.status] : '—';
  }

  protected async payPending(): Promise<void> {
    const resume = this.pendingResume();
    if (!resume || this.resumeBusy() || this.remainingSeconds() === 0) return;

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

  protected async leaveCheckout(event: Event): Promise<void> {
    event.preventDefault();

    const order = this.pendingOrder() ?? this.pendingResume()?.order ?? null;
    if (order) {
      try {
        await firstValueFrom(this.ordersService.cancelPending(order._id));
      } catch {
        // Navegar igualmente evita dejar un temporizador activo en el frontend.
      }
    }

    this.stopCountdown();
    this.clearPendingCheckout();
    this.clearCheckoutDeadline();
    this.remainingSeconds.set(null);
    this.pendingOrder.set(null);
    this.pendingResume.set(null);
    this.checkoutAttempt = null;
    await this.router.navigate(['/cart']);
  }

  protected dismissPending(): void {
    if (this.resumeBusy()) return;
    const resume = this.pendingResume();
    if (resume) {
      void this.ordersService.cancelPending(resume.order._id).subscribe();
    }
    this.clearPendingCheckout();
    this.clearCheckoutDeadline();
    this.pendingResume.set(null);
    this.destroyCardElement();
    this.resumeError.set(null);
    void this.store.load();
  }

  private async prefillAssistant(): Promise<void> {
    const defaults: CustomerDefaults = {
      first_name: '',
      last_name: '',
      email: '',
      phone: ''
    };

    const user = this.auth.user();
    if (user) {
      const parts = user.name.trim().split(/\s+/).filter(Boolean);
      defaults.first_name = parts.shift() ?? '';
      defaults.last_name = parts.join(' ');
      defaults.email = user.email?.trim() ?? '';
    }

    try {
      const profile = await firstValueFrom(this.profileService.get());
      defaults.first_name = profile.first_name?.trim() || defaults.first_name;
      defaults.last_name = profile.last_name?.trim() || defaults.last_name;
      defaults.phone = profile.phone?.trim() || defaults.phone;
    } catch {
      // El perfil es opcional: el checkout funciona sin él.
    }

    this.customerDefaults.set(defaults);
    this.applyCustomerDefaultsToEmptyFirstSeats();
  }

  private async mutateCart(action: () => Promise<boolean>): Promise<void> {
    if (this.cartBusy()) return;
    this.cartBusy.set(true);
    const ok = await action();
    if (ok) this.syncAttendees();
    this.cartBusy.set(false);
  }

  private syncAttendees(): void {
    const existing = new Map(
      this.attendees().map((attendee) => [attendee.key, attendee])
    );
    const defaults = this.customerDefaults();
    const next: CheckoutAttendee[] = [];

    for (const item of this.items()) {
      const departureId = item.departure._id;
      const eventName = departureEventName(item.departure);
      const start_datetime = item.departure.start_datetime;

      for (let seat = 0; seat < item.quantity; seat += 1) {
        const key = `${item._id}-${seat}`;
        const previous = existing.get(key);

        if (previous) {
          next.push({
            ...previous,
            departureId,
            eventName,
            start_datetime,
            seatIndex: seat
          });
          continue;
        }

        const shouldPrefill = seat === 0;
        next.push({
          key,
          departureId,
          eventName,
          start_datetime,
          seatIndex: seat,
          first_name: shouldPrefill ? defaults.first_name : '',
          last_name: shouldPrefill ? defaults.last_name : '',
          email: shouldPrefill ? defaults.email : '',
          phone: shouldPrefill ? defaults.phone : ''
        });
      }
    }

    this.attendees.set(next);
  }

  private applyCustomerDefaultsToEmptyFirstSeats(): void {
    const defaults = this.customerDefaults();
    const hasDefaults =
      !!defaults.first_name.trim() ||
      !!defaults.last_name.trim() ||
      !!defaults.email.trim() ||
      !!defaults.phone.trim();

    if (!hasDefaults) return;

    this.attendees.set(
      this.attendees().map((attendee) => {
        if (attendee.seatIndex !== 0) return attendee;

        const isEmpty =
          !attendee.first_name.trim() &&
          !attendee.last_name.trim() &&
          !attendee.email.trim() &&
          !attendee.phone.trim();

        if (!isEmpty) return attendee;

        return {
          ...attendee,
          first_name: defaults.first_name,
          last_name: defaults.last_name,
          email: defaults.email,
          phone: defaults.phone
        };
      })
    );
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
      const attendees = this.attendees();
      if (attendees.length === 0) {
        this.stepError.set('No hay asistentes para esta reserva.');
        return false;
      }

      for (const attendee of attendees) {
        const firstName = attendee.first_name.trim();
        const lastName = attendee.last_name.trim();
        const email = attendee.email.trim();
        const phone = attendee.phone.trim();

        if (!firstName || !lastName || !email || !phone) {
          this.stepError.set(
            'Completa nombre, apellidos, correo y teléfono de cada asistente.'
          );
          return false;
        }

        if (!EMAIL_PATTERN.test(email)) {
          this.stepError.set('Revisa el correo electrónico de cada asistente.');
          return false;
        }

        if (!PHONE_PATTERN.test(phone)) {
          this.stepError.set('Revisa el teléfono de cada asistente.');
          return false;
        }
      }

      return true;
    }

    if (this.step() === 3) return this.validatePayment();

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
    return this.attendees().map((attendee) => ({
      departure: attendee.departureId,
      first_name: attendee.first_name.trim(),
      last_name: attendee.last_name.trim(),
      email: attendee.email.trim(),
      phone: attendee.phone.trim(),
      allergies: [],
      dietary_restrictions: [],
      notes: ''
    }));
  }

  private buildSnapshot(): ConfirmationSnapshot {
    return {
      items: this.items().map((item) => ({
        name: departureEventName(item.departure),
        date: formatDate(item.departure.start_datetime),
        time: formatTime(item.departure.start_datetime),
        quantity: item.quantity,
        unitPrice: item.departure.price,
        lineTotal: item.quantity * item.departure.price
      })),
      attendees: this.attendees().map((attendee) => ({
        name: this.attendeeName(attendee),
        email: attendee.email.trim(),
        phone: attendee.phone.trim(),
        eventName: attendee.eventName,
        date: formatDate(attendee.start_datetime),
        time: formatTime(attendee.start_datetime)
      })),
      paymentMethodLabel: 'Tarjeta (Stripe)'
    };
  }

  private buildSnapshotFromOrder(order: Order): ConfirmationSnapshot {
    const items = (order.items ?? []).map((item) => ({
      name: item.event_name || 'Salida',
      date: formatDate(item.start_datetime),
      time: formatTime(item.start_datetime),
      quantity: item.quantity,
      unitPrice: item.unit_price,
      lineTotal: item.line_total
    }));

    const attendees = (order.bookings ?? []).map((booking) => {
      const p = booking.participant as { first_name?: string; last_name?: string; email?: string; phone?: string } | undefined;
      const name = [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim() || 'Asistente';
      const item = (order.items ?? []).find((i) => String(i._id) === String(booking.order_item_id));
      return {
        name,
        email: p?.email ?? '',
        phone: p?.phone ?? '',
        eventName: item?.event_name || 'Salida',
        date: item ? formatDate(item.start_datetime) : '',
        time: item ? formatTime(item.start_datetime) : ''
      };
    });

    return {
      items,
      attendees,
      paymentMethodLabel: 'Tarjeta (Stripe)'
    };
  }

  private async submit(): Promise<void> {
    if (this.submitting()) return;

    if (!this.validateCurrentStep() && this.step() === 2) {
      return;
    }

    if (!this.validatePayment()) {
      this.step.set(3);
      this.maxStep.set(Math.max(this.maxStep(), 3) as Step);
      this.scheduleCardMount();
      return;
    }

    if (this.items().length === 0 && !this.pendingOrder()) {
      this.stepError.set('Tu cesta está vacía.');
      return;
    }

    const participants = this.buildParticipants();
    if (participants.some((participant) => !participant.first_name || !participant.email || !participant.phone)) {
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
        this.startCountdown(order);
      }

      if (!this.participantsAttached) {
        await firstValueFrom(
          this.service.attachParticipants(order._id, participants)
        );
        this.participantsAttached = true;
      }

      this.startCountdown(order);
      const paid = await this.payOrder(order);
      this.completePayment(paid, snapshot);
    } catch (error) {
      this.submitError.set(this.describePaymentError(error));
    } finally {
      this.submitting.set(false);
    }
  }

  private async payOrder(order: Order): Promise<Order> {
    if (this.remainingSeconds() === 0) {
      throw new Error('La reserva ha expirado. Vuelve al carrito y crea una reserva nueva.');
    }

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
    this.stopCountdown();
    this.clearCheckoutDeadline();
    this.participantsAttached = false;
    this.clearPendingCheckout();
    this.pendingOrder.set(null);
    this.pendingResume.set(null);
    this.checkoutAttempt = null;
    this.participantsAttached = false;
    this.destroyCardElement();
    this.confirmation.set(snapshot);
    this.confirmed.set(order);
    this.submitError.set(null);
    this.stepError.set(null);
    this.resumeError.set(null);
    this.step.set(4);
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

    if (stored) {
      try {
        const order = await firstValueFrom(this.ordersService.getById(stored.orderId));

        if (order.status === 'paid') {
          this.clearPendingCheckout();
          this.clearCheckoutDeadline();
          this.confirmation.set(stored.snapshot);
          this.confirmed.set(order);
          return;
        }

        if (order.status === 'pending') {
          const expired = this.isOrderExpired(order, stored.createdAt);
          if (expired) {
            this.clearPendingCheckout();
            this.clearCheckoutDeadline();
            this.remainingSeconds.set(0);
            this.submitError.set('La reserva ha expirado. Vuelve al carrito y crea una reserva nueva.');
            return;
          }
          this.pendingResume.set({ order, snapshot: stored.snapshot });
          this.startCountdown(order, stored.createdAt);
          this.scheduleCardMount();
          return;
        }

        this.clearPendingCheckout();
        this.clearCheckoutDeadline();
      } catch {
        // Si falla la recuperación local, intentamos fallback por backend.
        this.clearPendingCheckout();
      }
    }

    await this.restorePendingFromBackend();
  }

  private async restorePendingFromBackend(): Promise<void> {
    try {
      const orders = await firstValueFrom(this.ordersService.listMine());
      const pending = (orders ?? [])
        .filter((o) => o.status === 'pending')
        .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())[0];

      if (!pending) return;

      const order = await firstValueFrom(this.ordersService.getById(pending._id));
      if (order.status !== 'pending') {
        if (order.status === 'paid') {
          const snapshot = this.buildSnapshotFromOrder(order);
          this.confirmation.set(snapshot);
          this.confirmed.set(order);
          this.clearPendingCheckout();
          this.clearCheckoutDeadline();
        }
        return;
      }

      if (this.isOrderExpired(order)) {
        this.clearPendingCheckout();
        this.clearCheckoutDeadline();
        this.remainingSeconds.set(0);
        this.submitError.set('La reserva ha expirado. Vuelve al carrito y crea una reserva nueva.');
        return;
      }

      const snapshot = this.buildSnapshotFromOrder(order);
      this.pendingResume.set({ order, snapshot });
      this.savePendingCheckout(order, snapshot);
      this.startCountdown(order);
      this.scheduleCardMount();
    } catch {
      // Sin recuperación backend disponible, el checkout sigue con flujo normal.
    }
  }

  private isOrderExpired(order: Order, fallbackCreatedAt?: string): boolean {
    const createdAt = order.created_at ? new Date(order.created_at).getTime() : NaN;
    const fallback = fallbackCreatedAt ? new Date(fallbackCreatedAt).getTime() : NaN;
    const base = Number.isFinite(createdAt) ? createdAt : fallback;
    if (!Number.isFinite(base)) return false;
    return Date.now() - base > 15 * 60 * 1000;
  }

  private startCountdown(order: Order, fallbackCreatedAt?: string): void {
    this.stopCountdown();

    const backendCreatedAt = order.created_at
      ? new Date(order.created_at).getTime()
      : Number.NaN;
    const storedCreatedAt = fallbackCreatedAt
      ? new Date(fallbackCreatedAt).getTime()
      : Number.NaN;
    const storedDeadline = this.readCheckoutDeadline();
    const deadline = Number.isFinite(backendCreatedAt)
      ? backendCreatedAt + 15 * 60 * 1000
      : storedDeadline
        ?? (Number.isFinite(storedCreatedAt)
          ? storedCreatedAt + 15 * 60 * 1000
          : Date.now() + 15 * 60 * 1000);
    this.storageSet(CHECKOUT_DEADLINE_KEY, String(deadline));

    const update = (): void => {
      const seconds = Math.max(
        0,
        Math.floor((deadline - Date.now()) / 1000)
      );
      this.remainingSeconds.set(seconds);

      if (seconds === 0) {
        this.stopCountdown();
        this.resumeError.set(
          'La reserva ha expirado. Vuelve al carrito y crea una reserva nueva.'
        );
        this.submitError.set(
          'La reserva ha expirado. Vuelve al carrito y crea una reserva nueva.'
        );
      }
    };

    update();
    const remaining = this.remainingSeconds();
    if (remaining !== null && remaining > 0) {
      this.countdownTimer = setInterval(update, 1000);
    }
  }

  private stopCountdown(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private startCheckoutCountdown(): void {
    this.stopCountdown();

    let deadline = this.readCheckoutDeadline();
    if (deadline === null) {
      deadline = Date.now() + 15 * 60 * 1000;
      this.storageSet(CHECKOUT_DEADLINE_KEY, String(deadline));
    }

    const update = (): void => {
      const seconds = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      this.remainingSeconds.set(seconds);

      if (seconds === 0) {
        this.stopCountdown();
        this.submitError.set(
          'El tiempo de reserva ha expirado. Vuelve al carrito y añade las plazas de nuevo.'
        );
      }
    };

    update();
    if ((this.remainingSeconds() ?? 0) > 0) {
      this.countdownTimer = setInterval(update, 1000);
    }
  }

  private storageGet(key: string): string | null {
    for (const storage of this.storages()) {
      try {
        const value = storage.getItem(key);
        if (value) return value;
      } catch {
        // ignorar almacenamiento no disponible
      }
    }
    return null;
  }

  private storageSet(key: string, value: string): void {
    for (const storage of this.storages()) {
      try {
        storage.setItem(key, value);
      } catch {
        // ignorar almacenamiento no disponible
      }
    }
  }

  private storageRemove(key: string): void {
    for (const storage of this.storages()) {
      try {
        storage.removeItem(key);
      } catch {
        // ignorar almacenamiento no disponible
      }
    }
  }

  private storages(): Storage[] {
    const result: Storage[] = [];
    if (typeof localStorage !== 'undefined') result.push(localStorage);
    if (typeof sessionStorage !== 'undefined') result.push(sessionStorage);
    return result;
  }

  private readCheckoutDeadline(): number | null {
    const value = Number(this.storageGet(CHECKOUT_DEADLINE_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  private clearCheckoutDeadline(): void {
    this.storageRemove(CHECKOUT_DEADLINE_KEY);
  }

  private savePendingCheckout(
    order: Order,
    snapshot: ConfirmationSnapshot
  ): void {
    const payload: PendingCheckout = {
      orderId: order._id,
      snapshot,
      createdAt: new Date().toISOString()
    };

    try {
      this.storageSet(PENDING_CHECKOUT_KEY, JSON.stringify(payload));
    } catch {
      // El almacenamiento puede estar deshabilitado; el pago sigue funcionando.
    }
  }

  private readPendingCheckout(): PendingCheckout | null {
    try {
      const raw = this.storageGet(PENDING_CHECKOUT_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as Partial<PendingCheckout> | null;

      if (
        !parsed ||
        typeof parsed.orderId !== 'string' ||
        !parsed.snapshot
      ) {
        this.storageRemove(PENDING_CHECKOUT_KEY);
        return null;
      }

      const snapshot = parsed.snapshot as Partial<ConfirmationSnapshot> | null;
      if (!snapshot || !Array.isArray(snapshot.items) || !Array.isArray(snapshot.attendees)) {
        this.storageRemove(PENDING_CHECKOUT_KEY);
        return null;
      }

      return parsed as PendingCheckout;
    } catch {
      return null;
    }
  }

  private clearPendingCheckout(): void {
    this.storageRemove(PENDING_CHECKOUT_KEY);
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

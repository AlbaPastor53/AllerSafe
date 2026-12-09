import type { Booking } from './booking.model';

export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface OrderItem {
  _id: string;
  order_id: string;
  event: string;
  event_name: string;
  event_slug: string;
  departure: string;
  start_datetime: string;
  end_datetime: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  created_at?: string;
}

export interface Payment {
  _id: string;
  order_id: string;
  user_id: string;
  amount: number;
  status: PaymentStatus;
  method: string;
  reference?: string;
  stripe_payment_intent_id?: string | null;
  stripe_idempotency_key?: string | null;
  paid_at?: string | null;
  created_at?: string;
}

export interface PaymentIntentResult {
  order_id: string;
  payment_id: string;
  stripe_payment_intent_id: string;
  client_secret: string;
  amount: number;
  currency: string;
  status: string;
}

export interface Order {
  _id: string;
  user_id: string;
  amount: number;
  status: OrderStatus;
  created_at?: string;
  updated_at?: string;
  items?: OrderItem[];
  payment?: Payment | null;
  bookings?: Booking[];
}

export interface CheckoutParticipant {
  departure: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  allergies: string[];
  dietary_restrictions: string[];
  notes: string;
}

export interface CheckoutPayload {
  version?: number;
  participants: CheckoutParticipant[];
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pendiente',
  paid: 'Pagado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado'
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pendiente',
  paid: 'Pagado',
  failed: 'Fallido',
  refunded: 'Reembolsado'
};

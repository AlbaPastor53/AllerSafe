import type { Departure } from './departure.model';
import type { EventSummary } from './event.model';

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';

export interface BookingParticipant {
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
  allergies: string[];
  dietary_restrictions: string[];
  notes: string;
}

export interface BookingUser {
  _id: string;
  name: string;
  email: string;
}

export interface BookingOrder {
  _id: string;
  amount: number;
  status: string;
  created_at?: string;
}

export interface BookingOrderItem {
  _id: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Booking {
  _id: string;
  user: BookingUser | string;
  order: BookingOrder | string;
  order_item_id: BookingOrderItem | string;
  event: EventSummary | string;
  departure: Departure | string;
  amount: number;
  status: BookingStatus;
  participant: BookingParticipant;
  created_at?: string;
  updated_at?: string;
}

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmada',
  cancelled: 'Cancelada',
  completed: 'Completada'
};

export const BOOKING_STATUSES: BookingStatus[] = [
  'pending',
  'confirmed',
  'cancelled',
  'completed'
];

export function bookingEventName(booking: Booking): string {
  return typeof booking.event === 'string' ? booking.event : booking.event.name;
}

export function bookingEventSlug(booking: Booking): string | null {
  return typeof booking.event === 'string' ? null : booking.event.slug;
}

export function bookingUserName(booking: Booking): string {
  return typeof booking.user === 'string' ? booking.user : booking.user.name;
}

export function bookingUserEmail(booking: Booking): string {
  return typeof booking.user === 'string' ? '' : booking.user.email;
}

export function bookingOrder(booking: Booking): BookingOrder | null {
  return typeof booking.order === 'string' ? null : booking.order;
}

export function bookingDeparture(booking: Booking): Departure | null {
  return typeof booking.departure === 'string' ? null : booking.departure;
}

export function bookingParticipantName(booking: Booking): string {
  const participant = booking.participant;
  return [participant.first_name, participant.last_name]
    .filter((part) => part?.trim())
    .join(' ');
}

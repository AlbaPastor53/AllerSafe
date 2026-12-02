import { Routes } from '@angular/router';

export const BOOKINGS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/booking-list/booking-list').then((m) => m.BookingList)
  }
];

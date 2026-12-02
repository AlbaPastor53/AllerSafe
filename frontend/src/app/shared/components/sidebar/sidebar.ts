import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  model,
  output
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, RouterLink, RouterLinkActive],
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-40 bg-black/50 lg:hidden"
        (click)="close.emit()"
        aria-hidden="true"
      ></div>
    }

    <aside
      id="app-sidebar"
      [ngClass]="open() ? 'translate-x-0' : '-translate-x-full'"
      [style.width.px]="width()"
      class="fixed inset-y-0 left-0 z-50 flex max-w-[85vw] flex-col border-r border-[#4A3827] bg-[#17130F] transition-transform duration-200 ease-out lg:max-w-none lg:translate-x-0"
      aria-label="Navegación principal"
    >
      <div class="flex h-16 shrink-0 items-center gap-2 border-b border-[#4A3827] px-4">
        <a
          routerLink="/shop"
          class="flex items-center gap-2 text-lg font-semibold text-[#F5F0E6]"
          (click)="close.emit()"
        >
          <img
            src="logo.png"
            alt="AllerSafe"
            width="32"
            height="32"
            class="h-8 w-8 rounded-lg object-cover"
          />
          <span>AllerSafe</span>
        </a>

        <button
          type="button"
          class="ml-auto grid h-9 w-9 place-items-center rounded-lg border border-[#5A4530] text-[#F5F0E6] transition-colors hover:bg-[#3A291D] lg:hidden"
          (click)="close.emit()"
          aria-label="Cerrar menú de navegación"
        >
          <svg
            class="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <a
          routerLink="/shop"
          routerLinkActive="bg-[#3A291D] text-brand"
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#D9CDBD] transition-colors hover:bg-[#3A291D] hover:text-[#E0BD78]"
          (click)="close.emit()"
        >
          <svg
            class="h-5 w-5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          Tienda
        </a>

        @if (isAuthenticated()) {
          <a
            routerLink="/departures"
            routerLinkActive="bg-[#3A291D] text-brand"
            [routerLinkActiveOptions]="{ exact: true }"
            class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#D9CDBD] transition-colors hover:bg-[#3A291D] hover:text-[#E0BD78]"
            (click)="close.emit()"
          >
            <svg
              class="h-5 w-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
              <path d="M6 12v5c3 3 9 3 12 0v-5" />
            </svg>
            Clases
          </a>

          <a
            routerLink="/profile"
            routerLinkActive="bg-[#3A291D] text-brand"
            class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#D9CDBD] transition-colors hover:bg-[#3A291D] hover:text-[#E0BD78]"
            (click)="close.emit()"
          >
            <svg
              class="h-5 w-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M19 10v4c0 2.5-3 4-3 4s-3-1.5-3-4v-4l3-1 3 1z" />
            </svg>
            Perfil
          </a>
        }

        @if (isAdmin()) {
          <div class="pt-3">
            <p class="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-[#8E7F6F]">
              Administración
            </p>

            @for (link of adminLinks; track link.path) {
              <a
                [routerLink]="link.path"
                routerLinkActive="bg-[#3A291D] text-brand"
                class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#D9CDBD] transition-colors hover:bg-[#3A291D] hover:text-[#E0BD78]"
                (click)="close.emit()"
              >
                @switch (link.path) {
                  @case ('/events') {
                    <svg
                      class="h-5 w-5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                      <circle cx="12" cy="15" r="2" />
                    </svg>
                  }
                  @case ('/categories') {
                    <svg
                      class="h-5 w-5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <rect x="9" y="2" width="6" height="6" rx="1" />
                      <rect x="2" y="16" width="6" height="6" rx="1" />
                      <circle cx="19" cy="19" r="3" />
                      <path d="M12 8v4M5 16v-4h14v4" />
                    </svg>
                  }
                  @case ('/locations') {
                    <svg
                      class="h-5 w-5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <polyline points="9 10 11 12 15 8" />
                    </svg>
                  }
                  @case ('/hosts') {
                    <svg
                      class="h-5 w-5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  }
                  @case ('/users') {
                    <svg
                      class="h-5 w-5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                      <circle cx="16" cy="7" r="3" />
                    </svg>
                  }
                  @case ('/reviews') {
                    <svg
                      class="h-5 w-5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  }
                  @case ('/bookings') {
                    <svg
                      class="h-5 w-5 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M21 11.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6.5" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                      <circle cx="17.5" cy="17.5" r="4.5" />
                      <polyline points="17.5 15.5 17.5 17.5 19 18.5" />
                    </svg>
                  }
                }
                {{ link.label }}
              </a>
            }
          </div>
        }
      </nav>
      <div
        class="group absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none"
        role="separator"
        aria-orientation="vertical"
        [attr.aria-label]="'Redimensionar menú de navegación'"
        [attr.aria-valuemin]="MIN_WIDTH"
        [attr.aria-valuemax]="MAX_WIDTH"
        [attr.aria-valuenow]="width()"
        (pointerdown)="startResize($event)"
      >
        <div
          class="ml-auto h-full w-px bg-transparent transition-colors group-hover:bg-[#C9A15B] group-active:bg-[#C9A15B]"
        ></div>
      </div>
    </aside>
  `
})
export class Sidebar {
  private readonly auth = inject(AuthService);

  readonly open = input(false);
  readonly isAuthenticated = input(false);
  readonly close = output<void>();

  protected readonly isAdmin = this.auth.isAdmin;

  protected readonly adminLinks = [
    { path: '/events', label: 'Eventos' },
    { path: '/categories', label: 'Categorías' },
    { path: '/locations', label: 'Ubicaciones' },
    { path: '/hosts', label: 'Anfitriones' },
    { path: '/users', label: 'Usuarios' },
    { path: '/reviews', label: 'Valoraciones' },
    { path: '/bookings', label: 'Reservas' }
  ];

  readonly MIN_WIDTH = 200;
  readonly MAX_WIDTH = 480;

  readonly width = model<number>(256);

  startResize(event: PointerEvent): void {
    event.preventDefault();

    const handle = event.currentTarget as HTMLElement;
    const startX = event.clientX;
    const startWidth = this.width();

    handle.setPointerCapture(event.pointerId);

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (e: PointerEvent) => {
      const delta = e.clientX - startX;
      this.width.set(this.clampWidth(startWidth + delta));
    };

    const stopResize = () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;

      handle.removeEventListener('pointermove', onPointerMove);
      handle.removeEventListener('pointerup', stopResize);
      handle.removeEventListener('pointercancel', stopResize);

      if (handle.hasPointerCapture(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
    };

    handle.addEventListener('pointermove', onPointerMove);
    handle.addEventListener('pointerup', stopResize);
    handle.addEventListener('pointercancel', stopResize);
  }

  private clampWidth(value: number): number {
    const maxWidth = Math.min(
      this.MAX_WIDTH,
      Math.max(this.MIN_WIDTH, window.innerWidth - 480)
    );

    return Math.min(maxWidth, Math.max(this.MIN_WIDTH, Math.round(value)));
  }
}

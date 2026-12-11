# AllerSafe — Frontend

> Aplicación **Angular 18** de AllerSafe: tienda pública de talleres, carrito,
> checkout con Stripe, perfil y reservas del cliente, chatbot de ingredientes y
> paneles de administración.

![Angular](https://img.shields.io/badge/Angular-18-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe.js-635BFF?logo=stripe&logoColor=white)

---

## Índice

- [Arquitectura](#arquitectura)
- [Requisitos](#requisitos)
- [Instalación y scripts](#instalación-y-scripts)
- [Variables de entorno](#variables-de-entorno)
- [Rutas](#rutas)
- [Sesión y seguridad](#sesión-y-seguridad)
- [Interceptor e guards](#interceptor-e-guards)
- [Funcionalidades](#funcionalidades)
- [Estilos](#estilos)
- [Estructura de carpetas](#estructura-de-carpetas)
- [Solución de problemas](#solución-de-problemas)

---

## Arquitectura

Aplicación **standalone** (sin `NgModules`) con componentes `OnPush`, estado con
**signals** y rutas cargadas de forma diferida. Todas las llamadas HTTP pasan por
el **API Gateway** (`http://localhost:4000/api`).

```text
Página (componente)
      │
      ▼
Store (signals)  ── estado compartido
      │
      ▼
Servicio de dominio (events, cart, checkout, shop…)
      │
      ▼
ApiService (HttpClient + timeout)  ──►  API Gateway  ──►  backend / backend_ia
      │
      ▼
Interceptor (loading → auth → error)
```

- `core/`: modelos, servicios, stores, guards e interceptores.
- `features/`: páginas y componentes por dominio.
- `layouts/`: estructura visual común (sidebar, cabecera, carrito).
- `shared/`: componentes reutilizables y utilidades.

---

## Requisitos

- **Node.js 18+** con npm.
- Gateway, backend, backend_ia y MongoDB en marcha (ver [README raíz](../README.md)).
- Para el checkout: clave pública de Stripe en los *environments*.

---

## Instalación y scripts

```bash
cd frontend
npm install
```

| Comando         | Descripción |
| --------------- | ----------- |
| `npm start`     | Servidor de desarrollo (`ng serve`) en http://localhost:4200 |
| `npm run build` | Build de producción en `dist/AllerSafe/` |
| `npm run watch` | Build en modo desarrollo con recarga |
| `npm test`      | Tests con Karma/Jasmine |
| `npm run ng`    | CLI de Angular |

> La aplicación recarga automáticamente al guardar cambios.

---

## Variables de entorno

`src/environments/environment.ts` (producción) y
`environment.development.ts` (desarrollo) se intercambian mediante
`fileReplacements` en `angular.json`.

| Clave                   | Valor                        | Uso |
| ----------------------- | ---------------------------- | --- |
| `production`            | `true` / `false`             | Modo de compilación |
| `API_URL`               | `http://localhost:4000/api`  | Base de la API REST |
| `CHATBOT_API_URL`       | `http://localhost:4000/api`  | Base del chatbot y FAQs |
| `STRIPE_PUBLISHABLE_KEY`| `pk_test_...`                | Clave pública de Stripe |
| `requestTimeout`        | `10000` ms                   | Timeout de `ApiService` |

El chatbot usa su propio timeout de **30 s** porque la IA puede tardar más que la
API REST.

---

## Rutas

| Ruta                     | Acceso      | Contenido |
| ------------------------ | ----------- | --------- |
| `/login`                 | Público     | Login y registro (siempre `Client`) |
| `/shop`                  | Público     | Portada de la tienda |
| `/shop-list`             | Público     | Listado con filtros guardados en la URL |
| `/shop/:slug`            | Público     | Detalle del evento: imágenes, salidas, FAQs y reseñas |
| `/cart`                  | Sesión      | Carrito de reservas |
| `/checkout`              | Sesión      | Checkout y pago |
| `/confirm`               | Sesión      | Confirmación del pago |
| `/profile`               | Sesión      | Perfil del usuario |
| `/profile/reservations`  | Sesión      | Mis reservas |
| `/departures`            | Sesión      | Salidas |
| `/events`                | Admin       | Listado de eventos |
| `/events/create`         | Admin       | Alta de evento |
| `/events/:id`            | Admin       | Detalle de evento |
| `/events/:id/edit`       | Admin       | Edición de evento |
| `/event-images`          | Admin       | Panel de imágenes de eventos |
| `/categories`            | Admin       | Categorías |
| `/locations`             | Admin       | Ubicaciones |
| `/hosts`                 | Admin       | Anfitriones |
| `/users`                 | Admin       | Usuarios |
| `/users/:id`             | Admin       | Detalle de usuario |
| `/reviews`               | Admin       | Panel de opiniones y sentimiento |
| `/bookings`              | Admin       | Reservas |

Cualquier ruta desconocida redirige a `/shop`.

---

## Sesión y seguridad

- La sesión usa **cookies `HttpOnly`**: el JWT no se guarda en `localStorage` ni
  es accesible desde JavaScript.
- Al cargar la app y en cada navegación se consulta `GET /auth/me` para recuperar
  el usuario y el rol. Los guards esperan esa promesa antes de decidir.
- El **registro no inicia sesión**: muestra “Cuenta creada correctamente” y vuelve
  al login.
- Renovación de sesión:
  - `Client`: `POST /auth/refresh` (refresh token de 7 días).
  - `Admin`: `POST /auth/renew` cada **50 minutos** (el access dura 1 hora).
- Si una petición devuelve `401`, el interceptor de auth renueva la sesión una sola
  vez (peticiones concurrentes comparten la renovación). Si falla, limpia la
  sesión y redirige a `/login`.
- `ApiService` envía `withCredentials: true` en todas las peticiones.

---

## Interceptor e guards

Los interceptores se registran en `app.config.ts` en este orden:

1. **`loadingInterceptor`** — muestra/oculta el loader global.
2. **`authInterceptor`** — renueva la sesión ante `401` y gestiona el cierre por
   sesión expirada.
3. **`errorInterceptor`** — traduce los errores HTTP a mensajes en español con
   **SweetAlert2**; los errores de validación (`400`) muestran el detalle de Zod.

Guards:

| Guard        | Comportamiento |
| ------------ | -------------- |
| `authGuard`  | Exige sesión; si no, redirige a `/login` con `returnUrl` |
| `adminGuard` | Exige rol `Admin`; si no, redirige a `/departures` |

---

## Funcionalidades

- **Tienda pública** con filtros (categoría, anfitrión, ubicación, precio y orden)
  cuyo estado vive en la URL, por lo que se puede compartir o recargar.
- **Detalle del evento** con imágenes, salidas, preguntas frecuentes generadas por
  IA y reseñas.
- **Carrito** protegido por `authGuard`; las mutaciones usan la versión del carrito
  y `Idempotency-Key` para evitar duplicados.
- **Checkout con Stripe** y confirmación de pago.
- **Perfil y “Mis reservas”** para usuarios autenticados.
- **Paneles de administración**: eventos, imágenes, categorías, ubicaciones,
  anfitriones, usuarios, opiniones y reservas.
- **Chatbot de ingredientes** flotante en la tienda (visible en rutas `/shop`),
  conectado a `backend_ia` a través del gateway.
- Manejo de errores centralizado y mensajes accesibles en español.
- Componentes con `ChangeDetectionStrategy.OnPush` y signals.

---

## Estilos

- **Tailwind CSS 3** configurado en `tailwind.config.js`.
- Color de marca `brand` (`#C9A15B`) y `brand-dark` (`#A67C3E`).
- Tema oscuro cálido con utilidades propias en `src/styles.css`
  (`.form-*`, `.button-*`, `.badge*`).
- Componentes compartidos: tarjetas, carrusel, filtros, listas, modales,
  paginación, buscador, sidebar, skeletons, estados vacíos y de error.

---

## Estructura de carpetas

```text
frontend/
├── angular.json
├── tailwind.config.js
├── public/
└── src/
    ├── index.html
    ├── main.ts
    ├── styles.css
    ├── environments/
    │   ├── environment.ts
    │   └── environment.development.ts
    └── app/
        ├── app.config.ts        ← providers e interceptores
        ├── app.routes.ts        ← rutas raíz
        ├── app.ts               ← arranque, /auth/me y chatbot
        ├── core/
        │   ├── guards/          ← authGuard, adminGuard
        │   ├── interceptors/    ← loading, auth, error
        │   ├── models/          ← interfaces de dominio y ApiResponse
        │   ├── services/        ← ApiService + servicios por dominio
        │   └── stores/          ← estado con signals
        ├── features/
        │   ├── auth/            ← login y registro
        │   ├── shop/            ← tienda, carrito, checkout
        │   ├── profile/         ← perfil y mis reservas
        │   ├── events/          ← gestión de eventos (Admin)
        │   ├── event-images/    ← imágenes de eventos (Admin)
        │   ├── categories/      ← categorías (Admin)
        │   ├── locations/       ← ubicaciones (Admin)
        │   ├── hosts/           ← anfitriones (Admin)
        │   ├── users/           ← usuarios (Admin)
        │   ├── reviews/         ← opiniones (Admin)
        │   ├── bookings/        ← reservas (Admin)
        │   └── departures/      ← salidas
        ├── layouts/
        │   └── main-layout/     ← sidebar + cabecera + router-outlet
        └── shared/
            ├── components/      ← card, carousel, chatbot, filters, modal…
            └── utils/           ← format, avatar, error, object-id
```

---

## Solución de problemas

| Síntoma | Causa probable | Solución |
| ------- | -------------- | -------- |
| Las peticiones fallan con CORS | Origen no permitido en el gateway | Revisa `CORS_ORIGIN` del gateway |
| “No se puede conectar con el servidor” | Gateway/backend caídos | Arranca `npm run dev` en la raíz |
| “El asistente tarda demasiado” | IA lenta o caída | Comprueba `backend_ia` y los límites de Groq |
| Sesión expirada al recargar | `/auth/me` falla | Verifica cookies y que el gateway reenvíe credenciales |
| El pago no continúa | Clave pública de Stripe incorrecta | Revisa `STRIPE_PUBLISHABLE_KEY` |
| Build supera el presupuesto | Bundle > 1 MB | Optimiza importaciones diferidas |

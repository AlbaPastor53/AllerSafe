# AllerSafe — Frontend

Aplicación Angular 18 para consultar y administrar eventos de AllerSafe. Todas las llamadas pasan por el API Gateway (`http://localhost:4000/api`), que redirige a la API REST y a la API IA.

## Requisitos

- Node.js 18 o superior con npm
- Gateway, backend y MongoDB levantados (ver el README de la raíz)

## Instalación

```bash
npm install
```

## Desarrollo

```bash
npm start
```

Arranca `ng serve` en `http://localhost:4200/` y recarga al guardar cambios. Las llamadas salen hacia `http://localhost:4000/api` con credenciales de cookie; el gateway debe permitir este origen mediante `CORS_ORIGIN`.

La sesión usa una cookie `HttpOnly`: el JWT no se guarda en `localStorage` ni es accesible desde JavaScript. Al recargar la aplicación, el usuario y el rol se recuperan desde `GET /api/auth/me`.

## Build de producción

```bash
npm run build
```

Los artefactos quedan en `dist/AllerSafe/`.

## Scripts

| Comando         | Descripción                         |
| --------------- | ----------------------------------- |
| `npm start`     | Servidor de desarrollo (`ng serve`) |
| `npm run build` | Build de producción (`ng build`)    |

No hay suite de tests configurada. Ejecuta `npm run build` para comprobar la compilación.

## Estructura

```text
src/
├── environments/            environment.ts y environment.development.ts
├── styles.css               Tailwind + helpers (.form-*, .button-*, .badge*)
└── app/
    ├── core/
    │   ├── interceptors/    loading + auth + error (SweetAlert2 en español)
    │   ├── models/          interfaces de dominio y ApiResponse
    │   ├── services/        ApiService (HTTP + timeout), auth, eventos, tienda, imágenes...
    │   └── stores/          estado con signals (eventos, tienda, imágenes, catálogos...)
    ├── features/
    │   ├── auth/            login y registro de Client
    │   ├── events/          alta, edición, detalle y listado (Admin)
    │   ├── event-images/    panel de imágenes (Admin)
    │   └── shop/            tienda pública, carrito y detalle de salida
    ├── layouts/main-layout/ navbar + <router-outlet>
    └── shared/              components, utils (format, error.util, object-id)
```

Flujo de datos: página → store → servicio → `ApiService` → `HttpClient`; los componentes hijos solo reciben inputs y emiten outputs.

## Variables de entorno

`environment.ts` y `environment.development.ts` se intercambian con `fileReplacements` en `angular.json`:

| Clave             | Valor                        | Uso                                      |
| ----------------- | ---------------------------- | ---------------------------------------- |
| `production`      | `true` / `false`             | Modo de compilación                      |
| `API_URL`         | `http://localhost:4000/api`  | Base de los endpoints REST               |
| `CHATBOT_API_URL` | `http://localhost:4000/api`  | Base del chatbot y de las FAQs           |
| `requestTimeout`  | `10000` (ms)                 | Timeout de cada petición en `ApiService` |

## Rutas principales

| Ruta          | Acceso    | Contenido                                  |
| ------------- | --------- | ------------------------------------------ |
| `/shop`       | público   | Portada de la tienda                       |
| `/shop-list`  | público   | Listado con filtros guardados en la URL    |
| `/shop/:slug` | público   | Detalle del evento, salidas y FAQs         |
| `/login`      | público   | Login y registro (siempre `Client`)        |
| `/cart`       | autenticado | Carrito de reservas                      |
| `/departures` | autenticado | Salidas                                  |
| `/profile`    | autenticado | Perfil del usuario                       |
| `/events`     | Admin     | Gestión de eventos                         |
| `/event-images` | Admin   | Gestión de imágenes de eventos             |
| `/categories`, `/locations`, `/hosts`, `/users`, `/reviews` | Admin | Catálogos y opiniones |

## Funcionalidades

- Registro de usuario `Client`: al crear la cuenta se muestra “Cuenta creada correctamente” y se vuelve al tab de login; no inicia sesión automáticamente.
- Tienda con filtros (categoría, anfitrión, ubicación, precio y orden) cuyo estado vive en la URL.
- Reserva de plazas desde el detalle de una salida, con carrito protegido por `authGuard`.
- Alta y edición de eventos con validación en cliente y mensajes accesibles.
- Panel de imágenes de eventos (solo Admin): alta por URL, edición, borrado lógico, restauración y cambio de estado. El backend impone el rol en las mutaciones.
- Manejo de errores centralizado: los interceptores traducen los códigos de la API a mensajes en español; `error.util` cubre errores no HTTP.
- Todos los componentes usan `ChangeDetectionStrategy.OnPush` y signals.

## Campos y API de eventos

El formulario utiliza los campos admitidos por el backend: `name`, `slug` (opcional), `description`, `host`, `categories`, `location`, `classNumber`, `price`, `capacity`, `is_active` (opcional) y `status` (`draft` o `published`, opcional). La fecha y hora se gestionan en las salidas (`departures`) del evento.

`is_active` y `status` son dos ejes independientes: el primero se envía con `PATCH /events/:id` y el segundo con `PATCH /events/:id/status`. El backend hace borrado lógico (`DELETE /events/:id`) y ofrece `PATCH /events/:id/restore` para recuperar el evento.

La base de API configurada en los environments es `http://localhost:4000/api`.

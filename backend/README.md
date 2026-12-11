# AllerSafe — Backend REST

> API REST con Node.js, Express 5 y MongoDB/Mongoose para la tienda de talleres
> culinarios de AllerSafe: autenticación, catálogo, carrito, checkout, reservas,
> pagos con Stripe y opiniones.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Stripe](https://img.shields.io/badge/Pagos-Stripe-635BFF?logo=stripe&logoColor=white)

---

## Índice

- [Arquitectura interna](#arquitectura-interna)
- [Requisitos](#requisitos)
- [Instalación y configuración](#instalación-y-configuración)
- [Scripts](#scripts)
- [Autenticación y autorización](#autenticación-y-autorización)
- [Endpoints](#endpoints)
- [Carrito: versión e idempotencia](#carrito-versión-e-idempotencia)
- [Checkout y pagos](#checkout-y-pagos)
- [Formato de errores](#formato-de-errores)
- [Datos de prueba](#datos-de-prueba)
- [Estructura de carpetas](#estructura-de-carpetas)

---

## Arquitectura interna

El backend sigue una separación por capas:

```text
routes/       → definen rutas y validan con Zod
controllers/  → traducen HTTP a llamadas de servicio
services/     → lógica de negocio (AppError para errores)
repository/   → acceso a datos con Mongoose
models/       → esquemas Mongoose
schemas/      → validación de entrada con Zod
middlewares/  → auth, roles, validación, errores
config/       → conexión a MongoDB y CORS
utils/        → JWT, hashing, transacciones
scripts/      → replica set y migraciones
```

Flujo de una petición:

```text
Cliente → ruta (Zod) → middleware (auth/rol) → controller → service → repository → MongoDB
```

En `app.js`, las lecturas del catálogo son públicas y **toda mutación** requiere
rol `Admin`. Las rutas con estado (carrito, checkout, pedidos, reservas) exigen
sesión, y los pagos exigen además rol `Client`.

---

## Requisitos

- **Node.js 18+**
- **MongoDB** local o Atlas.
  - El carrito, el checkout y la idempotencia usan **transacciones**: se necesita
    un **replica set** (o `mongos`). El helper `utils/transaction.js` **no** tiene
    *fallback* sin transacción y devuelve `TRANSACTIONS_UNAVAILABLE` en standalone.
- **Stripe** (modo test) para los pagos.
- Opcional: servidor `backend_ia` para el análisis de opiniones.

---

## Instalación y configuración

```bash
cd backend
npm install
cp .env.example .env
```

Edita `.env`:

| Variable               | Obligatoria | Valor por defecto                          | Descripción |
| ---------------------- | :---------: | ------------------------------------------ | ----------- |
| `PORT`                 | No          | `3000`                                     | Puerto de la API |
| `MONGODB_URI`          | Sí          | `mongodb://127.0.0.1:27017/allersafe`      | Conexión a MongoDB |
| `CORS_ORIGIN`          | No          | `http://localhost:4200,http://127.0.0.1:4200` | Orígenes permitidos |
| `JWT_SECRET`           | Sí          | —                                          | Secreto del access token (≥ 32 caracteres) |
| `JWT_REFRESH_SECRET`   | Sí          | —                                          | Secreto del refresh token (≥ 32, distinto) |
| `IA_API_URL`           | No          | `http://127.0.0.1:3001/api`                | API de IA para analizar opiniones |
| `STRIPE_SECRET_KEY`    | Sí (pagos)  | —                                          | Clave secreta de Stripe (nunca en el frontend) |
| `STRIPE_CURRENCY`      | No          | `eur`                                      | Moneda de los pagos |
| `STRIPE_WEBHOOK_SECRET`| No          | —                                          | Reservado para futuros webhooks |

> El servidor valida `JWT_SECRET` y `JWT_REFRESH_SECRET` al arrancar y no inicia
> si faltan o tienen menos de 32 caracteres.

### Replica set

```bash
# Solo la primera vez
mongosh --quiet --file backend/scripts/init-replica-set.js

# Comprobar que las transacciones funcionan
node backend/scripts/verify-replica-set.js
```

---

## Scripts

| Comando                          | Descripción |
| -------------------------------- | ----------- |
| `npm run dev`                    | Arranque con recarga (`nodemon`) |
| `npm start`                      | Arranque de producción |
| `npm run seed`                   | Carga datos de prueba |
| `mongosh --quiet --file scripts/init-replica-set.js` | Inicializa el replica set `rs0` |
| `node scripts/verify-replica-set.js` | Verifica transacciones |
| `node scripts/add-cart-version.js` | Inicializa `version` en carritos antiguos |
| `node scripts/migrate-remove-event-date-time.js` | Migración de fechas antiguas |

---

## Autenticación y autorización

- El login establece la sesión en **cookies `HttpOnly`**: `access_token`
  (1 hora, `path=/api`) y `refresh_token` (7 días, `path=/api/auth`).
- El JWT **no** se devuelve en el cuerpo ni debe guardarse en `localStorage`.
- El servidor guarda **`sha256(token)`** en `accesstokens`/`refreshtokens`, nunca
  el token completo.
- El campo `revoked` permite revocar un token sin esperar a que caduque. Al
  renovar, se revoca el access anterior (solo queda uno vigente).
- `token_version` invalida todas las sesiones previas si cambia la contraseña,
  el rol o el estado de la cuenta.
- Roles:
  - `Client`: usuario estándar (tienda, carrito, reservas, pagos).
  - `Admin`: gestión de catálogo, usuarios y moderación.
- El registro público (`POST /api/auth/register`) **siempre** crea un `Client`;
  el campo `role` no se acepta desde el cliente.
- `POST /api/auth/renew` permite rotar un access recién caducado solo a `Admin`
  (y exige firma válida, token no revocado y `token_version` coincidente).

---

## Endpoints

Base: `http://localhost:3000/api`

### Autenticación

| Método | Ruta                 | Acceso | Descripción |
| ------ | -------------------- | ------ | ----------- |
| POST   | `/auth/register`     | Público | Registro (siempre `Client`, no inicia sesión) |
| POST   | `/auth/login`        | Público | Login; establece cookies |
| POST   | `/auth/refresh`      | Público (cookie refresh) | Renueva la sesión |
| POST   | `/auth/renew`        | Admin  | Rota el access de un admin |
| GET    | `/auth/me`           | Sesión | Usuario y rol actuales |
| POST   | `/auth/logout`       | Sesión | Cierra sesión y revoca tokens |

### Perfil y usuarios

| Método | Ruta                   | Acceso | Descripción |
| ------ | ---------------------- | ------ | ----------- |
| GET    | `/profile`             | Sesión | Perfil del usuario autenticado |
| PATCH  | `/profile`             | Sesión | Actualiza perfil (no email, rol ni contraseña) |
| GET    | `/users`               | Admin  | Lista de usuarios |
| GET    | `/users/:id`           | Admin  | Detalle de usuario |
| GET    | `/users/:id/profile`   | Admin  | Perfil de un usuario |
| POST   | `/users`               | Admin  | Crea usuario |
| PATCH  | `/users/:id`           | Admin  | Actualiza usuario |
| PATCH  | `/users/:id/status`    | Admin  | Activa/desactiva |
| PATCH  | `/users/:id/restore`   | Admin  | Restaura borrado lógico |
| DELETE | `/users/:id`           | Admin  | Borrado lógico |

### Eventos

Lectura pública; mutaciones `Admin`.

| Método | Ruta                                   | Descripción |
| ------ | -------------------------------------- | ----------- |
| GET    | `/events`                              | Lista (`?includeDeleted=true` incluye borrados) |
| GET    | `/events/:id`                          | Detalle por ID |
| GET    | `/events/slug/:slug`                   | Detalle por slug |
| POST   | `/events`                              | Crea evento |
| PATCH  | `/events/:id`                          | Actualiza campos (todos opcionales) |
| PATCH  | `/events/:id/status`                   | `draft` / `published` |
| PATCH  | `/events/:id/host`                     | Cambia anfitrión |
| PATCH  | `/events/:id/location`                 | Cambia ubicación |
| POST   | `/events/:id/categories`              | Añade categorías |
| DELETE | `/events/:id/categories/:categoryId`   | Quita una categoría |
| PATCH  | `/events/:id/restore`                  | Restaura evento |
| DELETE | `/events/:id`                          | Borrado lógico |

> `is_active` (booleano) y `status` (`draft`/`published`) son **ejes
> independientes**. `is_active` se envía en `PATCH /events/:id`; `status` en
> `PATCH /events/:id/status`.

### Catálogos

Categorías, ubicaciones, anfitriones y salidas siguen el mismo patrón. Lectura
pública; mutaciones `Admin`.

| Recurso | Rutas |
| ------- | ----- |
| Categorías | `GET /categories`, `GET /categories/slug/:slug`, `GET /categories/:id`, `POST /categories`, `PATCH /categories/:id`, `PATCH /categories/:id/status`, `PATCH /categories/:id/restore`, `DELETE /categories/:id` |
| Ubicaciones | `GET /locations`, `GET /locations/slug/:slug`, `GET /locations/:id`, `POST /locations`, `PATCH /locations/:id`, `PATCH /locations/:id/status`, `PATCH /locations/:id/restore`, `DELETE /locations/:id` |
| Anfitriones | `GET /hosts`, `GET /hosts/slug/:slug`, `GET /hosts/:id`, `POST /hosts`, `PATCH /hosts/:id`, `PATCH /hosts/:id/status`, `PATCH /hosts/:id/restore`, `DELETE /hosts/:id` |
| Salidas | `GET /departures`, `GET /departures/slug/:slug`, `GET /departures/:id`, `POST /departures`, `PATCH /departures/:id`, `PATCH /departures/:id/status`, `PATCH /departures/:id/restore`, `DELETE /departures/:id` |

### Imágenes de evento

| Método | Ruta                          | Descripción |
| ------ | ----------------------------- | ----------- |
| GET    | `/event-images`               | Lista |
| GET    | `/event-images/slug/:slug`    | Detalle por slug |
| GET    | `/event-images/event/:eventId`| Imágenes de un evento |
| GET    | `/event-images/:id`           | Detalle |
| POST   | `/event-images`               | Crea imagen (URL) |
| PATCH  | `/event-images/:id`           | Actualiza |
| PATCH  | `/event-images/:id/status`    | Activa/desactiva |
| PATCH  | `/event-images/:id/restore`   | Restaura |
| DELETE | `/event-images/:id`           | Borrado lógico |

### Tienda pública

| Método | Ruta                          | Descripción |
| ------ | ----------------------------- | ----------- |
| GET    | `/shop`                       | Portada de la tienda |
| GET    | `/shop/events`                | Listado con filtros |
| GET    | `/shop/events/slug/:slug`     | Detalle público por slug |

### Carrito (sesión)

| Método | Ruta                          | Descripción |
| ------ | ----------------------------- | ----------- |
| GET    | `/cart`                       | Devuelve ítems, totales y `version` |
| POST   | `/cart/items`                 | Añade plaza (requiere `Idempotency-Key` + `version`) |
| PATCH  | `/cart/items/:departure`      | Ajusta cantidad (`delta` + `version`) |
| DELETE | `/cart/items/:departure`      | Quita ítem (`?version=` + `Idempotency-Key`) |

### Checkout, pedidos y reservas (sesión)

| Método | Ruta                                   | Descripción |
| ------ | -------------------------------------- | ----------- |
| POST   | `/checkout`                            | Crea pedido pendiente y reserva plazas |
| POST   | `/checkout/confirm`                    | Confirma el checkout |
| POST   | `/checkout/:orderId/participants`      | Adjunta participantes |
| POST   | `/checkout/:orderId/confirm`           | Confirma un pedido concreto |
| GET    | `/orders`                              | Pedidos del usuario |
| GET    | `/orders/:id`                          | Detalle de pedido |
| POST   | `/orders/:id/cancel`                   | Cancela pedido pendiente |
| GET    | `/bookings/me`                         | Reservas del usuario |
| GET    | `/bookings`                            | Todas las reservas (`Admin`) |
| PATCH  | `/bookings/:id/status`                 | Cambia estado de reserva (`Admin`) |

### Pagos (sesión + `Client`)

| Método | Ruta                          | Descripción |
| ------ | ----------------------------- | ----------- |
| POST   | `/payments/:orderId/intent`   | Crea/recupera el PaymentIntent de Stripe |
| POST   | `/payments/:orderId/confirm`  | Confirma el pago |

> También existen los alias `/create_intent` y `/confirm_payment`.

### Comentarios y opiniones

| Método | Ruta                    | Acceso | Descripción |
| ------ | ----------------------- | ------ | ----------- |
| GET    | `/comments`             | Público | Lista por evento |
| GET    | `/comments/summary`     | Público | Resumen de valoraciones |
| GET    | `/comments/sentiment`   | Admin  | Análisis de sentimiento (usa la IA) |
| GET    | `/comments/:id`         | Público | Detalle |
| POST   | `/comments`             | Sesión | Crea comentario |
| PATCH  | `/comments/:id`         | Autor  | Edita comentario |
| PATCH  | `/comments/:id/status`  | Admin  | Activa/desactiva |
| DELETE | `/comments/:id`         | Autor  | Elimina comentario |

### Salud

| Método | Ruta      | Descripción |
| ------ | --------- | ----------- |
| GET    | `/health` | Estado del backend |

---

## Carrito: versión e idempotencia

`GET /cart` devuelve `version`. Toda mutación debe enviar esa versión para que el
servidor aplique un **compare-and-swap**:

```http
POST /cart/items
Idempotency-Key: 5b9a4d1e-6f2c-4c8a-9d3b-1f0e7a2c5d84

{ "departure": "671234567890123456789012", "version": 3 }
```

- Si otra petición cambió el carrito, devuelve **409** `CART_VERSION_CONFLICT`.
  Hay que hacer de nuevo `GET /cart` y reintentar con la versión recibida.
- Las tres mutaciones (`POST`, `PATCH`, `DELETE`) exigen `Idempotency-Key` con un
  **UUID** generado por el cliente. Reutiliza el mismo UUID al reintentar una
  misma acción (timeouts, doble clic).
- El servidor guarda la clave y la respuesta en `idempotency_keys` con **TTL 24 h**:
  - misma clave + misma operación → devuelve la respuesta guardada;
  - misma clave + otra operación → `IDEMPOTENCY_KEY_REUSED`;
  - petición concurrente con la misma clave → `IDEMPOTENCY_IN_PROGRESS`.
- Las mutaciones se ejecutan en una **transacción**: plazas, ítems, totales,
  versión y respuesta se confirman a la vez.

---

## Checkout y pagos

1. `POST /checkout` crea un pedido `pending`, descuenta plazas de las salidas,
   genera líneas de pedido, reservas `pending` y un pago `pending`, y vacía el
   carrito. La reserva dura **15 minutos**.
2. `POST /payments/:orderId/intent` crea (o recupera) el `PaymentIntent` de Stripe.
3. El frontend confirma el pago con Stripe.js.
4. `POST /payments/:orderId/confirm` verifica el intento y marca el pedido como
   `paid` y las reservas como `confirmed`.
5. Si el pedido expira, se cancela, se liberan las plazas y se marca el pago como
   `failed`. `POST /orders/:id/cancel` restaura el carrito.

Estados relevantes:

| Entidad    | Estados |
| ---------- | ------- |
| Pedido     | `pending`, `paid`, `cancelled` |
| Pago       | `pending`, `paid`, `failed`, `refunded` |
| Reserva    | `pending`, `confirmed`, `cancelled`, `completed` |

> Stripe exige que el importe coincida con el pedido y valida moneda y `metadata`.
> La clave secreta solo se usa en el servidor.

---

## Formato de errores

Todas las respuestas de error tienen la misma forma:

```json
{
  "success": false,
  "error": {
    "code": "EVENT_NOT_FOUND",
    "message": "Evento no encontrado."
  }
}
```

Códigos habituales:

| HTTP | Código | Significado |
| :--: | ------ | ----------- |
| 400 | `VALIDATION_ERROR` | Datos inválidos (Zod) |
| 401 | `UNAUTHORIZED` / `TOKEN_EXPIRED` / `TOKEN_REVOKED` | Sesión ausente o inválida |
| 403 | `FORBIDDEN` / `USER_INACTIVE` | Sin permisos o cuenta inactiva |
| 404 | `ROUTE_NOT_FOUND` / `*_NOT_FOUND` | Recurso inexistente |
| 409 | `CART_VERSION_CONFLICT`, `IDEMPOTENCY_KEY_REUSED`, `RESERVATION_EXPIRED` | Conflicto de estado |
| 409 | `DUPLICATE_KEY` | Violación de índice único |
| 500 | `TRANSACTIONS_UNAVAILABLE`, `AUTH_NOT_CONFIGURED` | Configuración del servidor |
| 502 | `IA_UNAVAILABLE`, `IA_ERROR` | Fallo del servicio de IA |

---

## Datos de prueba

```bash
npm run seed
```

Crea usuarios, anfitriones, categorías, ubicaciones, eventos, imágenes, salidas y
comentarios. Contraseña común de las cuentas demo:

```text
AllerSafe123!
```

| Cuenta demo             | Rol      |
| ----------------------- | -------- |
| `admin@allersafe.com`   | `Admin`  |
| `cliente@allersafe.com` | `Client` |

La guía detallada de pruebas con Postman está en
[`postman.md`](postman.md) y la colección en
[`postman_collection.json`](postman_collection.json).

---

## Estructura de carpetas

```text
backend/
├── app.js                 ← middlewares y montaje de rutas
├── server.js              ← arranque, config y conexión a MongoDB
├── seed.js                ← datos de prueba
├── config/                ← db.js, cors.js
├── controllers/           ← manejo HTTP
├── middlewares/           ← authentication, admin, commentOwner, validate, errorHandler
├── models/                ← esquemas Mongoose
├── repository/            ← acceso a datos
├── routes/                ← rutas Express + validación Zod
├── schemas/               ← esquemas de validación
├── services/              ← lógica de negocio (utils/appError)
├── utils/                 ← jwt, password, transaction
├── scripts/               ← replica set y migraciones
├── postman.md
└── postman_collection.json
```

> `routes/` y `models/` no tienen README propio: su descripción está integrada en
> este documento.

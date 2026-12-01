# AllerSafe API

API REST con Node.js, Express y MongoDB/Mongoose para gestionar clases y talleres culinarios.

## Requisitos

- Node.js 18+
- MongoDB local o MongoDB Atlas

## Instalación

```bash
npm install
```

Copia `.env.example` a `.env` y configura `MONGODB_URI`.

## Arranque

```bash
npm run dev
```

o:

```bash
npm start
```

## Seed

Con MongoDB disponible:

```bash
npm run seed
```

Inserta datos de prueba: categorías, ubicaciones, anfitriones, eventos, imágenes de evento, salidas, usuarios, comentarios y carritos.

## Endpoints principales

- `POST /api/auth/register` (registro público: siempre crea usuario `Client`)
- `POST /api/auth/login`
- `GET /api/auth/me` (requiere cookie de sesión)
- `POST /api/auth/refresh`, `POST /api/auth/renew`, `POST /api/auth/logout`
- `GET /api/profile` (requiere autenticación)
- `PATCH /api/profile` (requiere autenticación)
- `GET /api/users` (requiere rol Admin)
- `POST /api/users` (requiere rol Admin)
- `PATCH /api/users/:id` (requiere rol Admin)
- `DELETE /api/users/:id` (soft delete, requiere rol Admin)
- `GET /api/events`
- `GET /api/events?includeDeleted=true`
- `GET /api/events/:id`
- `GET /api/events/slug/:slug`
- `POST /api/events`
- `PATCH /api/events/:id` (todos los campos son opcionales)
- `PATCH /api/events/:id/status` con `{ "status": "draft" | "published" }`
- `DELETE /api/events/:id` (soft delete), `PATCH /api/events/:id/restore`
- `GET /api/event-images`, `GET /api/event-images/event/:eventId`, `POST /api/event-images`, `PATCH /api/event-images/:id`, `DELETE /api/event-images/:id`, `PATCH /api/event-images/:id/restore`, `PATCH /api/event-images/:id/status`
- `GET /api/shop` (vista pública de la tienda)
- `GET /api/shop/events`, `GET /api/shop/events/slug/:slug`
- `GET /api/health`

En eventos conviven dos ejes independientes: `is_active` (booleano, se envía en
`PATCH /api/events/:id`) y `status` (`draft` o `published`, se envía en
`PATCH /api/events/:id/status`). No son intercambiables.

Las mutaciones de catálogos (eventos, categorías, ubicaciones, imágenes,
anfitriones y salidas) exigen rol `Admin`; las lecturas son públicas.

## Autenticación

El login establece el JWT en una cookie `HttpOnly`; el navegador la envía
automáticamente en las peticiones. El token no se devuelve en el cuerpo ni
debe guardarse en `localStorage`.

`GET /api/auth/me` devuelve el usuario y el rol de la sesión actual. El servidor
valida los permisos en cada petición; el rol devuelto al frontend solo se usa
para mostrar la interfaz.

El servidor registra cada token en `accesstokens` o `refreshtokens` guardando
únicamente `sha256(JWT)`, nunca el token completo. El campo `revoked` permite
revocar un token sin esperar a que expire; al renovar la sesión se revoca el
access token anterior, de modo que solo queda uno vigente.

La documentación completa está en `postman.md`.

## Carrito: concurrencia e idempotencia

`GET /api/cart` devuelve el campo `version`. Toda mutación debe enviar esa
versión para que el servidor pueda aplicar un compare-and-swap:

- `POST /api/cart/items` → body `{ "departure": "...", "version": 3 }`
- `PATCH /api/cart/items/:departure` → body `{ "delta": -1, "version": 3 }`
- `DELETE /api/cart/items/:departure?version=3`

Si otra petición cambió el carrito antes, la operación devuelve HTTP 409 con
`CART_VERSION_CONFLICT`: hay que hacer de nuevo `GET /api/cart` y reintentar
con la versión recibida.

Además, las tres mutaciones exigen la cabecera `Idempotency-Key` con un UUID
generado por el cliente. El mismo UUID debe reutilizarse en los reintentos de
una misma acción (timeouts, doble clic). El servidor guarda la clave y la
respuesta en la colección `idempotency_keys` (TTL de 24 h):

- repetir la misma clave y la misma operación devuelve la respuesta guardada
  sin ejecutar nada;
- reutilizar la clave para otra operación devuelve `IDEMPOTENCY_KEY_REUSED`;
- una petición concurrente con la misma clave devuelve
  `IDEMPOTENCY_IN_PROGRESS`.

Las mutaciones se ejecutan dentro de una transacción: la reserva de plazas, los
ítems, los totales del carrito, la subida de versión y el registro de la
respuesta se confirman a la vez. En producción se necesita MongoDB en replica
set; con MongoDB standalone en desarrollo la utilidad `utils/transaction.js`
avisa y ejecuta sin transacción.

Tras actualizar un proyecto con carritos ya existentes, ejecuta la migración
para inicializar su versión:

```bash
node scripts/add-cart-version.js
```

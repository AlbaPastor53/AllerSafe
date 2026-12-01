# AllerSafe API - Guía de Postman

Base URL:

`http://localhost:3000/api`

## 1. Health

**GET** `/health`

No requiere body.

## 2. Listar eventos activos

**GET** `/events`

Por defecto no devuelve eventos con `deleted_at`.

## 3. Listar incluyendo eliminados

**GET** `/events?includeDeleted=true`

Permite comprobar el soft delete.

## 4. Obtener por ID

**GET** `/events/:id`

Ejemplo:

`GET /events/671234567890123456789012`

## 5. Obtener por slug

**GET** `/events/slug/cocina-segura-para-alergias`

Este endpoint usa el método `getBySlug` del servicio/repositorio.

## 6. Crear evento

**POST** `/events`

Headers:

`Content-Type: application/json`

Body (campos obligatorios):

```json
{
  "name": "Taller de cocina sin frutos secos",
  "description": "Aprende recetas seguras y técnicas para evitar contaminación cruzada.",
  "host": "671234567890123456789001",
  "categories": ["671234567890123456789002"],
  "location": "671234567890123456789003",
  "classNumber": 4,
  "date": "2026-12-20T17:00:00.000Z",
  "time": "17:00",
  "price": 22,
  "capacity": 15
}
```

`host`, `categories` y `location` son ObjectId de 24 caracteres hexadecimales.
Opcionales: `slug`, `is_active` y `status` (`draft` o `published`). Si no se envía
`slug`, se genera a partir de `name`.

## 7. Actualizar evento

**PATCH** `/events/:id`

Body de ejemplo:

```json
{
  "name": "Taller actualizado",
  "price": 24,
  "capacity": 18
}
```

Todos los campos del body son opcionales en la actualización.

## 8. Cambiar el estado de publicación

**PATCH** `/events/:id/status`

Body:

```json
{ "status": "published" }
```

El valor permitido es `draft` o `published`. Este campo es distinto de
`is_active`: para activar o desactivar un evento usa `PATCH /events/:id` con
`{ "is_active": true }` o `{ "is_active": false }`.

## 9. Restaurar un evento borrado

**PATCH** `/events/:id/restore`

Limpia `deleted_at` para que el evento vuelva a aparecer en el listado.

## 10. Soft delete

**DELETE** `/events/:id`

No elimina físicamente el documento: solo establece `deleted_at` con la fecha
actual. Puedes verlo con `GET /events?includeDeleted=true` y recuperarlo con
`PATCH /events/:id/restore`.

## Autenticación y perfil

### Login

**POST** `/auth/login`

Body:

```json
{
  "email": "admin@allersafe.com",
  "password": "AllerSafe123!"
}
```

Respuesta:

```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "...",
      "name": "Admin AllerSafe",
      "email": "admin@allersafe.com",
      "role": "Admin"
    }
  }
}
```

La respuesta establece una cookie `HttpOnly`. En Postman, conserva la cookie
para las siguientes peticiones; no copies el JWT a una cabecera.

### Registro de cliente

**POST** `/auth/register`

Body:

```json
{
  "name": "Cliente Demo",
  "email": "cliente@allersafe.com",
  "password": "AllerSafe123!"
}
```

El campo `profile` es opcional. No se puede enviar `role`: el esquema rechaza
campos extra y el servicio fuerza `role: "Client"`. La respuesta es
`{ "success": true, "data": { "user": { ... } } }` y **no** inicia sesión.

### Sesión actual

**GET** `/auth/me`

Requiere la cookie establecida durante el login y devuelve el usuario actual.

### Logout

**POST** `/auth/logout`

Requiere la cookie de sesión. Devuelve `200` con un mensaje, borra las cookies
y marca los tokens como `revoked: true` en la base de datos, por lo que no
pueden reutilizarse.

### Perfil

**GET** `/profile`

Requiere autenticación. Devuelve el perfil del usuario autenticado.

**PATCH** `/profile`

Requiere autenticación. Solo acepta campos del perfil:

```json
{
  "first_name": "Cliente",
  "last_name": "Demo",
  "phone": "+34600111222",
  "allergies": ["frutos secos"],
  "dietary_restrictions": ["sin lactosa"]
}
```

No permite modificar `user_id`, `role`, `email` ni contraseña.

## Carrito: versión e idempotencia

Todas las peticiones del carrito requieren autenticación. Las mutaciones
adicionalmente necesitan la cabecera:

`Idempotency-Key: 5b9a4d1e-6f2c-4c8a-9d3b-1f0e7a2c5d84`

Genera un UUID nuevo por acción y reutilízalo si repites la petición por un
timeout. La versión se obtiene de `GET /cart` (`data.version`) y se envía en
cada mutación.

**POST** `/cart/items`

```json
{
  "departure": "671234567890123456789012",
  "version": 0
}
```

**PATCH** `/cart/items/671234567890123456789012`

```json
{
  "delta": -1,
  "version": 1
}
```

**DELETE** `/cart/items/671234567890123456789012?version=2`

Sin body.

Código de conflicto esperado si la versión está desactualizada:

```json
{
  "success": false,
  "error": {
    "code": "CART_VERSION_CONFLICT",
    "message": "El carrito ha cambiado. Vuelve a cargarlo y reintenta."
  }
}
```

Tras el conflicto, vuelve a `GET /cart` y repite la misma operación con la
misma `Idempotency-Key` y la nueva versión.

## Flujo recomendado de prueba

1. Ejecutar `npm install`.
2. Configurar `.env`.
3. Ejecutar `npm run seed`.
4. Arrancar con `npm run dev`.
5. Probar `GET /api/health`.
6. Probar `GET /api/events`.
7. Copiar un `_id` y probar `GET /api/events/:id`.
8. Probar `GET /api/events/slug/:slug`.
9. Hacer login con una cuenta Admin; las mutaciones de catálogo la exigen.
10. Probar `POST /api/events` con los campos obligatorios indicados arriba.
11. Probar `PATCH /api/events/:id/status` con `{ "status": "published" }` y
   `PATCH /api/events/:id` con `{ "is_active": false }`.
12. Probar `DELETE /api/events/:id`, verlo con `?includeDeleted=true` y
   recuperarlo con `PATCH /events/:id/restore`.
13. Probar `POST /auth/register` con un email nuevo.

## Respuesta de error

Los errores tienen esta forma:

```json
{
  "success": false,
  "error": {
    "code": "EVENT_NOT_FOUND",
    "message": "Evento no encontrado."
  }
}
```

Las entradas inválidas devuelven HTTP 400.

# AllerSafe — API Gateway

> Punto de entrada único de AllerSafe. Recibe las peticiones del frontend y las
> reenvía al **backend REST** o al **backend IA** según la ruta, sin sustituir a
> los microservicios.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)

---

## Índice

- [Por qué existe](#por-qué-existe)
- [Requisitos](#requisitos)
- [Configuración](#configuración)
- [Arranque](#arranque)
- [Rutas](#rutas)
- [CORS, cookies y credenciales](#cors-cookies-y-credenciales)
- [Health checks](#health-checks)
- [Errores](#errores)
- [Estructura de carpetas](#estructura-de-carpetas)

---

## Por qué existe

El frontend solo conoce **un origen** (`http://localhost:4000/api`). El gateway
decide a qué servicio enviar cada petición y evita que el navegador tenga que
gestionar dos APIs distintas. También es el punto donde se aplica CORS con
credenciales y se reenvían las cookies de sesión.

```text
Frontend (4200)
      │  /api/*
      ▼
┌───────────────────────┐
│   Gateway (4000)      │
└───────┬────────┬──────┘
        │        │
        ▼        ▼
  Backend     Backend IA
   (3000)       (3001)
```

No hay lógica de negocio: el gateway **enruta, reenvía cabeceras y cookies** y
responde con errores claros si un servicio no está disponible.

---

## Requisitos

- **Node.js 18+**
- `backend` en marcha (por defecto `http://127.0.0.1:3000`)
- `backend_ia` en marcha (por defecto `http://127.0.0.1:3001`)

---

## Configuración

Copiar `.env.example` a `.env` es **opcional**: todas las variables tienen valores
por defecto.

```bash
cp .env.example .env
```

| Variable      | Valor por defecto                         | Descripción |
| ------------- | ----------------------------------------- | ----------- |
| `PORT`        | `4000`                                    | Puerto del gateway |
| `BACKEND_URL` | `http://127.0.0.1:3000`                   | API REST principal |
| `IA_URL`      | `http://127.0.0.1:3001`                   | API del asistente IA |
| `CORS_ORIGIN` | `http://localhost:4200,http://127.0.0.1:4200` | Orígenes permitidos (con credenciales) |
| `IA_TIMEOUT`  | `60000`                                   | Timeout en ms para las peticiones a Groq |
| `LOG_LEVEL`   | `dev`                                     | Formato de `morgan` |

---

## Arranque

```bash
cd gateway
npm install
npm run dev     # desarrollo con nodemon
npm start       # producción
```

Para arrancar toda la aplicación con un solo comando, desde la raíz:

```bash
npm run dev
```

---

## Rutas

| Ruta del gateway | Destino | Notas |
| ---------------- | ------- | ----- |
| `/api/chatbot/*` | `IA_URL/api/chatbot/*` | Chatbot de ingredientes |
| `/api/faq/*`     | `IA_URL/api/faq/*`     | Generación de FAQs |
| `/api/ia/health` | `IA_URL/api/health`    | Alias de salud de la IA (reescribe la ruta) |
| `/api/health`    | `BACKEND_URL/api/health` | Salud del backend |
| `/api/auth/*`, `/api/events/*`, `/api/cart/*`, `/api/checkout/*`, `/api/orders/*`, `/api/bookings/*`, `/api/payments/*`, `/api/comments/*`, `/api/shop/*`, … | `BACKEND_URL` (mismo path) | Todo lo demás bajo `/api` |
| `/health`        | — | Comprueba **ambos** servicios y agrega el estado |
| Otras rutas      | — | `404 ROUTE_NOT_FOUND` |

Detalles de implementación:

- Los proxies se registran **sin prefijo de montaje**, porque Express 5 recortaría
  la ruta y el backend recibiría `/health` en lugar de `/api/health`.
- El proxy de IA va primero porque sus rutas son más específicas que `/api`.
- `/api/reviews/*` **no** se enruta a la IA: cae en el backend principal. El
  análisis de opiniones (`POST /api/reviews/analyze` de `backend_ia`) lo llama el
  backend directamente, nunca el navegador.

---

## CORS, cookies y credenciales

- Se permiten los orígenes de `CORS_ORIGIN`; las peticiones **sin `Origin`**
  (curl, health checks) también se aceptan.
- `credentials: true`, con métodos `GET`, `POST`, `PUT`, `PATCH`, `DELETE` y
  `OPTIONS`.
- Cabeceras permitidas: `Content-Type`, `Authorization` e `Idempotency-Key`.
- Las cookies `HttpOnly` se reenvían **sin reescribir** su dominio ni su `path`,
  por lo que el login funciona igual que con acceso directo al backend.

---

## Health checks

### Por servicio

- Backend vía gateway: `GET http://localhost:4000/api/health`
- IA vía gateway: `GET http://localhost:4000/api/ia/health`

### Agregado

`GET http://localhost:4000/health`

Consulta ambos servicios en paralelo con un timeout de 3 s y responde `200` solo
si los dos están disponibles; en caso contrario devuelve `503`.

```json
{
  "success": true,
  "services": [
    { "service": "backend", "ok": true, "status": 200, "body": { "..." : "..." } },
    { "service": "backend_ia", "ok": true, "status": 200, "body": { "..." : "..." } }
  ]
}
```

---

## Errores

| HTTP | Código | Cuándo |
| :--: | ------ | ------ |
| 403 | `GATEWAY_ERROR` | Origen bloqueado por CORS u otro error del gateway |
| 404 | `ROUTE_NOT_FOUND` | Ruta no reconocida |
| 502 | `BAD_GATEWAY` | El servicio de destino no responde (`backend` o `backend_ia`) |

Ejemplo de servicio caído:

```json
{
  "success": false,
  "error": {
    "code": "BAD_GATEWAY",
    "message": "El servicio backend_ia no está disponible."
  }
}
```

---

## Estructura de carpetas

```text
gateway/
├── app.js            ← CORS, proxies, health agregado y errores
├── server.js         ← arranque del servidor
├── package.json
└── .env.example
```

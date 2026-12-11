# AllerSafe

> Plataforma de clases y talleres culinarios seguros para personas con alergias, intolerancias y celiaquía.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-18-DD0031?logo=angular&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Groq](https://img.shields.io/badge/IA-Groq-F55036)
![Stripe](https://img.shields.io/badge/Pagos-Stripe-635BFF?logo=stripe&logoColor=white)

AllerSafe reúne en una sola aplicación una tienda pública de talleres, la gestión
de reservas y pagos, un panel de administración y un asistente de IA que ayuda a
sustituir ingredientes según alergias, intolerancias o celiaquía.

---

## Índice

- [Arquitectura](#arquitectura)
- [Tecnologías](#tecnologías)
- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Configuración](#configuración)
- [Base de datos](#base-de-datos)
- [Arranque](#arranque)
- [URLs y health checks](#urls-y-health-checks)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Scripts](#scripts)
- [Seguridad](#seguridad)
- [Documentación por módulo](#documentación-por-módulo)
- [Solución de problemas](#solución-de-problemas)

---

## Arquitectura

El proyecto es un **monorepo** con cuatro aplicaciones independientes que se
comunican por HTTP. El frontend nunca llama directamente a los microservicios:
todo pasa por el API Gateway.

```text
                    ┌────────────────────────┐
                    │   Frontend (Angular)   │
                    │   http://localhost:4200│
                    └───────────┬────────────┘
                                │ HTTP + cookie HttpOnly
                                ▼
                    ┌────────────────────────┐
                    │   API Gateway (4000)   │
                    │  punto de entrada único│
                    └───────┬────────┬───────┘
                            │        │
             ┌──────────────┘        └──────────────┐
             ▼                                      ▼
   ┌───────────────────────┐            ┌───────────────────────┐
   │  Backend REST (3000)  │            │  Backend IA (3001)    │
   │  Express + Mongoose   │            │  Express + Groq       │
   └───────────┬───────────┘            └───────────┬───────────┘
               │                                    │
               ▼                                    ▼
      ┌─────────────────┐                  ┌─────────────────┐
      │    MongoDB      │                  │   Groq API      │
      │ 127.0.0.1:27017 │                  │  (LLM externo)  │
      └─────────────────┘                  └─────────────────┘
               │
               ▼
      ┌─────────────────┐
      │     Stripe      │
      │   (pagos)       │
      └─────────────────┘
```

| Servicio      | Puerto | Responsabilidad                                                        |
| ------------- | :----: | ---------------------------------------------------------------------- |
| `frontend`    | `4200` | Aplicación Angular (tienda, carrito, checkout, paneles de administración) |
| `gateway`     | `4000` | Enruta `/api/*` al backend REST y a la IA; CORS y cookies              |
| `backend`     | `3000` | API REST: auth, catálogo, carrito, pedidos, reservas, pagos y opiniones |
| `backend_ia`  | `3001` | Asistente de IA con Groq: chatbot, FAQs y análisis de opiniones        |
| MongoDB       | `27017`| Persistencia del backend (replica set `rs0` para transacciones)         |

> `backend` llama **directamente** a `backend_ia` para el análisis de opiniones
> (`/api/reviews/analyze`). El navegador solo accede a la IA a través del gateway
> para el chatbot y las FAQs.

---

## Tecnologías

| Capa            | Stack                                                                 |
| --------------- | --------------------------------------------------------------------- |
| Frontend        | Angular 18 (standalone), TypeScript, signals, Tailwind CSS, RxJS       |
| UI / UX         | SweetAlert2, `ngx-skeleton-loader`, Stripe.js                         |
| Gateway         | Node.js, Express 5, `http-proxy-middleware`, `cors`, `morgan`         |
| Backend REST    | Node.js, Express 5, MongoDB + Mongoose, Zod, JWT, Argon2              |
| Pagos           | Stripe (`paymentIntents`)                                             |
| Backend IA      | Node.js, Express 5, `groq-sdk`, Zod                                   |
| Seguridad HTTP  | Helmet, CORS con credenciales, cookies `HttpOnly`                     |
| Orquestación    | `concurrently` en la raíz del repositorio                             |

---

## Requisitos

- **Node.js 18 o superior** y npm.
- **MongoDB** local o MongoDB Atlas.
  - El carrito, el checkout y la idempotencia usan **transacciones**, por lo que
    el backend necesita MongoDB en **replica set** (o `mongos`). En local puedes
    inicializar `rs0` con el script incluido.
- Una **clave de Groq** para el asistente IA ([console.groq.com/keys](https://console.groq.com/keys)).
- Una **clave de Stripe** en modo test para probar los pagos.

---

## Instalación

Cada aplicación tiene sus propias dependencias. Desde la raíz del repositorio:

```bash
npm install
npm --prefix backend install
npm --prefix backend_ia install
npm --prefix gateway install
npm --prefix frontend install
```

O entrando en cada carpeta:

```bash
cd backend && npm install
cd ../backend_ia && npm install
cd ../gateway && npm install
cd ../frontend && npm install
```

---

## Configuración

Copia los archivos de ejemplo y ajusta los valores. **Nunca** subas un `.env` real
al repositorio.

| Archivo                 | Obligatorio | Variables principales                                             |
| ----------------------- | :---------: | ----------------------------------------------------------------- |
| `backend/.env`          | Sí          | `MONGODB_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `STRIPE_SECRET_KEY` |
| `backend_ia/.env`       | Sí          | `GROQ_API_KEY`, `GROQ_MODEL`                                      |
| `gateway/.env`          | No          | Tiene valores por defecto; útil para cambiar `PORT` o URLs        |

```bash
cp backend/.env.example backend/.env
cp backend_ia/.env.example backend_ia/.env
cp gateway/.env.example gateway/.env   # opcional
```

> Los secretos JWT deben tener **al menos 32 caracteres** y ser distintos entre sí.
> El servidor no arranca si faltan o son demasiado cortos.

El frontend ya trae sus *environments* configurados para apuntar al gateway en
`http://localhost:4000/api`; normalmente no hay que tocar nada para desarrollo.

---

## Base de datos

### 1. Inicializar el replica set (solo la primera vez)

```bash
mongosh --quiet --file backend/scripts/init-replica-set.js
```

### 2. Verificar transacciones

```bash
node backend/scripts/verify-replica-set.js
```

Debe mostrar el nombre del replica set (`rs0`) y `Transacción de prueba: OK`.

### 3. Cargar datos de prueba

```bash
npm run seed
```

El seed crea categorías, ubicaciones, anfitriones, eventos, imágenes, salidas,
usuarios, comentarios y valoraciones. La contraseña de todas las cuentas demo es:

```text
AllerSafe123!
```

| Cuenta demo                   | Rol      |
| ----------------------------- | -------- |
| `admin@allersafe.com`         | `Admin`  |
| `cliente@allersafe.com`       | `Client` |
| `chef@allersafe.com`          | `Client` |
| `marta@allersafe.com`         | `Client` |
| `lucia-ferrer@allersafe.com`  | `Client` |

### 4. Migración de carritos existentes (opcional)

Si actualizas una base de datos con carritos creados antes del control de versión:

```bash
node backend/scripts/add-cart-version.js
```

---

## Arranque

### Todo el sistema con un comando

```bash
npm run dev
```

Levanta en paralelo `backend`, `backend_ia`, `gateway` y `frontend`.

### Solo las APIs (sin frontend)

```bash
npm run dev:api
```

### Arranque individual

```bash
npm --prefix backend run dev
npm --prefix backend_ia run dev
npm --prefix gateway run dev
npm --prefix frontend start
```

> El orden recomendado es MongoDB → `backend` → `backend_ia` → `gateway` → `frontend`.
> El gateway devuelve `502` si los servicios de destino no están levantados.

---

## URLs y health checks

| Recurso              | URL                                      |
| -------------------- | ---------------------------------------- |
| Frontend             | http://localhost:4200                    |
| Gateway              | http://localhost:4000                    |
| Backend REST         | http://localhost:3000                    |
| Backend IA           | http://localhost:3001                    |
| Health del backend   | http://localhost:3000/api/health         |
| Health de la IA      | http://localhost:3001/api/health         |
| Health de la IA vía gateway | http://localhost:4000/api/ia/health |
| Health agregado      | http://localhost:4000/health             |

`GET /health` del gateway comprueba ambos servicios y responde `200` solo si los
dos están disponibles; en caso contrario devuelve `503` con el detalle.

---

## Estructura del repositorio

```text
AllerSafe/
├── README.md                 ← este documento
├── package.json              ← scripts de orquestación (concurrently)
├── backend/                  ← API REST + MongoDB + Stripe
│   └── README.md
├── backend_ia/               ← asistente IA + Groq
│   └── README.md
├── gateway/                  ← API Gateway
│   └── README.md
├── frontend/                 ← aplicación Angular
│   └── README.md
└── .gitignore
```

---

## Scripts

Desde la **raíz**:

| Comando             | Descripción                                                    |
| ------------------- | ------------------------------------------------------------- |
| `npm run dev`       | Arranca backend, backend_ia, gateway y frontend en paralelo     |
| `npm run dev:api`   | Arranca backend, backend_ia y gateway (sin frontend)            |
| `npm run seed`      | Ejecuta el seed del backend                                     |

Scripts propios de cada módulo (ver su README):

| Módulo       | Comandos                                            |
| ------------ | --------------------------------------------------- |
| `backend`    | `npm run dev`, `npm start`, `npm run seed`          |
| `backend_ia` | `npm run dev`, `npm start`                          |
| `gateway`    | `npm run dev`, `npm start`                          |
| `frontend`   | `npm start`, `npm run build`, `npm test`            |

---

## Seguridad

- **Sesión con cookies `HttpOnly`**: el JWT no se expone a JavaScript ni se guarda
  en `localStorage`. El navegador lo envía automáticamente en cada petición.
- **Access token (1 h) + refresh token (7 d)** firmados con secretos distintos.
- **Revocación real**: la base de datos guarda `sha256(token)`, no el token, y un
  `token_version` invalida sesiones al cambiar contraseña, rol o estado.
- **Contraseñas con Argon2**.
- **Roles** `Admin` y `Client` validados en el servidor en cada petición.
- **Helmet + CORS con credenciales** y lista blanca de orígenes.
- **Stripe solo en el servidor**: la clave secreta nunca llega al frontend.
- **Validación de entrada con Zod** en todas las rutas.
- **Transacciones** para carrito, checkout e idempotencia.

---

## Documentación por módulo

| Módulo       | Documento                                |
| ------------ | ---------------------------------------- |
| API REST     | [`backend/README.md`](backend/README.md)         |
| Asistente IA | [`backend_ia/README.md`](backend_ia/README.md)   |
| Gateway      | [`gateway/README.md`](gateway/README.md)         |
| Frontend     | [`frontend/README.md`](frontend/README.md)       |

La colección de Postman del backend está en
[`backend/postman.md`](backend/postman.md) y
[`backend/postman_collection.json`](backend/postman_collection.json).

---

## Solución de problemas

| Síntoma | Causa probable | Solución |
| ------- | -------------- | -------- |
| El backend no arranca y pide JWT | `JWT_SECRET`/`JWT_REFRESH_SECRET` ausentes o < 32 caracteres | Completa `backend/.env` |
| `TRANSACTIONS_UNAVAILABLE` | MongoDB en standalone | Inicializa el replica set `rs0` |
| El gateway responde `502 BAD_GATEWAY` | Backend o IA caídos | Levántalos y revisa las URLs en `gateway/.env` |
| Error de CORS en el navegador | Origen no incluido | Añade `http://localhost:4200` a `CORS_ORIGIN` |
| La IA no responde | `GROQ_API_KEY` ausente o inválida | Revisa `backend_ia/.env` y los límites de Groq |
| Login correcto pero sin sesión | Cookies bloqueadas o gateway mal configurado | Usa el gateway y permite credenciales |
| `npm run dev` no encuentra un módulo | Dependencias sin instalar en ese módulo | Ejecuta `npm install` en su carpeta |

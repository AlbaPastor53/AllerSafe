# AllerSafe — Backend IA

> API independiente del asistente de AllerSafe. Sugiere sustituciones de
> ingredientes teniendo en cuenta alergias, intolerancias y celiaquía, genera
> preguntas frecuentes de un evento y analiza el sentimiento de las opiniones.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Groq](https://img.shields.io/badge/IA-Groq-F55036)
![Zod](https://img.shields.io/badge/Validación-Zod-3E67B1)

---

## Índice

- [Arquitectura](#arquitectura)
- [Requisitos](#requisitos)
- [Instalación y configuración](#instalación-y-configuración)
- [Arranque](#arranque)
- [Endpoints](#endpoints)
- [Cómo funciona la IA](#cómo-funciona-la-ia)
- [Integración con el resto](#integración-con-el-resto)
- [Errores](#errores)
- [Estructura de carpetas](#estructura-de-carpetas)

---

## Arquitectura

`backend_ia` es un servicio **sin base de datos**. Recibe peticiones HTTP, construye
un *prompt* de sistema, llama a la API de **Groq** y devuelve el resultado ya
validado.

```text
Cliente / backend
      │  HTTP (JSON)
      ▼
┌───────────────────────┐
│  backend_ia (3001)    │
│  Express + Zod        │
│  services → Groq SDK  │
└───────────┬───────────┘
            │ HTTPS
            ▼
     ┌─────────────┐
     │  Groq API   │
     │  (LLM)      │
     └─────────────┘
```

Cada servicio (`chatbot`, `faq`, `review`) define su propio *system prompt*, su
temperatura y sus límites de tokens, y valida que la respuesta tenga el formato
esperado.

---

## Requisitos

- **Node.js 18+**
- Una **clave de Groq**: [console.groq.com/keys](https://console.groq.com/keys)
- No requiere MongoDB ni el backend principal.

---

## Instalación y configuración

```bash
cd backend_ia
npm install
cp .env.example .env
```

Edita `.env`:

| Variable       | Obligatoria | Valor por defecto        | Descripción |
| -------------- | :---------: | ------------------------ | ----------- |
| `PORT`         | No          | `3001`                   | Puerto del servicio |
| `GROQ_API_KEY` | Sí          | —                        | Clave de Groq (no subir al repo) |
| `GROQ_MODEL`   | No          | `openai/gpt-oss-120b`    | Modelo de Groq |
| `CORS_ORIGIN`  | No          | `http://localhost:4200,http://127.0.0.1:4200` | Orígenes permitidos |

> El servidor **se detiene al arrancar** si falta `GROQ_API_KEY`.

Modelos disponibles: [console.groq.com/docs/models](https://console.groq.com/docs/models).

---

## Arranque

```bash
npm run dev     # desarrollo con nodemon
npm start       # producción
```

El servicio escucha en `http://localhost:3001`.

---

## Endpoints

Base: `http://localhost:3001/api`

### Salud

| Método | Ruta      | Descripción |
| ------ | --------- | ----------- |
| GET    | `/health` | Estado del servicio |

```json
{ "success": true, "message": "AllerSafe IA API funcionando correctamente" }
```

### Chatbot de ingredientes

`POST /api/chatbot/message`

Sugiere ingredientes compatibles con una restricción o adapta una receta.

```json
{
  "messages": [
    { "role": "user", "content": "Soy celíaca, ¿puedo usar avena en un pan?" }
  ]
}
```

- `messages`: entre **1 y 30** mensajes. Cada `content` admite hasta **4000**
  caracteres. El historial se envía en cada petición; el servidor no guarda
  conversaciones.
- Respuesta:

```json
{ "success": true, "data": { "reply": "Ingredientes:\n- ...\n\nPasos:\n1. ..." } }
```

### Preguntas frecuentes de un evento

`POST /api/faq/generate`

Genera entre 5 y 6 preguntas frecuentes a partir de los datos del evento.

```json
{
  "event": {
    "name": "Cocina sin gluten: menús seguros",
    "description": "Aprende a diseñar menús sin gluten...",
    "categories": ["Sin gluten"],
    "host": "Diego Navarro",
    "location": "Aula AllerSafe València",
    "classNumber": 1,
    "price": 32,
    "capacity": 12
  }
}
```

- `name` es obligatorio; el resto tiene valores por defecto.
- Respuesta:

```json
{
  "success": true,
  "data": {
    "faqs": [
      { "question": "¿A quién va dirigido?", "answer": "..." }
    ]
  }
}
```

> El servicio solo usa los datos recibidos y responde en el idioma de la
> descripción. No inventa políticas de cancelación, duración ni materiales.

### Análisis de opiniones

`POST /api/reviews/analyze`

Analiza el sentimiento de un conjunto de comentarios.

```json
{
  "comments": [
    { "text": "Excelente taller, muy práctico.", "rating": 5 },
    { "text": "Faltó tiempo para practicar.", "rating": 2 }
  ]
}
```

- `comments`: entre **1 y 50** elementos; cada texto hasta **1000** caracteres y
  `rating` entero de **1 a 5**.
- Respuesta:

```json
{
  "success": true,
  "data": {
    "items": [
      { "index": 0, "sentiment": "Positivo" },
      { "index": 1, "sentiment": "Negativo" }
    ],
    "positiveAspects": "Contenido práctico y claro.",
    "negativeAspects": "Falta de tiempo para practicar.",
    "summary": "Opiniones mixtas con valoración general positiva."
  }
}
```

Sentimientos permitidos: `Positivo`, `Neutral`, `Negativo`.

---

## Cómo funciona la IA

| Servicio | Temperatura | Máx. tokens | Formato de salida |
| -------- | :---------: | :---------: | ----------------- |
| `chatbot` | `0.4` | `600` | Texto con secciones `Ingredientes` / `Pasos` |
| `faq`     | `0.3` | `900` | JSON `{ "faqs": [...] }` |
| `review`  | `0.2` | `1200` | JSON con `items`, aspectos y resumen |

- El modelo se configura con `GROQ_MODEL` (por defecto `openai/gpt-oss-120b`).
- Las respuestas JSON se limpian de cercos de código y se validan antes de
  devolverlas; si el formato no es válido se responde con un error controlado.
- Los prompts incluyen reglas de seguridad alimentaria (no recomendar alérgenos,
  distinguir alergia de intolerancia, exigir avena certificada sin gluten, etc.).

---

## Integración con el resto

| Origen | Ruta | Destino |
| ------ | ---- | ------- |
| Navegador → gateway | `/api/chatbot/*` | `backend_ia` `/api/chatbot/*` |
| Navegador → gateway | `/api/faq/*` | `backend_ia` `/api/faq/*` |
| Navegador → gateway | `/api/ia/health` | `backend_ia` `/api/health` |
| Backend principal | `POST /api/reviews/analyze` | Llamada **directa** a `backend_ia` (no pasa por el gateway) |

El backend principal usa `IA_API_URL` para el análisis de opiniones. El chatbot y
las FAQs se consumen desde el frontend a través del gateway.

---

## Errores

Mismo formato que el resto de la plataforma:

```json
{
  "success": false,
  "error": { "code": "GROQ_RATE_LIMIT", "message": "..." }
}
```

| Código | HTTP | Significado |
| ------ | :--: | ----------- |
| `VALIDATION_ERROR` | 400 | Cuerpo inválido (Zod) |
| `GROQ_API_KEY_MISSING` | 500 | Falta `GROQ_API_KEY` |
| `EMPTY_AI_RESPONSE` | 502 | El modelo no devolvió contenido |
| `GROQ_AUTH_ERROR` | 502 | Clave de Groq inválida |
| `GROQ_RATE_LIMIT` | 503 | Límite de peticiones superado |
| `GROQ_UNAVAILABLE` | 502 | Groq no disponible |
| `GROQ_REQUEST_ERROR` | 502 | Error inesperado al llamar a Groq |
| `FAQ_INVALID_RESPONSE` / `FAQ_EMPTY_RESPONSE` | 502 | Formato de FAQs no válido |
| `REVIEW_INVALID_RESPONSE` / `REVIEW_EMPTY_RESPONSE` | 502 | Formato de análisis no válido |

---

## Estructura de carpetas

```text
backend_ia/
├── app.js                 ← middlewares y montaje de rutas
├── server.js              ← arranque y validación de GROQ_API_KEY
├── config/                ← cors.js
├── controllers/           ← chatbot, faq, review
├── middlewares/           ← validate, errorHandler
├── routes/                ← chatbot.routes.js, faq.routes.js, review.routes.js
├── schemas/               ← validación Zod
├── services/              ← lógica y prompts de IA
│   └── utils/appError.js
└── utils/                 ← groq.js
```

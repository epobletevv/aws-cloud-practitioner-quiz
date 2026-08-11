# Simulador de examen — AWS Certified Cloud Practitioner (CLF-C02)

Aplicación web de práctica para el examen AWS Cloud Practitioner: preguntas de
opción múltiple organizadas por dominio (Conceptos de la Nube, Seguridad y
Cumplimiento, Tecnología y Servicios, y Facturación/Precios/Soporte), con
calificación, explicaciones y un historial de intentos guardado en el navegador.

Incluye 105 preguntas en total (muchas de tipo escenario, al estilo del examen
real) y dos modos de uso:

- **Práctica libre**: elige dominio y cantidad de preguntas, sin límite de tiempo.
- **Simulacro de examen**: 65 preguntas muestreadas con el mismo peso por dominio
  que el examen real CLF-C02 (24% Conceptos de la Nube, 30% Seguridad y
  Cumplimiento, 34% Tecnología y Servicios, 12% Facturación/Precios/Soporte),
  con temporizador de 90 minutos (auto-envío al agotarse) y puntaje escalado
  aproximado de 100 a 1000, con aprobación desde 700 — igual que el examen real,
  aunque el algoritmo de escalado exacto de AWS no es público y esto es una
  aproximación lineal para fines de práctica.

## Arquitectura

```
                 ┌────────────────────┐
  navegador ───► │   nginx (puerto 80) │  sirve el frontend estático
                 │                    │  y hace proxy de /api/* al backend
                 └─────────┬──────────┘
                           │  red interna docker (quiz-net)
                           ▼
                 ┌────────────────────┐
                 │  backend (Node.js  │  API REST con el banco de preguntas
                 │  + Express, :3000) │  (backend/data/questions.json)
                 └────────────────────┘
```

- `frontend/` — HTML/CSS/JS sin build step, servido directamente por nginx.
- `backend/` — API Express (`/api/questions`, `/api/grade`, `/api/categories`).
- `nginx/` — proxy reverso + servidor de archivos estáticos.
- `docker-compose.yml` — orquesta ambos servicios para correr todo en local.
- `deploy/` — guía y script para llevar exactamente este mismo stack a AWS.

## Requisitos

- Docker y Docker Compose (plugin `docker compose`, v2).

## Ejecutar en local

```bash
docker compose up --build
```

Luego abre **http://localhost:8080** en tu navegador.

Para cambiar el puerto local, copia `.env.example` a `.env` y ajusta `HOST_PORT`:

```bash
cp .env.example .env
# editar HOST_PORT=3001, por ejemplo
docker compose up --build
```

Para detener todo:

```bash
docker compose down
```

## Desarrollo

- El banco de preguntas vive en `backend/data/questions.json`. Cada pregunta
  tiene `id`, `category`, `question`, `options`, `correctIndex` y
  `explanation`. Puedes agregar/editar preguntas ahí; no requiere reiniciar la
  base de datos porque se carga en memoria al iniciar el backend.
- Tras editar backend o frontend, reconstruye con `docker compose up --build`.

## Desplegar en AWS (acceso público)

Ver [`deploy/DEPLOY_AWS.md`](deploy/DEPLOY_AWS.md) para la guía paso a paso:
lanzar una instancia EC2, abrir el puerto 80, subir este mismo proyecto y
correr `docker compose up -d --build` para que quede accesible desde internet.
También incluye alternativas (ALB+HTTPS, ECS Fargate, S3+CloudFront) para
cuando quieras ir más allá de una sola instancia.

## Aviso

El contenido de las preguntas es material de práctica no oficial, creado con
fines de estudio, y no está afiliado ni certificado por Amazon Web Services.

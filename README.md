# FarmBridge

**FarmBridge** is a B2B agricultural marketplace for Nepal, starting in Pokhara (Gandaki Province).

This repository now includes the production-grade **authentication and account management foundation** (`django-allauth[headless]`, App client with RS256 JWTs, custom email-only identity, personal profiles, Redis-backed rate limiting, Celery async email delivery, RustFS storage) and **Phase 2: Farm & Buyer Workspaces with PostGIS pins** (Farm & Business Buyer workspaces, Individual Buyer profiles, team memberships & email invitations, private image-only verification badges reviewed in Django Admin, and a public Pokhara farms directory with Leaflet / OpenStreetMap).

## Technology Stack

- **Frontend:** React 19 (React Compiler), TypeScript, Vite 6, Tailwind CSS v4, React Router, TanStack Query, React Hook Form, Zod, Axios, Leaflet, Lucide React, Vitest + Testing Library
- **Backend:** Python 3.15, Django 6.1, Django REST Framework, `django-allauth[headless,headless-spec]`, `django-phonenumber-field`, Pillow, `boto3`, Celery 5.7, Psycopg 3, GeoDjango
- **Database:** PostgreSQL 18 with PostGIS 3.7 (`postgis/postgis:18-3.7`)
- **Cache & Broker:** Redis 7 (`redis:7-alpine`, AOF persistence)
- **Object Storage:** RustFS 1.1.0 (`rustfs/rustfs:1.1.0`, S3-compatible)
- **Infrastructure:** Docker and Docker Compose with persistent named volumes

## Repository Structure

```text
farmbridge/
├── backend/
│   ├── config/
│   │   ├── settings/
│   │   │   ├── base.py
│   │   │   ├── development.py
│   │   │   ├── production.py
│   │   │   └── test.py
│   │   ├── celery.py
│   │   ├── urls.py
│   │   ├── asgi.py
│   │   └── wsgi.py
│   ├── apps/
│   │   ├── common/          # TimestampedModel, trusted IP helper, RustFS storage, image sanitizer
│   │   ├── notifications/   # Decoupled email sender + idempotent Celery delivery task
│   │   ├── users/           # CustomUser (UUID, email-only), Profile, selectors, services, DRF API
│   │   ├── authentication/  # Allauth adapters, signup form, permissions, throttles, signals
│   │   └── workspaces/      # Farm/Business workspaces, Individual Buyer, PostGIS, invites, verification
│   ├── templates/
│   │   ├── account/email/   # Branded HTML + plain-text auth email templates
│   │   └── workspaces/email/ # Branded invitation & verification email templates
│   ├── generate_key.py      # RS256 keypair helper for local dev
│   ├── manage.py
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── app/             # QueryClient, AppProviders, Router & route guards
│   │   ├── components/      # Token-styled UI primitives & shared layouts
│   │   ├── features/
│   │   │   ├── auth/        # Allauth Headless API, schemas, hooks, pages, modals
│   │   │   ├── profile/     # Profile API, Nepal locations, avatar uploader, account settings
│   │   │   └── workspaces/  # Public farms directory, storefronts, workspace hub, team & verification
│   │   ├── lib/http/        # Axios client, tokenStorage, single-flight refresh, error normalizer
│   │   ├── styles/          # Limestone & Cypress / Loam & Pine design tokens
│   │   └── test/            # Vitest setup
│   ├── package.json
│   ├── vite.config.ts
│   └── vitest.config.ts
├── docs/
│   ├── README.md
│   ├── AUTHENTICATION.md
│   ├── API_AUTH.md
│   └── WORKSPACES.md
├── infrastructure/rustfs/README.md
├── .env.example
└── docker-compose.yml
```

## Setup & Development Commands (Windows PowerShell)

### 1. Create `.env` and generate a local RS256 JWT key

```powershell
Copy-Item .env.example .env
python backend/generate_key.py
```

Fill in required secrets in `.env`:
- `DJANGO_SECRET_KEY` (use a random 50+ character string)
- `POSTGRES_PASSWORD`
- `RUSTFS_ACCESS_KEY`
- `RUSTFS_SECRET_KEY`

Never commit `.env` or `backend/secrets/*.pem`.

### 2. Build and Start Services

```powershell
docker compose up -d --build
docker compose ps
docker compose logs -f backend celery
```

### 3. Apply Database Migrations & Create a Superuser

```powershell
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py createsuperuser
```

Create the private `farmbridge-media` bucket in the RustFS console at http://localhost:9001 (see [infrastructure/rustfs/README.md](infrastructure/rustfs/README.md)).

### 4. Run Tests & Checks

```powershell
# Backend checks & tests (isolated test settings with in-memory RS256 key)
docker compose exec backend python manage.py check
docker compose exec backend python manage.py test --settings=config.settings.test -v 2

# Frontend tests, lint, and production build
npm --prefix frontend run test
npm --prefix frontend run lint
npm --prefix frontend run build
```

## Service URLs

| Service | Host URL | Internal Docker URL |
| --- | --- | --- |
| Frontend (Vite + React) | http://localhost:5173 | `http://frontend:5173` |
| Backend API (Django) | http://localhost:8000 | `http://backend:8000` |
| Health Check | http://localhost:8000/api/health/ | `http://backend:8000/api/health/` |
| Allauth Headless Config | http://localhost:8000/api/auth/app/v1/config | `http://backend:8000/api/auth/app/v1/config` |
| Allauth OpenAPI Spec (DEBUG) | http://localhost:8000/api/auth/_allauth | — |
| Django Admin | http://localhost:8000/admin/ | — |
| PostgreSQL + PostGIS | `localhost:5432` | `db:5432` |
| Redis | — (internal) | `redis:6379` |
| RustFS S3 API | http://localhost:9000 | `http://rustfs:9000` |
| RustFS Web Console | http://localhost:9001 | `http://rustfs:9001` |

## Documentation

- [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md) — Identity architecture, RS256 JWT strategy, async email delivery, rate limits, RustFS avatars, and production deployment checklist.
- [docs/API_AUTH.md](docs/API_AUTH.md) — Authentication & profile endpoint reference, error normalization, and throttling.
- [docs/WORKSPACES.md](docs/WORKSPACES.md) — Phase 2 Farm & Buyer Workspaces, PostGIS pin conventions, ownership caps, invitations, verification workflow, and privacy controls.
- [infrastructure/rustfs/README.md](infrastructure/rustfs/README.md) — RustFS bucket setup and endpoints.

# FarmBridge

Initial infrastructure and boilerplate setup for **FarmBridge** — a future B2B agricultural marketplace starting in Pokhara, Nepal.

This repository currently contains only the development environment and project foundation (no domain apps, business models, auth, or marketplace features yet).

## Technology Stack

- **Frontend:** React 19 (with React Compiler auto-memoization via `babel-plugin-react-compiler`), TypeScript, Vite 6, Tailwind CSS v4, ESLint 9 (Node.js 26 LTS)
- **Backend:** Python 3.15, Django 6.1, Django REST Framework, Psycopg 3, GeoDjango runtime dependencies (`binutils`, `gdal-bin`)
- **Database:** PostgreSQL 18 with PostGIS 3.7 (`postgis/postgis:18-3.7`)
- **Object Storage:** RustFS 1.1.0 (`rustfs/rustfs:1.1.0`, S3-compatible)
- **Infrastructure:** Docker and Docker Compose with persistent named volumes

## Repository Structure

```text
farmbridge/
├── backend/
│   ├── config/
│   │   ├── settings/
│   │   │   ├── __init__.py
│   │   │   ├── base.py
│   │   │   └── development.py
│   │   ├── __init__.py
│   │   ├── asgi.py
│   │   ├── urls.py
│   │   └── wsgi.py
│   ├── manage.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .dockerignore
├── frontend/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── main.tsx
│   │   └── vite-env.d.ts
│   ├── public/
│   │   └── favicon.svg
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── eslint.config.js
│   ├── Dockerfile
│   └── .dockerignore
├── infrastructure/
│   └── rustfs/
│       └── README.md
├── docs/
│   └── README.md
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (with Docker Compose v2+)
- Git

## Setup & Development Commands (Windows PowerShell)

### 1. Create `.env` from `.env.example`

```powershell
Copy-Item .env.example .env
```

Edit `.env` and fill in non-empty values for the required secrets:
- `DJANGO_SECRET_KEY`
- `POSTGRES_PASSWORD`
- `RUSTFS_ACCESS_KEY`
- `RUSTFS_SECRET_KEY`

Never commit `.env`.

### 2. Build and Start Services

```powershell
# Build images
docker compose build

# Start all services
docker compose up -d

# View service status
docker compose ps

# View logs
docker compose logs -f
```

### 3. Stop Services

```powershell
# Stop services (preserves persistent data volumes)
docker compose down

# Stop and remove containers and volumes
docker compose down -v
```

> **Warning:** `docker compose down -v` permanently deletes persistent named volumes, including all PostgreSQL/PostGIS database data and RustFS object storage data.

## Service URLs

| Service | Host URL | Internal Docker URL |
| --- | --- | --- |
| Frontend (Vite + React) | http://localhost:5173 | `http://frontend:5173` |
| Backend API (Django) | http://localhost:8000 | `http://backend:8000` |
| Backend Health Check | http://localhost:8000/api/health/ | `http://backend:8000/api/health/` |
| PostgreSQL + PostGIS | `localhost:5432` | `db:5432` |
| RustFS S3 API | http://localhost:9000 | `http://rustfs:9000` |
| RustFS Web Console | http://localhost:9001 | `http://rustfs:9001` |

Vite proxies `/api` requests from the frontend to `http://backend:8000`.

## Accessing the RustFS Console

1. Open http://localhost:9001 in your browser.
2. Sign in with `RUSTFS_ACCESS_KEY` and `RUSTFS_SECRET_KEY` from `.env`.
3. Create the initial private bucket `farmbridge-media`.

See [infrastructure/rustfs/README.md](infrastructure/rustfs/README.md) for detailed RustFS configuration and AWS CLI instructions.

## Checking PostgreSQL / PostGIS Connectivity

```powershell
# Verify PostGIS extension and version
docker compose exec db psql -U farmbridge_user -d farmbridge -c "SELECT PostGIS_Full_Version();"

# Verify Django system check and GeoDjango GEOS library
docker compose exec backend python manage.py check
docker compose exec backend python -c "from django.contrib.gis.geos import Point; print(Point(83.9856, 28.2096, srid=4326).wkt)"

# Verify Django health endpoint
Invoke-RestMethod http://localhost:8000/api/health/
```

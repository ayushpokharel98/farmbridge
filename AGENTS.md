# FarmBridge — Project Memory, Domain Rules & Engineering Guardrails

## 1. Core Product Identity & Mission

**FarmBridge** connects farmers directly with businesses that need agricultural produce—wholesalers, retailers, restaurants, hotels, cooperatives, and food businesses—as well as individual buyers.

- **Launch market:** Pokhara (Gandaki Province), Nepal.
- **Goal:** Make the agricultural supply chain simpler, more transparent, and more reliable by bridging producers and buyers in one trusted marketplace.
- **One-line summary:** FarmBridge bridges the gap between farmers and businesses, making it easier to buy, sell, and connect through a more accessible and transparent agricultural marketplace.

## 2. Locked Domain Architecture & Marketplace Invariants

### Identity & Participation
- **Identity (`apps.users`):** `CustomUser` is strictly email-only (UUIDv4 PK, no username, no hardcoded business roles). `is_email_verified` is derived from `django-allauth`'s `EmailAddress` table—never add a redundant `is_verified` column. `Profile` is a separate 1-to-1 personal profile (`country="NP"`, `timezone="Asia/Kathmandu"`, `preferred_language` `en`/`ne`, optional Nepal provinces/district/municipality, `PhoneNumberField` region `NP`).
- **Selling requires a Farm / Producer Workspace:** Unified workspace model where a solo farmer has a simple 1-person Farm profile by default, and cooperatives/larger farms can optionally invite team members with roles.
- **Buying requires either a Business Buyer Workspace or an Individual Buyer Profile:** Businesses (hotels, restaurants, wholesalers, retailers) can optionally invite team members with roles; individuals create a lightweight Individual Buyer profile before placing orders.
- **Multi-role users:** A single user can own or belong to multiple workspaces and participate as both producer and buyer. Do not make roles mutually exclusive.

### Produce Catalog & Listings
- **Ready / harvested stock only** in v1. Do **not** build pre-harvest/upcoming-harvest listings or a public buyer RFQ/demand board unless explicitly requested later.
- **Taxonomy:** Curated `Category` + `Crop` dictionary with bilingual English & Nepali names (e.g., `"Tomato / गोलभेडा"`) plus a custom variety/title on each listing.
- **Pricing & units:** Prices in **NPR** with an `is_negotiable` toggle and minimum order quantity (**MOQ**). Support Nepal agricultural units (`kg`, `quintal`, `ton`, `crate`, `bora`, `mutha`, `dozen`, `liter`, `piece`), harvest date, and multiple sanitized photos stored in private RustFS.

### Orders, Negotiation & Settlement
- **Multi-item per-farm orders:** One `Order` belongs to one Farm Workspace and can contain one or more `OrderItem`s from that farm's listings.
- **Negotiation:** Buyers place direct orders; farmers can **accept**, **reject**, or send **counter-offers** on item prices/quantities.
- **Inventory integrity:** Accepting an order **atomically decrements** listing available stock inside `transaction.atomic()` using `select_for_update()` to prevent overselling. Restore stock on eligible pre-fulfillment cancellation.
- **Settlement & fulfillment:** Offline / direct settlement in v1 (COD, bank transfer, direct QR/wallet) with explicit in-app order, payment, and fulfillment tracking (`buyer_pickup` or `seller_delivery`). Keep the payment schema cleanly decoupled/extensible for future eSewa/Khalti integration. Third-party Transporter accounts are deferred to a later phase.

### Real-Time Chat & Notifications
- **Technology:** Django Channels + Redis WebSockets.
- **Scope:** **Strictly User-to-User** 1-to-1 conversations (one business representative communicates with the farmer; also supports individual-buyer ↔ farmer), optionally referencing a listing or order, with image attachments stored in private RustFS.
- Pair chat with real-time in-app notifications for messages, orders, offers, and status transitions.

### Geolocation (PostGIS)
- Use **PostGIS `PointField(srid=4326)`** with a **Leaflet / OpenStreetMap** pin picker alongside structured Nepal address fields (`province`, `district`, `municipality`, `ward`, `landmark`) for distance/radius discovery.

### Trust, Verification & Reviews
- **Low-friction onboarding:** Verified-email users can create Farm/Buyer profiles and trade immediately.
- **Verified badges:** Users may optionally upload verification documents (stored privately in RustFS) for admin-approved **"Verified Farm"** / **"Verified Business"** badges.
- **Reviews:** Mutual ratings and reviews are **strictly tied to completed orders** (one review per party per completed order).

## 3. UI Language & Phased Module Roadmap

- **Language:** Mobile-first English UI with bilingual crop names (`"Tomato / गोलभेडा"`) for now. Defer full Nepali UI translation until core modules are complete.
- **Build sequence:**
  1. Authentication & Account Management *(done)*
  2. Farm & Buyer Profiles / Workspaces + PostGIS pins *(done)*
  3. Produce Catalog & Ready-Stock Listings *(done)*
  4. Multi-Item Orders & Counter-Offer Negotiation
  5. Real-Time 1-to-1 Chat & Notifications (Django Channels + Redis)
  6. Completed-Order Reviews & Dashboards

## 4. Technical & Security Guardrails

- **Backend runtime:** Always run Django commands, migrations, checks, and tests inside Docker (`docker compose exec -T backend ...`, **Python 3.15 + Django 6.1**). Do **not** run them against the host `backend/.venv` (which is Python 3.14 / Django 5.2).
- **Backend layering:** Keep apps modular under `backend/apps/`:
  - `models/` — entities & DB constraints
  - `selectors/` — reusable read queries (`select_related` / `prefetch_related`)
  - `services/` — transactional business workflows (`transaction.atomic()`, `select_for_update()`, `transaction.on_commit()`)
  - `api/` — thin DRF serializers, views, and URLs
  - `tasks.py` — Celery async tasks (retries with backoff/jitter, idempotency, masked logs—never log secrets, tokens, or message bodies)
  - Avoid business logic in views, serializers, or Django signals.
- **Settings organization:** Preserve `config/settings/{base,development,production,test}.py` (never collapse into a single settings file). Production settings must fail closed.
- **`django-allauth` Headless RS256 JWT rules:**
  - App client only (`/api/auth/app/v1/...`), stateless 5-min access token in memory, 7-day rotating refresh token, DB-backed `allauth.usersessions` revocation on logout/password reset/change.
  - Keep `cryptography` and `jwt` submodules pre-imported in `config/settings/base.py` and `AuthenticationConfig.ready()` to avoid `allauth==65.23.4`'s `LazyModule` `AttributeError` on `cryptography.hazmat.primitives.serialization`.
  - Treat unauthenticated HTTP `401` `AuthenticationResponse` payloads (with no `errors` array) as valid transitions on `POST /auth/email/verify`, `POST /auth/password/reset`, and `DELETE /auth/session`. Invalid/expired inputs return HTTP `400` with `errors`.
- **RustFS private media storage:** Store only object keys in PostgreSQL (never binary blobs or raw public URLs). Validate actual file bytes with Pillow, check size/dimensions, transpose EXIF, re-encode cleanly to strip metadata, serve via short-lived presigned GET URLs, and delete replaced/orphaned objects asynchronously on `transaction.on_commit()`.
- **Frontend conventions:**
  - React 19 (React Compiler enabled), TypeScript, Vite, Tailwind CSS v4.
  - Use semantic design tokens from `frontend/src/styles/tokens.css` (`bg-background`, `bg-card`, `text-foreground`, `bg-primary`, `border-border`, etc.)—never hardcode palette colors.
  - TanStack Query for all server state (no monolithic auth/data contexts).
  - React Hook Form + Zod (`useWatch({ control, name })` instead of `watch()` for React Compiler compatibility).
  - Centralized HTTP client & error normalization (`src/lib/http/`).
  - Keep `npm --prefix frontend run test`, `npm --prefix frontend run lint` (0 errors, 0 warnings), and `npm --prefix frontend run build` passing.

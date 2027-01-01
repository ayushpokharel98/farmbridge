# Produce Catalog & Ready-Stock Listings (Phase 3)

FarmBridge Phase 3 adds the bilingual Pokhara/Nepal produce taxonomy, harvested ready-stock listings, private RustFS multi-photo management, and public `/marketplace` discovery powered by PostGIS spatial filtering.

## 1. Domain Model (`backend/apps/catalog/models/`)

- **`Category` & `Crop`:** Curated dictionary with bilingual names (`name_en`, `name_ne`, e.g., `"Tomato / गोलभेडा"`), `default_unit`, and an `is_other` catch-all flag per category requiring a custom `variety_title`. Managed in Django Admin.
- **`ProduceListing`:** Attached to a `FarmWorkspace` (`CASCADE`) and `Crop` (`PROTECT`).
  - **Units (`ProduceUnit`):** `kg`, `quintal`, `ton`, `crate`, `bora`, `mutha`, `dozen`, `liter`, `piece`.
  - **Discrete vs. continuous quantities:** `crate`, `bora`, `mutha`, `dozen`, and `piece` enforce whole numbers; `kg`, `quintal`, `ton`, and `liter` allow up to 2 decimal places.
  - **Ready-stock only:** `harvest_date` is required and cannot be in the future.
  - **Pricing & MOQ:** NPR `price_per_unit > 0`, `available_quantity >= 0`, `min_order_quantity > 0`, with a PostgreSQL `CheckConstraint` guaranteeing `available_quantity > 0` and `min_order_quantity <= available_quantity` whenever `status == "active"`.
  - **Status lifecycle:** `draft`, `active`, `paused`, `sold_out`, `archived`. Reducing stock to `0` on an active listing automatically transitions it to `sold_out`. Only `draft` listings may be hard-deleted (published listings must be archived so future Phase 4 orders keep valid references).
  - **Location inheritance:** Listings inherit their `FarmWorkspace`'s PostGIS `location` and `show_exact_location` toggle (coordinates round to 2 decimals / ~1 km when exact location is hidden).
- **`ListingPhoto`:** Up to 5 photos per listing (`JPEG`, `PNG`, `WebP`, max 5 MiB each), sanitized with Pillow (EXIF stripped), stored in private RustFS under `catalog/listings/<listing_id>/<uuid>.<ext>`, served via short-lived presigned GET URLs, with a partial unique constraint enforcing at most one `is_primary=True` photo per listing.

## 2. Seeding the Taxonomy

Run the idempotent seed command inside Docker:

```powershell
docker compose exec -T backend python manage.py seed_catalog
```

Seeds **8 categories** and **60+ bilingual Pokhara/Nepal crops**, including one `Other` catch-all crop inside each category. Running it multiple times updates existing rows in place without creating duplicates.

## 3. API Endpoints (`/api/catalog/`)

### Public (`AllowAny`)
- `GET /api/catalog/categories/` — Active categories with nested active bilingual crops.
- `GET /api/catalog/crops/?q=&category=` — Searchable flat list (supports English & Nepali Devanagari queries).
- `GET /api/catalog/listings/` — Paginated public marketplace discovery across `active` listings from active farms. Supports `q`, `category`, `crop`, `farm`, `province`, `district`, `unit`, `quality_grade`, `min_price`, `max_price`, `is_negotiable`, `is_organic`, `verified`, `harvested_within_days`, `lat`, `lng`, `radius_km`, and `ordering` (`newest`, `distance`, `price_asc`, `price_desc`, `freshest`, `stock_desc`).
- `GET /api/catalog/listings/<uuid:listing_id>/` — Public detail view (returns `active` and `sold_out` listings; hides `draft`/`paused`/`archived`).

### Farm-Scoped Management (`IsAuthenticatedAndEmailVerified`)
- `GET, POST /api/catalog/farms/<uuid:farm_id>/listings/` — Farm members can list; `owner` and `manager` can create.
- `GET, PATCH, DELETE /api/catalog/farms/<uuid:farm_id>/listings/<uuid:listing_id>/` — Farm members can read; `owner` and `manager` can update (details, stock, status) and delete drafts.
- `POST /api/catalog/farms/<uuid:farm_id>/listings/<uuid:listing_id>/photos/` — Upload sanitized photo (`multipart/form-data`).
- `PATCH /api/catalog/farms/<uuid:farm_id>/listings/<uuid:listing_id>/photos/reorder/` — Reorder photos (`ordered_ids`) and/or switch `primary_photo_id`.
- `DELETE /api/catalog/farms/<uuid:farm_id>/listings/<uuid:listing_id>/photos/<uuid:photo_id>/` — Delete photo, promote next primary if needed, and queue async RustFS deletion on `transaction.on_commit()`.

## 4. Frontend (`frontend/src/features/catalog/`)

- **Public `/marketplace`:** Category chips, English/Nepali search, crop selector, PostGIS radius filter (uses saved buyer pin, browser geolocation, or Pokhara center), verified/organic/negotiable filters, sorting, and List / Leaflet Map toggle.
- **Public `/marketplace/:id`:** Photo gallery, bilingual taxonomy, NPR pricing, MOQ/stock, harvest freshness, farm summary + read-only map, callable phone & storefront link, plus disabled Phase 4 (Order & Negotiate) and Phase 5 (Message Farmer) slots.
- **Farm Storefront (`/farms/:slug`):** Displays live active listings from that farm.
- **Farmer Management:** `Produce Listings` tab inside `/workspaces/farms/:id`, plus `/workspaces/farms/:id/listings/new` and `/workspaces/farms/:id/listings/:listingId` with `ListingPhotoManager`.

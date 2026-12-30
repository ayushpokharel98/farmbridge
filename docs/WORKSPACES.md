# FarmBridge Workspaces, Participation & PostGIS Architecture

Phase 2 introduces multi-role agricultural participation—separating producer workspaces, business buyer workspaces, and individual buyer profiles from `CustomUser` authentication.

## 1. Domain Models (`backend/apps/workspaces/models/`)

| Model | Purpose | Key Constraints |
| --- | --- | --- |
| `FarmWorkspace` | Public producer storefront & seller identity for ready-stock listings | Required Nepal address + PostGIS `PointField(srid=4326, geography=True)`; `show_exact_location` toggle (rounds public coords to ~1 km when `False`) |
| `BusinessBuyerWorkspace` | Private B2B buyer workspace (hotel, restaurant, wholesaler, retailer, cooperative, food processor) | Required Nepal address + PostGIS `PointField`; strictly private to members |
| `IndividualBuyerProfile` | Lightweight 1-to-1 buyer profile for personal orders | `OneToOneField(CustomUser)`; required Nepal address + PostGIS `PointField`; owner-only |
| `FarmMembership` / `BusinessMembership` | Team roles (`owner`, `manager`, `member`) | Partial unique constraints enforce **max 1 owned Farm** and **max 1 owned Business** per user, and **1 owner per workspace**, while allowing **unlimited memberships by invite** |
| `WorkspaceInvitation` | 7-day email invitation | Stores SHA-256 `token_hash` only; XOR `CheckConstraint` (`farm_workspace` XOR `business_workspace`); partial unique pending invite per `(workspace, lower(email))` |
| `VerificationDocument` | Image-only verification upload (`JPEG`, `PNG`, `WebP`) | Max 10 MiB, max 3 pending/approved images per workspace, EXIF-stripped, stored privately in RustFS; XOR `CheckConstraint` |

## 2. Location & Privacy Rules

- PostGIS points always store `(longitude, latitude)` (`Point(lng, lat, srid=4326)`) using `geography=True` and a GIST spatial index so `Distance("location", origin)` and `location__dwithin=(origin, D(km=radius_km))` calculate spherical distance accurately.
- Default map center in the React UI is **Pokhara** (`28.2096, 83.9856`).
- Public farm listings (`/api/workspaces/farms/` and `/api/workspaces/farms/<slug>/`) work without authentication. When `show_exact_location=False`, public serializers round `latitude`/`longitude` to 2 decimal places (~1 km) and return `is_approximate_location: true`.
- Verification documents, team members, invitations, Business Buyer workspaces, and Individual Buyer profiles are never publicly exposed.

## 3. Team Invitations & Role Hierarchy

- **Owners** can edit workspace details/media, invite/revoke `manager` or `member`, update member roles, remove `manager`/`member`, and upload/delete verification docs.
- **Managers** can edit workspace details/media, invite/revoke/remove `member`, and upload/delete verification docs.
- **Members** have read-only management access and can leave voluntarily.
- **Last-owner protection**: the sole `owner` cannot be demoted, removed, or leave.
- Accepting an invitation requires a verified email matching `invitation.email`. Both email-link tokens (`/invitations/<token>/accept/`) and in-app banner IDs (`/invitations/id/<uuid>/accept/`) are supported.

## 4. Verification Badge Workflow (Django Admin)

1. Owner or manager uploads 1–3 **images only** (PDFs are rejected) under the Verification tab; status moves to `pending`.
2. Staff opens Django Admin → **Farm Workspaces** or **Business Buyer Workspaces**, clicks the 5-minute presigned preview link on each document, and runs **Approve selected verifications** or **Reject selected verifications with reason**.
3. Both actions update document statuses atomically and queue branded Celery emails (`verification_approved` / `verification_rejected`) on `transaction.on_commit()`.

## 5. API Overview (`/api/workspaces/`)

- **Public:** `GET /farms/`, `GET /farms/<slug>/`, `GET /invitations/<token>/`
- **Authenticated verified:** `GET /me/`, `POST /farms/`, `GET/PATCH /farms/<id>/manage/`, `PATCH/DELETE /farms/<id>/logo|cover/`, `members/`, `members/<mid>/`, `leave/`, `invitations/`, `invitations/<iid>/`, `verification-documents/`, `verification-documents/<did>/` (same management routes under `/businesses/` minus `cover/`), `GET/PUT/PATCH /individual-buyer/`, `POST /invitations/<token>|id/<uuid>/accept|decline/`.

## 6. Frontend Routes

- `/` → `/workspaces` (authenticated) or `/farms` (guest)
- `/farms` & `/farms/:slug` — public Pokhara directory (list + Leaflet/OSM map) and storefront
- `/workspaces` — post-login multi-role participation hub + pending invites banner
- `/workspaces/farms/new`, `/workspaces/farms/:id`
- `/workspaces/businesses/new`, `/workspaces/businesses/:id`
- `/workspaces/individual-buyer`
- `/invitations/:token`

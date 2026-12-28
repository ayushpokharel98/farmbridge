# FarmBridge Authentication & Account Management Architecture

This document explains how identity, authentication, session security, asynchronous emails, rate limiting, and profile media work in FarmBridge.

## 1. Design Principles

FarmBridge separates concerns cleanly so future B2B marketplace modules (farms, suppliers, buyers, transporters, organizations, cooperatives, and staff tooling) can depend on identity without schema rewrites or circular imports:

| Concern | Owner | Notes |
| --- | --- | --- |
| Authentication identity | `apps.users.models.CustomUser` | Email-only, UUIDv4 PK, `account_status`, no business roles |
| Email verification state | `allauth.account.models.EmailAddress` | Single source of truth (no redundant `is_verified` column) |
| Personal profile | `apps.users.models.Profile` | One-to-one with `CustomUser`; Nepal-ready location & preferences |
| Future business/org roles | Future domain apps | Separate tables referencing `AUTH_USER_MODEL` |
| Auth flows & tokens | `django-allauth[headless]` | App client, RS256 JWTs, rotating refresh tokens, `usersessions` |
| Business workflows | `services/` modules | Transactional operations (`transaction.atomic`, `on_commit`) |
| Read queries | `selectors/` modules | Reusable ORM lookups (`select_related` / `prefetch_related`) |

## 2. django-allauth Headless (App Client + RS256 JWT)

- Mounted at `/api/auth/` (`HEADLESS_ONLY = True`, `HEADLESS_CLIENTS = ("app",)`).
- Uses allauth's built-in `JWTTokenStrategy` with **RS256** asymmetric signing (`HEADLESS_JWT_PRIVATE_KEY` env var or `HEADLESS_JWT_PRIVATE_KEY_PATH` -> `secrets/private_key.pem`).
- **Access tokens**: 5-minute TTL (`300s`), validated statelessly (`HEADLESS_JWT_STATEFUL_VALIDATION_ENABLED = False`), kept **in memory only** on the frontend.
- **Refresh tokens**: 7-day TTL (`604800s`), **rotated on every refresh** (`HEADLESS_JWT_ROTATE_REFRESH_TOKEN = True`). Stored in `localStorage` when "Keep me signed in" is checked, otherwise `sessionStorage`.
- **Session backing & revocation**: `allauth.usersessions` tracks database-backed sessions (`SESSION_ENGINE = "django.contrib.sessions.backends.db"`). Logout, password reset, and password change immediately delete backing sessions so associated refresh tokens cannot be exchanged again.
- **DRF integration**: `DEFAULT_AUTHENTICATION_CLASSES` uses `allauth.headless.contrib.rest_framework.authentication.JWTTokenAuthentication`; `DEFAULT_PERMISSION_CLASSES` uses `IsAuthenticatedAndEmailVerified` (enforcing `is_active`, `account_status == "active"`, and a verified `EmailAddress`).
- **Reauthentication**: `ACCOUNT_REAUTHENTICATION_REQUIRED = True` (`ACCOUNT_REAUTHENTICATION_TIMEOUT = 300s`) protects sensitive email-management changes; the frontend handles 401 reauth flows with `ReauthenticateModal`.

## 3. CustomUser & Profile Lifecycle

- `CustomUser` extends `AbstractUser` with `username = None`, `USERNAME_FIELD = "email"`, UUIDv4 PK, `first_name`, `last_name`, `account_status` (`active`, `suspended`, `deactivated`), `created_at`, and `updated_at`.
- Emails are stripped and lowercased in `CustomUserManager.normalize_email`, `CustomUser.save`, and `FarmBridgeAccountAdapter.clean_email`, and enforced at the PostgreSQL level via `UniqueConstraint(Lower("email"), name="unique_customuser_email_ci")`.
- `is_email_verified` is a **derived property** reading from allauth's `EmailAddress` table (never stored redundantly on `CustomUser`).
- `Profile` is created atomically alongside `CustomUser` inside `FarmBridgeAccountAdapter.save_user()` via `ensure_profile(user)` (and inside `CustomUserManager.create_superuser()`). Signals are **not** used for profile creation.
- **Nepal defaults**: `country="NP"`, `timezone="Asia/Kathmandu"`, `preferred_language` (`en` / `ne`), optional `province` (`NepalProvince` 7-province choices), `district`, `municipality`, and `PhoneNumberField` (`PHONENUMBER_DEFAULT_REGION = "NP"`).

## 4. Verification & Password Recovery

- `ACCOUNT_EMAIL_VERIFICATION = "mandatory"`, `ACCOUNT_EMAIL_CONFIRMATION_HMAC = False` (database-backed `EmailConfirmation` rows), link-based verification and password reset (`ACCOUNT_EMAIL_VERIFICATION_BY_CODE_ENABLED = False`, `ACCOUNT_PASSWORD_RESET_BY_CODE_ENABLED = False`).
- `ACCOUNT_PREVENT_ENUMERATION = True` prevents revealing whether an email exists on signup or password reset requests.
- `POST /api/users/auth/resend-verification/` is a thin, enumeration-safe DRF endpoint that deletes prior unconfirmed `EmailConfirmation` rows for that address inside `transaction.atomic()` before creating and sending a new confirmation link — ensuring old links are immediately invalidated.
- Password reset links expire after `PASSWORD_RESET_TIMEOUT = 1800` seconds (30 minutes). Completing a password reset triggers `handle_password_reset`, revoking **all** active sessions (and refresh tokens) for that user.
- Completing a password change triggers `handle_password_changed`, revoking all **other** active sessions (resolving the current session key from `request.session` or `TOKEN_STRATEGY.get_session_token(request)`). Note: Django's `update_session_auth_hash()` rotates the session key, and the Axios client automatically captures the rotated `meta.session_token`.

## 5. Asynchronous Email Delivery

- `FarmBridgeAccountAdapter.send_mail()` renders FarmBridge branded HTML + plain-text templates from `backend/templates/account/email/` and dispatches `apps.notifications.tasks.send_transactional_email_task` **only after the surrounding DB transaction commits** via `transaction.on_commit()`.
- The Celery task uses:
  - Exponential backoff with jitter (`retry_backoff=True`, `retry_backoff_max=600`, `retry_jitter=True`, `max_retries=5`)
  - Redis idempotency cache key `email:sent:{idempotency_key}` (24h TTL) to avoid duplicate sends during retries
  - Masked email logging (`a***@example.com`) — **never logs bodies, verification/reset links, or tokens**
- Development defaults to Django's console email backend whenever SMTP credentials are empty.

## 6. Redis Caching & Rate Limiting

Redis serves three isolated DBs:
- `db 0`: Celery broker (`CELERY_BROKER_URL`)
- `db 1`: Celery result backend (`CELERY_RESULT_BACKEND`)
- `db 2`: Django cache & rate limits (`REDIS_CACHE_URL`)

Rate limits are configured via environment variables for both:
- `ACCOUNT_RATE_LIMITS` (allauth): `signup`, `login`, `login_failed`, `confirm_email`, `reset_password`, `reset_password_from_key`, `manage_email`, `change_password`, `reauthenticate`
- DRF throttles (`apps.authentication.throttles`): `resend_verification_ip`, `resend_verification_email` (SHA-256 of normalized email), `avatar_upload`, `profile_update`

Client IP extraction (`apps.common.ip.get_client_ip`) ignores `X-Forwarded-For` unless `DJANGO_TRUST_PROXY=True`, and then selects the rightmost untrusted hop using `TRUSTED_PROXY_COUNT` so attacker-prepended headers cannot spoof rate limits.

## 7. Profile Picture Pipeline (RustFS)

- `Profile.avatar_key` stores only the object key (`users/{user_id}/avatars/{uuid}.{ext}`), never binary data in PostgreSQL.
- `apps.common.image_validation.validate_and_sanitize_image()`:
  - Enforces max size (5 MiB), allowed formats via actual Pillow decoding (`JPEG`, `PNG`, `WEBP`), and dimension bounds (`64×64` to `4096×4096`).
  - Runs `ImageOps.exif_transpose()` and re-encodes to a fresh buffer, stripping EXIF/GPS metadata and trailing payloads.
- Uploads use internal `RUSTFS_S3_ENDPOINT` (`http://rustfs:9000`); presigned GET URLs use browser-reachable `RUSTFS_PUBLIC_ENDPOINT` (`http://localhost:9000`, 5-minute TTL).
- Replaced/removed keys are deleted asynchronously via `delete_storage_object_task` after `transaction.on_commit()`. If a DB save fails after upload, the newly uploaded key is cleaned up immediately.

## 8. Frontend Architecture

- **State**: TanStack Query owns all server state (`authKeys.session`, `authKeys.emails`, `profileKeys.me`). No monolithic AuthContext.
- **Forms**: React Hook Form (`useWatch` for React Compiler compatibility) + Zod + `@hookform/resolvers`.
- **HTTP client** (`frontend/src/lib/http/client.ts`):
  - Attaches `Authorization: Bearer <accessToken>` and `X-Session-Token` (on `/auth/app/v1/*`).
  - Captures rotated `meta.access_token`, `meta.refresh_token`, and `meta.session_token`.
  - Runs single-flight refresh on `401` (explicitly skipping allauth pending flows such as `verify_email` and authenticated `reauthenticate`).
  - Normalizes allauth errors, DRF errors, 429 `Retry-After`, and reauthentication flags into `ApiError`.

## 9. Production Deployment Checklist

1. Run with `DJANGO_SETTINGS_MODULE=config.settings.production` (enforces startup validation and fails closed).
2. Set a strong random `DJANGO_SECRET_KEY` (50+ characters).
3. Supply `HEADLESS_JWT_PRIVATE_KEY` via your secret manager (or mount a `0600` PEM at `HEADLESS_JWT_PRIVATE_KEY_PATH`). Rotate keys carefully (invalidates existing access tokens).
4. Set explicit `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, and an `https://` `FRONTEND_URL` (no wildcards).
5. Configure TLS termination at your reverse proxy and set `DJANGO_TRUST_PROXY=True` + exact `TRUSTED_PROXY_COUNT`.
6. Configure production SMTP credentials (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`).
7. Point `RUSTFS_PUBLIC_ENDPOINT` at your HTTPS S3/CDN endpoint and keep buckets private.
8. Run dedicated Celery worker processes alongside Django and monitor Redis persistence and PostgreSQL backups.
9. Run `python manage.py check --deploy --settings=config.settings.production` in CI/CD before each deploy.
10. Set up a scheduled cleanup job (e.g., `clearsessions` and expired `EmailConfirmation` pruning) in production.

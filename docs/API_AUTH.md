# FarmBridge Authentication & Profile API Reference

Base prefix: `/api` (proxied from Vite dev server at `http://localhost:5173/api` to `http://backend:8000/api`).

In development (`DEBUG=True`), django-allauth also serves the live OpenAPI specification at `/api/auth/_allauth`.

## Headers

| Header | Used On | Description |
| --- | --- | --- |
| `Authorization: Bearer <access_token>` | Protected DRF & allauth endpoints | RS256 JWT (5-minute TTL) |
| `X-Session-Token: <session_token>` | `/api/auth/app/v1/*` | Multi-step flows (pending verification, post-password-change reauthentication) |
| `X-Email-Verification-Key: <key>` | `GET /api/auth/app/v1/auth/email/verify` | Validates verification key before confirmation |
| `X-Password-Reset-Key: <key>` | `GET /api/auth/app/v1/auth/password/reset` | Validates reset key before rendering reset form |

## django-allauth Headless Endpoints (`/api/auth/app/v1`)

| Method | Path | Purpose | Notes |
| --- | --- | --- | --- |
| `GET` | `/config` | Client configuration | Returns enabled login methods and settings |
| `POST` | `/auth/signup` | Register account | Body: `{ first_name, last_name, email, password }`; returns `401` with `verify_email` pending flow |
| `POST` | `/auth/login` | Sign in | Body: `{ email, password }`; returns `meta.access_token`, `meta.refresh_token`, `data.user` |
| `GET` | `/auth/session` | Current session | Returns `data.user` or `401` |
| `DELETE` | `/auth/session` | Sign out | Deletes backing session and invalidates refresh token |
| `POST` | `/tokens/refresh` | Rotate tokens | Body: `{ refresh_token }`; returns new `access_token` and rotated `refresh_token` |
| `GET` | `/auth/email/verify` | Inspect verification key | Key via `X-Email-Verification-Key` header |
| `POST` | `/auth/email/verify` | Confirm email | Body: `{ key }`; marks `EmailAddress.verified = True` |
| `POST` | `/auth/password/request` | Forgot password | Body: `{ email }`; enumeration-safe generic `200` |
| `GET` | `/auth/password/reset` | Inspect reset key | Key via `X-Password-Reset-Key` header |
| `POST` | `/auth/password/reset` | Confirm password reset | Body: `{ key, password }`; revokes all user sessions |
| `POST` | `/auth/reauthenticate` | Step-up password check | Body: `{ password }`; required before sensitive email changes |
| `POST` | `/account/password/change` | Change password | Body: `{ current_password, new_password }`; revokes other sessions and rotates `meta.session_token` |
| `GET` | `/account/email` | List email addresses | Returns `primary` and `verified` flags |
| `POST` | `/account/email` | Add secondary email | Requires recent reauthentication |
| `PUT` | `/account/email` | Resend verification for address | Body: `{ email }` |
| `PATCH` | `/account/email` | Mark verified email primary | Body: `{ email, primary: true }` |
| `DELETE` | `/account/email` | Remove non-primary email | Body: `{ email }` |

## FarmBridge User & Profile Endpoints (`/api/users`)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/resend-verification/` | Public | Body: `{ email }`; supersedes previous unconfirmed link; always returns generic `200` |
| `GET` | `/me/` | Verified JWT | Returns `CustomUser` fields, derived `is_email_verified`, and nested `profile` (including signed `avatar_url`) |
| `PATCH` | `/me/` | Verified JWT | Partial update of `first_name`, `last_name`, and mutable profile fields (ignores `email`, `account_status`, staff flags, `avatar_key`) |
| `PATCH` | `/me/avatar/` | Verified JWT | Multipart upload (`avatar` file field); validates/sanitizes image (JPEG/PNG/WebP, max 5 MiB, 64–4096px) and stores in RustFS |
| `DELETE` | `/me/avatar/` | Verified JWT | Detaches avatar and schedules async RustFS deletion |

## Error Formats

- **django-allauth**: `{ "status": 400, "errors": [{ "message": "...", "code": "...", "param": "field" }] }`
- **Pending flow (`401`)**: `{ "status": 401, "data": { "flows": [{ "id": "verify_email", "is_pending": true }] }, "meta": { "is_authenticated": false } }`
- **Reauthentication required (`401`)**: `{ "status": 401, "data": { "flows": [{ "id": "reauthenticate" }] }, "meta": { "is_authenticated": true } }`
- **DRF**: `{ "detail": "..." }` or `{ "field": ["..."] }`
- **Rate limit (`429`)**: Returned with `Retry-After` header when configured limits are exceeded.

## Default Rate Limits (Configurable via `.env`)

| Action / Scope | Default | Env Variable |
| --- | --- | --- |
| Signup | `5/h/ip` | `ALLAUTH_RATE_LIMIT_SIGNUP` |
| Login | `10/m/ip` | `ALLAUTH_RATE_LIMIT_LOGIN` |
| Failed login | `5/5m/key` | `ALLAUTH_RATE_LIMIT_LOGIN_FAILED` |
| Confirm email | `3/15m/key` | `ALLAUTH_RATE_LIMIT_CONFIRM_EMAIL` |
| Reset password request | `5/h/ip` | `ALLAUTH_RATE_LIMIT_RESET_PASSWORD` |
| Reset password key | `10/15m/ip` | `ALLAUTH_RATE_LIMIT_RESET_PASSWORD_KEY` |
| Manage email | `10/h/user` | `ALLAUTH_RATE_LIMIT_MANAGE_EMAIL` |
| Change password | `5/h/user` | `ALLAUTH_RATE_LIMIT_CHANGE_PASSWORD` |
| Reauthenticate | `5/5m/user` | `ALLAUTH_RATE_LIMIT_REAUTHENTICATE` |
| Resend verification (IP) | `10/hour` | `THROTTLE_RESEND_VERIFICATION_IP` |
| Resend verification (Email) | `3/hour` | `THROTTLE_RESEND_VERIFICATION_EMAIL` |
| Avatar upload | `10/hour` | `THROTTLE_AVATAR_UPLOAD` |
| Profile update | `60/hour` | `THROTTLE_PROFILE_UPDATE` |

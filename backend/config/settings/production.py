"""Production settings for the FarmBridge project.

Fails closed on startup if required security configuration is missing or weak.
"""

from __future__ import annotations

import os

from cryptography.hazmat.primitives import serialization
from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F401, F403
from .base import (
    ALLOWED_HOSTS,
    CORS_ALLOWED_ORIGINS,
    CSRF_TRUSTED_ORIGINS,
    DJANGO_TRUST_PROXY,
    FRONTEND_URL,
    HEADLESS_JWT_PRIVATE_KEY,
    SECRET_KEY,
    env_bool,
)

DEBUG = False
HEADLESS_SERVE_SPECIFICATION = False

# -----------------------------------------------------------------------------
# Startup Security Validation
# -----------------------------------------------------------------------------

if SECRET_KEY.startswith("django-insecure-") or SECRET_KEY.startswith("dev-only") or len(SECRET_KEY) < 32:
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY in production must be a strong random value (at least 32 characters)."
    )

if not HEADLESS_JWT_PRIVATE_KEY:
    raise ImproperlyConfigured(
        "HEADLESS_JWT_PRIVATE_KEY (or HEADLESS_JWT_PRIVATE_KEY_PATH) must be set in production."
    )

try:
    serialization.load_pem_private_key(
        HEADLESS_JWT_PRIVATE_KEY.encode("utf-8"),
        password=None,
    )
except Exception as exc:
    raise ImproperlyConfigured(
        "HEADLESS_JWT_PRIVATE_KEY must be a valid unencrypted PEM-encoded RSA private key."
    ) from exc

if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS:
    raise ImproperlyConfigured(
        "DJANGO_ALLOWED_HOSTS must be explicitly set in production and must not contain '*'."
    )

if not CORS_ALLOWED_ORIGINS or "*" in CORS_ALLOWED_ORIGINS:
    raise ImproperlyConfigured(
        "CORS_ALLOWED_ORIGINS must be explicitly set in production and must not contain '*'."
    )

if not CSRF_TRUSTED_ORIGINS:
    raise ImproperlyConfigured(
        "CSRF_TRUSTED_ORIGINS must be explicitly set in production."
    )

if not FRONTEND_URL or not FRONTEND_URL.startswith("https://"):
    raise ImproperlyConfigured(
        "FRONTEND_URL must be configured with an https:// origin in production."
    )

if not os.environ.get("EMAIL_BACKEND") and not (
    os.environ.get("EMAIL_HOST_USER") and os.environ.get("EMAIL_HOST_PASSWORD")
):
    raise ImproperlyConfigured(
        "Production requires SMTP credentials (EMAIL_HOST_USER/EMAIL_HOST_PASSWORD) "
        "or an explicit EMAIL_BACKEND."
    )

# -----------------------------------------------------------------------------
# Transport, Cookie & Proxy Security
# -----------------------------------------------------------------------------

SECURE_SSL_REDIRECT = env_bool("DJANGO_SECURE_SSL_REDIRECT", default=True)
SECURE_HSTS_SECONDS = int(os.environ.get("DJANGO_SECURE_HSTS_SECONDS", "31536000"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS", default=True)
SECURE_HSTS_PRELOAD = env_bool("DJANGO_SECURE_HSTS_PRELOAD", default=True)
SECURE_REDIRECT_EXEMPT = [r"^api/health/?$"]

SESSION_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SECURE = True

if DJANGO_TRUST_PROXY:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    USE_X_FORWARDED_HOST = True

REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
}

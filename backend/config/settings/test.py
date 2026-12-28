"""Isolated test settings for the FarmBridge project."""

from __future__ import annotations

import os

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

os.environ.setdefault("DJANGO_SECRET_KEY", "test-secret-key-not-for-production-use-0123456789")

from .base import *  # noqa: E402, F401, F403

DEBUG = False

# Generate an ephemeral RS256 key in memory so tests never depend on disk secrets.
_ephemeral_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
HEADLESS_JWT_PRIVATE_KEY = _ephemeral_key.private_bytes(
    encoding=serialization.Encoding.PEM,
    format=serialization.PrivateFormat.PKCS8,
    encryption_algorithm=serialization.NoEncryption(),
).decode("utf-8")

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "farmbridge-test-cache",
    }
}

EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
DEFAULT_FROM_EMAIL = "FarmBridge <noreply@test.farmbridge.local>"
FRONTEND_URL = "http://testserver"

HEADLESS_FRONTEND_URLS = {
    "account_confirm_email": "http://testserver/verify-email/{key}",
    "account_reset_password": "http://testserver/forgot-password",
    "account_reset_password_from_key": "http://testserver/reset-password/{key}",
    "account_signup": "http://testserver/signup",
}

CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_SSL_REDIRECT = False

"""Development settings for the FarmBridge project."""

from __future__ import annotations

import logging

from .base import *  # noqa: F401, F403
from .base import env_bool, env_list

logger = logging.getLogger(__name__)

DEBUG = env_bool("DJANGO_DEBUG", default=True)

HEADLESS_SERVE_SPECIFICATION = True

CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS",
    default=("http://localhost:5173", "http://127.0.0.1:5173"),
)
CSRF_TRUSTED_ORIGINS = env_list(
    "CSRF_TRUSTED_ORIGINS",
    default=("http://localhost:5173", "http://127.0.0.1:5173"),
)

SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_SSL_REDIRECT = False

if not HEADLESS_JWT_PRIVATE_KEY:  # noqa: F405
    logger.warning(
        "HEADLESS_JWT_PRIVATE_KEY is not configured. "
        "Run 'python backend/generate_key.py' to generate a local RS256 key."
    )

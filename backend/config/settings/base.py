"""Base Django settings for the FarmBridge project."""

from __future__ import annotations

import os
from pathlib import Path

# Pre-import submodules referenced by allauth.core.internal.deferred.LazyModule.
# Without this, PyJWT's partial cryptography imports expose hazmat.primitives
# without sibling submodules like serialization/ciphers, breaking RS256 login.
import cryptography.hazmat.backends  # noqa: F401
import cryptography.hazmat.primitives.asymmetric.rsa  # noqa: F401
import cryptography.hazmat.primitives.ciphers  # noqa: F401
import cryptography.hazmat.primitives.serialization  # noqa: F401
import cryptography.x509  # noqa: F401
import jwt  # noqa: F401
import jwt.algorithms  # noqa: F401
import jwt.exceptions  # noqa: F401
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent.parent


def env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: tuple[str, ...] = ()) -> list[str]:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return list(default)
    return [item.strip() for item in raw.split(",") if item.strip()]


def load_jwt_private_key() -> str:
    """Load the RS256 private key PEM from env var or configured file path."""
    inline_key = os.environ.get("HEADLESS_JWT_PRIVATE_KEY", "").strip()
    if inline_key:
        # Support single-line env values with literal "\n" escapes.
        return inline_key.replace("\\n", "\n")

    raw_path = os.environ.get(
        "HEADLESS_JWT_PRIVATE_KEY_PATH", "secrets/private_key.pem"
    ).strip()
    key_path = Path(raw_path)
    if not key_path.is_absolute():
        key_path = BASE_DIR / key_path

    if key_path.is_file():
        return key_path.read_text(encoding="utf-8")

    return ""


# -----------------------------------------------------------------------------
# Core Environment & Security Baseline
# -----------------------------------------------------------------------------

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "").strip()
if not SECRET_KEY:
    raise ImproperlyConfigured("DJANGO_SECRET_KEY environment variable must be set.")

DEBUG = env_bool("DJANGO_DEBUG", default=False)

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", default=("localhost", "127.0.0.1"))

DJANGO_TRUST_PROXY = env_bool("DJANGO_TRUST_PROXY", default=False)
TRUSTED_PROXY_COUNT = max(0, int(os.environ.get("TRUSTED_PROXY_COUNT", "1")))

FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173").rstrip("/")

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS")
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = [
    "accept",
    "accept-encoding",
    "authorization",
    "content-type",
    "dnt",
    "origin",
    "user-agent",
    "x-csrftoken",
    "x-email-verification-key",
    "x-password-reset-key",
    "x-requested-with",
    "x-session-token",
]

CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
CSRF_COOKIE_NAME = "csrftoken"
CSRF_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_ENGINE = "django.contrib.sessions.backends.db"

SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_REFERRER_POLICY = "same-origin"

# -----------------------------------------------------------------------------
# Applications & Middleware
# -----------------------------------------------------------------------------

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.gis",
    # Third-party
    "corsheaders",
    "rest_framework",
    "phonenumber_field",
    "allauth",
    "allauth.account",
    "allauth.headless",
    "allauth.usersessions",
    # FarmBridge apps
    "apps.common",
    "apps.notifications",
    "apps.users",
    "apps.authentication",
    "apps.workspaces",
    "apps.catalog",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "allauth.usersessions.middleware.UserSessionsMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# -----------------------------------------------------------------------------
# Database (PostgreSQL + PostGIS)
# -----------------------------------------------------------------------------

DATABASES = {
    "default": {
        "ENGINE": "django.contrib.gis.db.backends.postgis",
        "NAME": os.environ.get("POSTGRES_DB", "farmbridge"),
        "USER": os.environ.get("POSTGRES_USER", "farmbridge_user"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
        "HOST": os.environ.get("DB_HOST", "db"),
        "PORT": os.environ.get("DB_PORT", "5432"),
        "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
        "CONN_HEALTH_CHECKS": True,
        "OPTIONS": {
            "connect_timeout": int(os.environ.get("DB_CONNECT_TIMEOUT", "10")),
        },
    }
}

# -----------------------------------------------------------------------------
# Redis Cache & Celery
# -----------------------------------------------------------------------------

REDIS_CACHE_URL = os.environ.get("REDIS_CACHE_URL", "redis://redis:6379/2")

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": REDIS_CACHE_URL,
        "TIMEOUT": 300,
    },
}

CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://redis:6379/0")
CELERY_RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", "redis://redis:6379/1")
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_TASK_TIME_LIMIT = int(os.environ.get("CELERY_TASK_TIME_LIMIT", "300"))
CELERY_TASK_SOFT_TIME_LIMIT = int(os.environ.get("CELERY_TASK_SOFT_TIME_LIMIT", "240"))

# -----------------------------------------------------------------------------
# Authentication, Custom User & Passwords
# -----------------------------------------------------------------------------

AUTH_USER_MODEL = "users.CustomUser"

AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 8},
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

# 30 minutes for password reset links
PASSWORD_RESET_TIMEOUT = int(os.environ.get("PASSWORD_RESET_TIMEOUT", "1800"))

PHONENUMBER_DEFAULT_REGION = "NP"

# -----------------------------------------------------------------------------
# django-allauth & Headless (App Client + RS256 JWT)
# -----------------------------------------------------------------------------

ACCOUNT_USER_MODEL_USERNAME_FIELD = None
ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "password1*"]
ACCOUNT_SIGNUP_FORM_CLASS = "apps.authentication.forms.FarmBridgeSignupForm"

ACCOUNT_EMAIL_VERIFICATION = "mandatory"
ACCOUNT_EMAIL_CONFIRMATION_HMAC = False
ACCOUNT_EMAIL_CONFIRMATION_EXPIRE_DAYS = 1
ACCOUNT_EMAIL_VERIFICATION_BY_CODE_ENABLED = False
ACCOUNT_PASSWORD_RESET_BY_CODE_ENABLED = False
ACCOUNT_PREVENT_ENUMERATION = True

ACCOUNT_REAUTHENTICATION_REQUIRED = True
ACCOUNT_REAUTHENTICATION_TIMEOUT = 300
ACCOUNT_LOGOUT_ON_PASSWORD_CHANGE = False
ACCOUNT_MAX_EMAIL_ADDRESSES = 3
ACCOUNT_CHANGE_EMAIL = False
ACCOUNT_EMAIL_SUBJECT_PREFIX = "[FarmBridge] "

ACCOUNT_ADAPTER = "apps.authentication.adapters.FarmBridgeAccountAdapter"
HEADLESS_ADAPTER = "apps.authentication.adapters.FarmBridgeHeadlessAdapter"

HEADLESS_ONLY = True
HEADLESS_CLIENTS = ("app",)
HEADLESS_TOKEN_STRATEGY = "allauth.headless.tokens.strategies.jwt.JWTTokenStrategy"
HEADLESS_JWT_ALGORITHM = "RS256"
HEADLESS_JWT_PRIVATE_KEY = load_jwt_private_key()
HEADLESS_JWT_ACCESS_TOKEN_EXPIRES_IN = int(
    os.environ.get("HEADLESS_JWT_ACCESS_TOKEN_EXPIRES_IN", "300")
)
HEADLESS_JWT_REFRESH_TOKEN_EXPIRES_IN = int(
    os.environ.get("HEADLESS_JWT_REFRESH_TOKEN_EXPIRES_IN", "604800")
)
HEADLESS_JWT_ROTATE_REFRESH_TOKEN = True
HEADLESS_JWT_STATEFUL_VALIDATION_ENABLED = False

HEADLESS_FRONTEND_URLS = {
    "account_confirm_email": f"{FRONTEND_URL}/verify-email/{{key}}",
    "account_reset_password": f"{FRONTEND_URL}/forgot-password",
    "account_reset_password_from_key": f"{FRONTEND_URL}/reset-password/{{key}}",
    "account_signup": f"{FRONTEND_URL}/signup",
}

ACCOUNT_RATE_LIMITS = {
    "signup": os.environ.get("ALLAUTH_RATE_LIMIT_SIGNUP", "5/h/ip"),
    "login": os.environ.get("ALLAUTH_RATE_LIMIT_LOGIN", "10/m/ip"),
    "login_failed": os.environ.get("ALLAUTH_RATE_LIMIT_LOGIN_FAILED", "5/5m/key"),
    "confirm_email": os.environ.get("ALLAUTH_RATE_LIMIT_CONFIRM_EMAIL", "3/15m/key"),
    "reset_password": os.environ.get("ALLAUTH_RATE_LIMIT_RESET_PASSWORD", "5/h/ip"),
    "reset_password_from_key": os.environ.get(
        "ALLAUTH_RATE_LIMIT_RESET_PASSWORD_KEY", "10/15m/ip"
    ),
    "manage_email": os.environ.get("ALLAUTH_RATE_LIMIT_MANAGE_EMAIL", "10/h/user"),
    "change_password": os.environ.get("ALLAUTH_RATE_LIMIT_CHANGE_PASSWORD", "5/h/user"),
    "reauthenticate": os.environ.get("ALLAUTH_RATE_LIMIT_REAUTHENTICATE", "5/5m/user"),
}

USERSESSIONS_TRACK_ACTIVITY = True

# -----------------------------------------------------------------------------
# Django REST Framework
# -----------------------------------------------------------------------------

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "allauth.headless.contrib.rest_framework.authentication.JWTTokenAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "apps.authentication.permissions.IsAuthenticatedAndEmailVerified",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "resend_verification_ip": os.environ.get(
            "THROTTLE_RESEND_VERIFICATION_IP", "10/hour"
        ),
        "resend_verification_email": os.environ.get(
            "THROTTLE_RESEND_VERIFICATION_EMAIL", "3/hour"
        ),
        "avatar_upload": os.environ.get("THROTTLE_AVATAR_UPLOAD", "10/hour"),
        "profile_update": os.environ.get("THROTTLE_PROFILE_UPDATE", "60/hour"),
        "workspace_create": os.environ.get("THROTTLE_WORKSPACE_CREATE", "5/hour"),
        "workspace_invite": os.environ.get("THROTTLE_WORKSPACE_INVITE", "20/hour"),
        "workspace_media_upload": os.environ.get("THROTTLE_WORKSPACE_MEDIA_UPLOAD", "20/hour"),
        "invitation_respond": os.environ.get("THROTTLE_INVITATION_RESPOND", "30/hour"),
        "catalog_listing_create": os.environ.get("THROTTLE_CATALOG_LISTING_CREATE", "30/hour"),
        "catalog_photo_upload": os.environ.get("THROTTLE_CATALOG_PHOTO_UPLOAD", "60/hour"),
    },
}

# -----------------------------------------------------------------------------
# Email Configuration
# -----------------------------------------------------------------------------

EMAIL_HOST = os.environ.get("EMAIL_HOST", "smtp.gmail.com")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", default=True)
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "").strip()
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "").strip()
EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", "15"))
DEFAULT_FROM_EMAIL = (
    os.environ.get("DEFAULT_FROM_EMAIL", "").strip()
    or EMAIL_HOST_USER
    or "FarmBridge <noreply@farmbridge.local>"
)

_default_email_backend = (
    "django.core.mail.backends.smtp.EmailBackend"
    if (EMAIL_HOST_USER and EMAIL_HOST_PASSWORD)
    else "django.core.mail.backends.console.EmailBackend"
)
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "").strip() or _default_email_backend

# -----------------------------------------------------------------------------
# RustFS (S3-Compatible Object Storage)
# -----------------------------------------------------------------------------

RUSTFS_ACCESS_KEY = os.environ.get("RUSTFS_ACCESS_KEY", "")
RUSTFS_SECRET_KEY = os.environ.get("RUSTFS_SECRET_KEY", "")
RUSTFS_S3_ENDPOINT = os.environ.get("RUSTFS_S3_ENDPOINT", "http://rustfs:9000")
RUSTFS_PUBLIC_ENDPOINT = os.environ.get("RUSTFS_PUBLIC_ENDPOINT", "http://localhost:9000")
RUSTFS_BUCKET = os.environ.get("RUSTFS_BUCKET", "farmbridge-media")
RUSTFS_REGION = os.environ.get("RUSTFS_REGION", "us-east-1")
AVATAR_PRESIGNED_URL_EXPIRY = int(os.environ.get("AVATAR_PRESIGNED_URL_EXPIRY", "300"))
AVATAR_MAX_UPLOAD_BYTES = int(os.environ.get("AVATAR_MAX_UPLOAD_BYTES", str(5 * 1024 * 1024)))

# Workspaces, invitations & verification settings
WORKSPACE_INVITE_EXPIRY_DAYS = int(os.environ.get("WORKSPACE_INVITE_EXPIRY_DAYS", "7"))
WORKSPACE_MAX_VERIFICATION_DOCS = int(os.environ.get("WORKSPACE_MAX_VERIFICATION_DOCS", "3"))
WORKSPACE_VERIFICATION_DOC_MAX_BYTES = int(
    os.environ.get("WORKSPACE_VERIFICATION_DOC_MAX_BYTES", str(10 * 1024 * 1024))
)
WORKSPACE_LOGO_MAX_BYTES = int(os.environ.get("WORKSPACE_LOGO_MAX_BYTES", str(5 * 1024 * 1024)))
WORKSPACE_COVER_MAX_BYTES = int(os.environ.get("WORKSPACE_COVER_MAX_BYTES", str(5 * 1024 * 1024)))
WORKSPACE_MEDIA_PRESIGNED_EXPIRY = int(
    os.environ.get("WORKSPACE_MEDIA_PRESIGNED_EXPIRY", "300")
)

# Produce catalog settings
CATALOG_MAX_LISTING_PHOTOS = int(os.environ.get("CATALOG_MAX_LISTING_PHOTOS", "5"))
CATALOG_LISTING_PHOTO_MAX_BYTES = int(
    os.environ.get("CATALOG_LISTING_PHOTO_MAX_BYTES", str(5 * 1024 * 1024))
)
CATALOG_MEDIA_PRESIGNED_EXPIRY = int(
    os.environ.get("CATALOG_MEDIA_PRESIGNED_EXPIRY", "300")
)

# -----------------------------------------------------------------------------
# Internationalization & Static Files
# -----------------------------------------------------------------------------

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kathmandu"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# -----------------------------------------------------------------------------
# Structured Logging
# -----------------------------------------------------------------------------

DJANGO_LOG_LEVEL = os.environ.get("DJANGO_LOG_LEVEL", "INFO").upper()

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "structured": {
            "format": (
                "%(asctime)s level=%(levelname)s logger=%(name)s "
                "pid=%(process)d message=%(message)s"
            ),
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "structured",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": DJANGO_LOG_LEVEL,
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": os.environ.get("DJANGO_FRAMEWORK_LOG_LEVEL", "WARNING").upper(),
            "propagate": False,
        },
        "django.security": {
            "handlers": ["console"],
            "level": "WARNING",
            "propagate": False,
        },
        "apps.authentication": {
            "handlers": ["console"],
            "level": DJANGO_LOG_LEVEL,
            "propagate": False,
        },
        "apps.users": {
            "handlers": ["console"],
            "level": DJANGO_LOG_LEVEL,
            "propagate": False,
        },
        "apps.notifications": {
            "handlers": ["console"],
            "level": DJANGO_LOG_LEVEL,
            "propagate": False,
        },
        "apps.common": {
            "handlers": ["console"],
            "level": DJANGO_LOG_LEVEL,
            "propagate": False,
        },
        "apps.workspaces": {
            "handlers": ["console"],
            "level": DJANGO_LOG_LEVEL,
            "propagate": False,
        },
        "apps.catalog": {
            "handlers": ["console"],
            "level": DJANGO_LOG_LEVEL,
            "propagate": False,
        },
    },
}

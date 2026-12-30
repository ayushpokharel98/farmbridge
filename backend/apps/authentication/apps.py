from django.apps import AppConfig


class AuthenticationConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.authentication"
    verbose_name = "Authentication"

    def ready(self) -> None:
        # Ensure cryptography/jwt submodules are attached before allauth's
        # LazyModule resolves attributes during RS256 JWT signing/verification.
        import cryptography.hazmat.backends  # noqa: F401
        import cryptography.hazmat.primitives.asymmetric.rsa  # noqa: F401
        import cryptography.hazmat.primitives.ciphers  # noqa: F401
        import cryptography.hazmat.primitives.serialization  # noqa: F401
        import cryptography.x509  # noqa: F401
        import jwt  # noqa: F401
        import jwt.algorithms  # noqa: F401
        import jwt.exceptions  # noqa: F401

        from apps.authentication import signals  # noqa: F401

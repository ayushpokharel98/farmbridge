"""Custom user manager for email-only FarmBridge accounts."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from django.contrib.auth.base_user import BaseUserManager
from django.db import transaction

if TYPE_CHECKING:
    from apps.users.models.user import CustomUser


class CustomUserManager(BaseUserManager["CustomUser"]):
    """Manager for email-authenticated users with no username field."""

    use_in_migrations = True

    @classmethod
    def normalize_email(cls, email: str | None) -> str:
        if not email:
            return ""
        return email.strip().lower()

    def _create_user(
        self,
        email: str,
        password: str | None = None,
        **extra_fields: Any,
    ) -> CustomUser:
        normalized_email = self.normalize_email(email)
        if not normalized_email:
            raise ValueError("An email address is required.")

        user = self.model(email=normalized_email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(
        self,
        email: str,
        password: str | None = None,
        **extra_fields: Any,
    ) -> CustomUser:
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(
        self,
        email: str,
        password: str | None = None,
        **extra_fields: Any,
    ) -> CustomUser:
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        if not password:
            raise ValueError("Superuser must have a password.")

        with transaction.atomic():
            user = self._create_user(email, password, **extra_fields)
            from allauth.account.models import EmailAddress

            from apps.users.services.profile_service import ensure_profile

            ensure_profile(user)
            EmailAddress.objects.update_or_create(
                user=user,
                email=user.email,
                defaults={"primary": True, "verified": True},
            )
            return user

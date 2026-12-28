"""Core authentication identity model for FarmBridge."""

from __future__ import annotations

import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.functions import Lower

from apps.users.managers import CustomUserManager


class AccountStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    SUSPENDED = "suspended", "Suspended"
    DEACTIVATED = "deactivated", "Deactivated"


class CustomUser(AbstractUser):
    """Email-only identity model decoupled from marketplace business roles.

    Email verification status is intentionally NOT stored here; django-allauth's
    ``EmailAddress`` table is the single source of truth.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = None
    email = models.EmailField(unique=True, max_length=254)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    account_status = models.CharField(
        max_length=20,
        choices=AccountStatus.choices,
        default=AccountStatus.ACTIVE,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    objects = CustomUserManager()

    class Meta:
        verbose_name = "user"
        verbose_name_plural = "users"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                Lower("email"),
                name="unique_customuser_email_ci",
            ),
        ]

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def is_email_verified(self) -> bool:
        """Derive verification status from allauth's EmailAddress records."""
        if not self.pk:
            return False
        prefetched = getattr(self, "_prefetched_objects_cache", {})
        if "emailaddress_set" in prefetched:
            return any(addr.verified for addr in prefetched["emailaddress_set"])
        return self.emailaddress_set.filter(verified=True).exists()

    def save(self, *args, **kwargs) -> None:
        if self.email:
            self.email = self.email.strip().lower()
        if self.first_name:
            self.first_name = self.first_name.strip()
        if self.last_name:
            self.last_name = self.last_name.strip()
        if self.account_status != AccountStatus.ACTIVE:
            self.is_active = False
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.email

"""Lightweight individual buyer profile model."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from phonenumber_field.modelfields import PhoneNumberField

from apps.common.models import TimestampedModel
from apps.workspaces.models.base import BaseLocationMixin


class IndividualBuyerProfile(TimestampedModel, BaseLocationMixin):
    """One-to-one buyer profile required before placing individual orders."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="individual_buyer_profile",
    )
    contact_phone = PhoneNumberField(blank=True)
    delivery_notes = models.TextField(max_length=500, blank=True)

    class Meta:
        verbose_name = "individual buyer profile"
        verbose_name_plural = "individual buyer profiles"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs) -> None:
        if self.delivery_notes:
            self.delivery_notes = self.delivery_notes.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"IndividualBuyer({self.user.email})"

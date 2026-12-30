"""Business buyer workspace model."""

from __future__ import annotations

from django.db import models

from apps.workspaces.models.base import BaseWorkspace


class BusinessType(models.TextChoices):
    WHOLESALER = "wholesaler", "Wholesaler"
    RETAILER = "retailer", "Retailer"
    RESTAURANT = "restaurant", "Restaurant"
    HOTEL = "hotel", "Hotel"
    COOPERATIVE = "cooperative", "Cooperative"
    FOOD_PROCESSOR = "food_processor", "Food Processor"
    OTHER = "other", "Other"


class BusinessBuyerWorkspace(BaseWorkspace):
    """A business buyer workspace (hotel, restaurant, wholesaler, retailer, cooperative)."""

    workspace_kind = "business"

    business_type = models.CharField(
        max_length=24,
        choices=BusinessType.choices,
        db_index=True,
    )
    registration_number = models.CharField(
        max_length=64,
        blank=True,
        help_text="Optional PAN, VAT, or business registration number.",
    )

    class Meta:
        verbose_name = "business buyer workspace"
        verbose_name_plural = "business buyer workspaces"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs) -> None:
        if self.registration_number:
            self.registration_number = self.registration_number.strip()
        super().save(*args, **kwargs)

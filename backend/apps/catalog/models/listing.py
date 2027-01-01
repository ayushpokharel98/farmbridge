"""Ready-stock produce listing model."""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from apps.catalog.models.enums import (
    DISCRETE_UNITS,
    ListingStatus,
    ProduceUnit,
    QualityGrade,
)
from apps.catalog.models.taxonomy import Crop
from apps.common.models import TimestampedModel


class ProduceListing(TimestampedModel):
    """A harvested, ready-stock produce listing owned by a FarmWorkspace."""

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    farm = models.ForeignKey(
        "workspaces.FarmWorkspace",
        on_delete=models.CASCADE,
        related_name="listings",
    )
    crop = models.ForeignKey(
        Crop,
        on_delete=models.PROTECT,
        related_name="listings",
    )
    variety_title = models.CharField(
        max_length=160,
        blank=True,
        help_text="Custom variety or listing title (required when selecting an Other crop).",
    )
    description = models.TextField(max_length=3000, blank=True)
    unit = models.CharField(max_length=16, choices=ProduceUnit.choices)
    price_per_unit = models.DecimalField(max_digits=12, decimal_places=2)
    is_negotiable = models.BooleanField(default=True)
    available_quantity = models.DecimalField(max_digits=12, decimal_places=2)
    min_order_quantity = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("1.00"),
    )
    harvest_date = models.DateField(
        help_text="Date harvested (must be today or earlier; ready stock only).",
    )
    quality_grade = models.CharField(
        max_length=16,
        choices=QualityGrade.choices,
        blank=True,
        default="",
    )
    is_organic = models.BooleanField(default=False)
    packaging_note = models.CharField(max_length=200, blank=True)
    status = models.CharField(
        max_length=16,
        choices=ListingStatus.choices,
        default=ListingStatus.DRAFT,
    )
    published_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_listings",
    )

    class Meta:
        verbose_name = "produce listing"
        verbose_name_plural = "produce listings"
        ordering = ["-published_at", "-created_at"]
        indexes = [
            models.Index(fields=["status", "crop"], name="listing_status_crop_idx"),
            models.Index(fields=["farm", "status"], name="listing_farm_status_idx"),
            models.Index(fields=["status", "price_per_unit"], name="listing_status_price_idx"),
            models.Index(fields=["status", "harvest_date"], name="listing_status_harvest_idx"),
            models.Index(fields=["status", "-published_at"], name="listing_status_pub_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(price_per_unit__gt=0),
                name="listing_price_gt_zero",
            ),
            models.CheckConstraint(
                condition=Q(available_quantity__gte=0),
                name="listing_avail_qty_gte_zero",
            ),
            models.CheckConstraint(
                condition=Q(min_order_quantity__gt=0),
                name="listing_moq_gt_zero",
            ),
            models.CheckConstraint(
                condition=~Q(status=ListingStatus.ACTIVE)
                | (
                    Q(available_quantity__gt=0)
                    & Q(min_order_quantity__lte=F("available_quantity"))
                ),
                name="listing_active_stock_covers_moq",
            ),
        ]

    @property
    def display_title(self) -> str:
        title = (self.variety_title or "").strip()
        if title:
            return f"{title} — {self.crop.display_name}"
        return self.crop.display_name

    def clean(self) -> None:
        super().clean()
        errors: dict[str, str] = {}

        if self.price_per_unit is not None and self.price_per_unit <= 0:
            errors["price_per_unit"] = "Price per unit must be greater than 0."

        if self.available_quantity is not None and self.available_quantity < 0:
            errors["available_quantity"] = "Available quantity cannot be negative."

        if self.min_order_quantity is not None and self.min_order_quantity <= 0:
            errors["min_order_quantity"] = "Minimum order quantity must be greater than 0."

        if self.unit in DISCRETE_UNITS:
            if self.available_quantity is not None and self.available_quantity % 1 != 0:
                errors["available_quantity"] = (
                    f"Use a whole number when selling by {self.get_unit_display()}."
                )
            if self.min_order_quantity is not None and self.min_order_quantity % 1 != 0:
                errors["min_order_quantity"] = (
                    f"Use a whole number when selling by {self.get_unit_display()}."
                )

        if self.harvest_date is not None and self.harvest_date > timezone.localdate():
            errors["harvest_date"] = (
                "Harvest date cannot be in the future. Only harvested ready stock is allowed."
            )

        if self.crop_id and self.crop.is_other and not (self.variety_title or "").strip():
            errors["variety_title"] = (
                "Please enter a custom title describing this produce item."
            )

        if self.status == ListingStatus.ACTIVE:
            if self.available_quantity is not None and self.available_quantity <= 0:
                errors["available_quantity"] = (
                    "Available quantity must be greater than 0 for an active listing."
                )
            elif (
                self.min_order_quantity is not None
                and self.available_quantity is not None
                and self.min_order_quantity > self.available_quantity
            ):
                errors["min_order_quantity"] = (
                    "Minimum order quantity cannot exceed available stock."
                )

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs) -> None:
        if self.variety_title:
            self.variety_title = self.variety_title.strip()
        if self.packaging_note:
            self.packaging_note = self.packaging_note.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.display_title} ({self.farm.name})"

"""Private RustFS photo model for produce listings."""

from __future__ import annotations

from uuid import uuid4

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.catalog.models.listing import ProduceListing
from apps.common.models import TimestampedModel


class ListingPhoto(TimestampedModel):
    """Sanitized listing photo stored as a private RustFS object key."""

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    listing = models.ForeignKey(
        ProduceListing,
        on_delete=models.CASCADE,
        related_name="photos",
    )
    object_key = models.CharField(max_length=512)
    caption = models.CharField(max_length=160, blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_primary = models.BooleanField(default=False)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_listing_photos",
    )

    class Meta:
        verbose_name = "listing photo"
        verbose_name_plural = "listing photos"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["listing"],
                condition=Q(is_primary=True),
                name="unique_primary_photo_per_listing",
            ),
        ]

    def __str__(self) -> str:
        return f"Photo {self.sort_order} for {self.listing_id}"

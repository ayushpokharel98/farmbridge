"""Abstract base models and shared enums for FarmBridge workspaces."""

from __future__ import annotations

import math
import uuid

from django.conf import settings
from django.contrib.gis.db import models as gis_models
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from phonenumber_field.modelfields import PhoneNumberField

from apps.common.models import TimestampedModel
from apps.users.models import NepalProvince


class VerificationStatus(models.TextChoices):
    UNVERIFIED = "unverified", "Unverified"
    PENDING = "pending", "Pending Review"
    VERIFIED = "verified", "Verified"
    REJECTED = "rejected", "Rejected"


class WorkspaceRole(models.TextChoices):
    OWNER = "owner", "Owner"
    MANAGER = "manager", "Manager"
    MEMBER = "member", "Member"


class InvitableRole(models.TextChoices):
    MANAGER = "manager", "Manager"
    MEMBER = "member", "Member"


class BaseLocationMixin(models.Model):
    """Required structured Nepal address and PostGIS point (SRID 4326, geography)."""

    province = models.CharField(
        max_length=32,
        choices=NepalProvince.choices,
        db_index=True,
    )
    district = models.CharField(max_length=100, db_index=True)
    municipality = models.CharField(max_length=150)
    ward = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(35)],
    )
    landmark = models.CharField(max_length=255, blank=True)
    # PostGIS Point stores (longitude, latitude) i.e. (x, y).
    location = gis_models.PointField(
        srid=4326,
        geography=True,
        spatial_index=True,
    )

    class Meta:
        abstract = True

    @property
    def latitude(self) -> float | None:
        return float(self.location.y) if self.location is not None else None

    @property
    def longitude(self) -> float | None:
        return float(self.location.x) if self.location is not None else None

    def clean(self) -> None:
        super().clean()
        errors: dict[str, str] = {}

        if not self.province:
            errors["province"] = "Province is required."
        if not (self.district or "").strip():
            errors["district"] = "District is required."
        if not (self.municipality or "").strip():
            errors["municipality"] = "Municipality is required."
        if self.ward is not None and not (1 <= self.ward <= 35):
            errors["ward"] = "Ward must be between 1 and 35."

        if self.location is None:
            errors["location"] = "A map pin location is required."
        else:
            lng, lat = self.location.x, self.location.y
            if not (math.isfinite(lat) and math.isfinite(lng)):
                errors["location"] = "Coordinates must be finite numbers."
            elif not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
                errors["location"] = "Coordinates are outside valid latitude/longitude bounds."

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs) -> None:
        if self.district:
            self.district = self.district.strip()
        if self.municipality:
            self.municipality = self.municipality.strip()
        if self.landmark:
            self.landmark = self.landmark.strip()
        super().save(*args, **kwargs)


class BaseWorkspace(TimestampedModel, BaseLocationMixin):
    """Shared identity, location, and verification fields for Farm and Business workspaces."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=180, unique=True)
    description = models.TextField(max_length=2000, blank=True)
    contact_phone = PhoneNumberField(blank=True)
    logo_key = models.CharField(max_length=512, blank=True)

    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.UNVERIFIED,
        db_index=True,
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verification_rejection_reason = models.TextField(max_length=1000, blank=True)

    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        abstract = True

    @property
    def is_verified(self) -> bool:
        return self.verification_status == VerificationStatus.VERIFIED

    def save(self, *args, **kwargs) -> None:
        if self.name:
            self.name = self.name.strip()
        if self.description:
            self.description = self.description.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name

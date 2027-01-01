"""Bilingual Category and Crop dictionary models."""

from __future__ import annotations

from uuid import uuid4

from django.db import models

from apps.catalog.models.enums import ProduceUnit
from apps.common.models import TimestampedModel


class Category(TimestampedModel):
    """Top-level produce category with bilingual English/Nepali names."""

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    slug = models.SlugField(max_length=80, unique=True)
    name_en = models.CharField(max_length=100)
    name_ne = models.CharField(max_length=100, blank=True)
    icon_name = models.CharField(max_length=40, blank=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "category"
        verbose_name_plural = "categories"
        ordering = ["sort_order", "name_en"]

    @property
    def display_name(self) -> str:
        return f"{self.name_en} / {self.name_ne}" if self.name_ne else self.name_en

    def __str__(self) -> str:
        return self.display_name


class Crop(TimestampedModel):
    """Curated crop/item within a Category with English/Nepali names."""

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="crops",
    )
    slug = models.SlugField(max_length=100, unique=True)
    name_en = models.CharField(max_length=120)
    name_ne = models.CharField(max_length=120, blank=True)
    default_unit = models.CharField(
        max_length=16,
        choices=ProduceUnit.choices,
        default=ProduceUnit.KG,
    )
    is_other = models.BooleanField(
        default=False,
        help_text="Catch-all option inside a category requiring a custom variety/title.",
    )
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name = "crop"
        verbose_name_plural = "crops"
        ordering = ["is_other", "sort_order", "name_en"]
        indexes = [
            models.Index(fields=["category", "is_active"], name="crop_cat_active_idx"),
        ]

    @property
    def display_name(self) -> str:
        return f"{self.name_en} / {self.name_ne}" if self.name_ne else self.name_en

    def __str__(self) -> str:
        return self.display_name

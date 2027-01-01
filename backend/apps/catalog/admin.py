"""Django Admin configuration for produce taxonomy and ready-stock listings."""

from __future__ import annotations

from django.conf import settings
from django.contrib import admin
from django.utils.html import format_html

from apps.catalog.models import Category, Crop, ListingPhoto, ProduceListing
from apps.common.storage import StorageError, generate_presigned_get_url


class CropInline(admin.TabularInline):
    model = Crop
    extra = 0
    fields = ("name_en", "name_ne", "slug", "default_unit", "is_other", "sort_order", "is_active")


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("display_name", "slug", "sort_order", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name_en", "name_ne", "slug")
    ordering = ("sort_order", "name_en")
    inlines = (CropInline,)


@admin.register(Crop)
class CropAdmin(admin.ModelAdmin):
    list_display = ("display_name", "category", "default_unit", "is_other", "sort_order", "is_active")
    list_filter = ("category", "default_unit", "is_other", "is_active")
    search_fields = ("name_en", "name_ne", "slug")
    ordering = ("category__sort_order", "is_other", "sort_order", "name_en")


class ListingPhotoInline(admin.TabularInline):
    model = ListingPhoto
    extra = 0
    readonly_fields = ("preview_link", "object_key", "caption", "sort_order", "is_primary", "created_at")
    fields = ("preview_link", "caption", "sort_order", "is_primary", "object_key")
    can_delete = False

    def preview_link(self, obj: ListingPhoto) -> str:
        if not obj.object_key:
            return "—"
        try:
            url = generate_presigned_get_url(
                obj.object_key,
                expires_in=settings.CATALOG_MEDIA_PRESIGNED_EXPIRY,
            )
            return format_html('<a href="{}" target="_blank" rel="noopener">Preview photo</a>', url)
        except StorageError:
            return "Unavailable"

    preview_link.short_description = "Preview"


@admin.register(ProduceListing)
class ProduceListingAdmin(admin.ModelAdmin):
    list_display = (
        "display_title",
        "farm",
        "price_per_unit",
        "unit",
        "available_quantity",
        "status",
        "is_organic",
        "harvest_date",
        "published_at",
    )
    list_filter = ("status", "crop__category", "unit", "is_organic", "is_negotiable", "quality_grade")
    search_fields = ("variety_title", "crop__name_en", "crop__name_ne", "farm__name", "farm__district")
    readonly_fields = ("published_at", "created_at", "updated_at")
    raw_id_fields = ("farm", "crop", "created_by")
    inlines = (ListingPhotoInline,)

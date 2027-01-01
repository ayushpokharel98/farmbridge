"""Serializers for public marketplace and farm-managed produce listings."""

from __future__ import annotations

import logging
from decimal import Decimal

from django.conf import settings
from phonenumber_field.serializerfields import PhoneNumberField
from rest_framework import serializers

from apps.catalog.api.serializers.taxonomy import CropSerializer
from apps.catalog.models import (
    Crop,
    ListingPhoto,
    ListingStatus,
    ProduceListing,
    ProduceUnit,
    QualityGrade,
)
from apps.common.storage import StorageError, generate_presigned_get_url
from apps.workspaces.api.serializers.location import distance_km_from_annotation, sign_media_key
from apps.workspaces.models import FarmWorkspace

logger = logging.getLogger(__name__)


def sign_catalog_key(object_key: str) -> str | None:
    if not object_key:
        return None
    try:
        return generate_presigned_get_url(
            object_key,
            expires_in=settings.CATALOG_MEDIA_PRESIGNED_EXPIRY,
        )
    except StorageError:
        logger.warning("Failed to sign catalog media key_prefix=%s", object_key.rsplit("/", 1)[0])
        return None


class ListingPhotoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ListingPhoto
        fields = [
            "id",
            "url",
            "caption",
            "sort_order",
            "is_primary",
            "created_at",
        ]
        read_only_fields = fields

    def get_url(self, obj: ListingPhoto) -> str | None:
        return sign_catalog_key(obj.object_key)


class ListingFarmSummarySerializer(serializers.ModelSerializer):
    """Public farm snapshot honoring the farm's show_exact_location setting."""

    logo_url = serializers.SerializerMethodField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    is_approximate_location = serializers.SerializerMethodField()
    is_verified = serializers.BooleanField(read_only=True)
    province_display = serializers.CharField(source="get_province_display", read_only=True)

    class Meta:
        model = FarmWorkspace
        fields = [
            "id",
            "name",
            "slug",
            "province",
            "province_display",
            "district",
            "municipality",
            "ward",
            "landmark",
            "latitude",
            "longitude",
            "is_approximate_location",
            "show_exact_location",
            "logo_url",
            "verification_status",
            "is_verified",
        ]
        read_only_fields = fields

    def get_logo_url(self, obj: FarmWorkspace) -> str | None:
        return sign_media_key(obj.logo_key)

    def get_is_approximate_location(self, obj: FarmWorkspace) -> bool:
        return not obj.show_exact_location

    def get_latitude(self, obj: FarmWorkspace) -> float | None:
        lat = obj.latitude
        if lat is None:
            return None
        return lat if obj.show_exact_location else round(lat, 2)

    def get_longitude(self, obj: FarmWorkspace) -> float | None:
        lng = obj.longitude
        if lng is None:
            return None
        return lng if obj.show_exact_location else round(lng, 2)


class ListingFarmDetailSummarySerializer(ListingFarmSummarySerializer):
    contact_phone = PhoneNumberField(read_only=True)

    class Meta(ListingFarmSummarySerializer.Meta):
        fields = [*ListingFarmSummarySerializer.Meta.fields, "contact_phone"]
        read_only_fields = fields


def _primary_photo_url(obj: ProduceListing) -> str | None:
    photos = list(obj.photos.all())
    if not photos:
        return None
    primary = next((p for p in photos if p.is_primary), photos[0])
    return sign_catalog_key(primary.object_key)


class PublicListingListSerializer(serializers.ModelSerializer):
    display_title = serializers.CharField(read_only=True)
    crop = CropSerializer(read_only=True)
    unit_display = serializers.CharField(source="get_unit_display", read_only=True)
    quality_grade_display = serializers.CharField(
        source="get_quality_grade_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    distance_km = serializers.SerializerMethodField()
    primary_photo_url = serializers.SerializerMethodField()
    photo_count = serializers.SerializerMethodField()
    farm = ListingFarmSummarySerializer(read_only=True)

    class Meta:
        model = ProduceListing
        fields = [
            "id",
            "display_title",
            "variety_title",
            "crop",
            "unit",
            "unit_display",
            "price_per_unit",
            "is_negotiable",
            "available_quantity",
            "min_order_quantity",
            "harvest_date",
            "quality_grade",
            "quality_grade_display",
            "is_organic",
            "status",
            "status_display",
            "published_at",
            "distance_km",
            "primary_photo_url",
            "photo_count",
            "farm",
            "created_at",
        ]
        read_only_fields = fields

    def get_distance_km(self, obj: ProduceListing) -> float | None:
        return distance_km_from_annotation(obj)

    def get_primary_photo_url(self, obj: ProduceListing) -> str | None:
        return _primary_photo_url(obj)

    def get_photo_count(self, obj: ProduceListing) -> int:
        return len(obj.photos.all())


class PublicListingDetailSerializer(PublicListingListSerializer):
    photos = ListingPhotoSerializer(many=True, read_only=True)
    farm = ListingFarmDetailSummarySerializer(read_only=True)

    class Meta(PublicListingListSerializer.Meta):
        fields = [
            *PublicListingListSerializer.Meta.fields,
            "description",
            "packaging_note",
            "photos",
            "updated_at",
        ]
        read_only_fields = fields


class ManageListingSerializer(serializers.ModelSerializer):
    display_title = serializers.CharField(read_only=True)
    crop = CropSerializer(read_only=True)
    unit_display = serializers.CharField(source="get_unit_display", read_only=True)
    quality_grade_display = serializers.CharField(
        source="get_quality_grade_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    primary_photo_url = serializers.SerializerMethodField()
    photos = ListingPhotoSerializer(many=True, read_only=True)
    farm_id = serializers.UUIDField(source="farm.id", read_only=True)
    farm_slug = serializers.CharField(source="farm.slug", read_only=True)
    farm_name = serializers.CharField(source="farm.name", read_only=True)

    class Meta:
        model = ProduceListing
        fields = [
            "id",
            "farm_id",
            "farm_slug",
            "farm_name",
            "display_title",
            "variety_title",
            "description",
            "crop",
            "unit",
            "unit_display",
            "price_per_unit",
            "is_negotiable",
            "available_quantity",
            "min_order_quantity",
            "harvest_date",
            "quality_grade",
            "quality_grade_display",
            "is_organic",
            "packaging_note",
            "status",
            "status_display",
            "published_at",
            "primary_photo_url",
            "photos",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_primary_photo_url(self, obj: ProduceListing) -> str | None:
        return _primary_photo_url(obj)


class ManageListingWriteSerializer(serializers.Serializer):
    crop_id = serializers.PrimaryKeyRelatedField(
        source="crop",
        queryset=Crop.objects.select_related("category").filter(is_active=True, category__is_active=True),
    )
    variety_title = serializers.CharField(
        max_length=160, trim_whitespace=True, allow_blank=True, required=False
    )
    description = serializers.CharField(
        max_length=3000, trim_whitespace=True, allow_blank=True, required=False
    )
    unit = serializers.ChoiceField(choices=ProduceUnit.choices)
    price_per_unit = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )
    is_negotiable = serializers.BooleanField(required=False, default=True)
    available_quantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
    )
    min_order_quantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01"),
        required=False,
        default=Decimal("1.00"),
    )
    harvest_date = serializers.DateField()
    quality_grade = serializers.ChoiceField(
        choices=QualityGrade.choices, allow_blank=True, required=False
    )
    is_organic = serializers.BooleanField(required=False, default=False)
    packaging_note = serializers.CharField(
        max_length=200, trim_whitespace=True, allow_blank=True, required=False
    )
    status = serializers.ChoiceField(
        choices=ListingStatus.choices,
        required=False,
        default=ListingStatus.DRAFT,
    )


class ListingPhotoUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    caption = serializers.CharField(
        max_length=160, trim_whitespace=True, allow_blank=True, required=False, default=""
    )
    is_primary = serializers.BooleanField(required=False, default=False)


class ListingPhotoReorderSerializer(serializers.Serializer):
    ordered_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        allow_empty=False,
    )
    primary_photo_id = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs):
        if "ordered_ids" not in attrs and not attrs.get("primary_photo_id"):
            raise serializers.ValidationError(
                "Provide ordered_ids and/or primary_photo_id."
            )
        return attrs

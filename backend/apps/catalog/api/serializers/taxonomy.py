"""Serializers for bilingual produce categories and crops."""

from __future__ import annotations

from rest_framework import serializers

from apps.catalog.models import Category, Crop


class CropSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    category_id = serializers.UUIDField(source="category.id", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    category_name_en = serializers.CharField(source="category.name_en", read_only=True)
    category_name_ne = serializers.CharField(source="category.name_ne", read_only=True)
    default_unit_display = serializers.CharField(source="get_default_unit_display", read_only=True)

    class Meta:
        model = Crop
        fields = [
            "id",
            "slug",
            "name_en",
            "name_ne",
            "display_name",
            "default_unit",
            "default_unit_display",
            "is_other",
            "category_id",
            "category_slug",
            "category_name_en",
            "category_name_ne",
        ]
        read_only_fields = fields


class CategoryCropItemSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    default_unit_display = serializers.CharField(source="get_default_unit_display", read_only=True)

    class Meta:
        model = Crop
        fields = [
            "id",
            "slug",
            "name_en",
            "name_ne",
            "display_name",
            "default_unit",
            "default_unit_display",
            "is_other",
        ]
        read_only_fields = fields


class CategorySerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    crops = CategoryCropItemSerializer(many=True, read_only=True)

    class Meta:
        model = Category
        fields = [
            "id",
            "slug",
            "name_en",
            "name_ne",
            "display_name",
            "icon_name",
            "sort_order",
            "crops",
        ]
        read_only_fields = fields

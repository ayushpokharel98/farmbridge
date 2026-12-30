"""Reusable PostGIS Point and Nepal address serialization helpers."""

from __future__ import annotations

import logging
import math

from django.conf import settings
from django.contrib.gis.geos import Point
from rest_framework import serializers

from apps.common.storage import StorageError, generate_presigned_get_url

logger = logging.getLogger(__name__)


def sign_media_key(object_key: str) -> str | None:
    if not object_key:
        return None
    try:
        return generate_presigned_get_url(
            object_key,
            expires_in=settings.WORKSPACE_MEDIA_PRESIGNED_EXPIRY,
        )
    except StorageError:
        logger.warning("Failed to sign workspace media key_prefix=%s", object_key.rsplit("/", 1)[0])
        return None


def validate_lat_lng(attrs: dict, *, require_both: bool) -> Point | None:
    has_lat = "latitude" in attrs and attrs["latitude"] is not None
    has_lng = "longitude" in attrs and attrs["longitude"] is not None

    if not has_lat and not has_lng:
        if require_both:
            raise serializers.ValidationError(
                {"location": "Both latitude and longitude are required."}
            )
        return None

    if has_lat != has_lng:
        raise serializers.ValidationError(
            {"location": "Provide both latitude and longitude together."}
        )

    lat = float(attrs["latitude"])
    lng = float(attrs["longitude"])
    if not (math.isfinite(lat) and math.isfinite(lng)):
        raise serializers.ValidationError({"location": "Coordinates must be finite numbers."})
    if not (-90.0 <= lat <= 90.0):
        raise serializers.ValidationError({"latitude": "Latitude must be between -90 and 90."})
    if not (-180.0 <= lng <= 180.0):
        raise serializers.ValidationError({"longitude": "Longitude must be between -180 and 180."})

    # PostGIS Point takes (longitude, latitude) i.e. (x, y).
    return Point(lng, lat, srid=4326)


def distance_km_from_annotation(obj) -> float | None:
    distance = getattr(obj, "distance", None)
    if distance is None:
        return None
    return round(float(distance.km), 2)

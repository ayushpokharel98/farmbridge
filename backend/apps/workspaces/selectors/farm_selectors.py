"""Public farm discovery and PostGIS spatial selectors."""

from __future__ import annotations

from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Q, QuerySet

from apps.workspaces.models import FarmWorkspace, VerificationStatus


def list_public_farms(
    *,
    query: str = "",
    province: str = "",
    district: str = "",
    verified_only: bool = False,
    lat: float | None = None,
    lng: float | None = None,
    radius_km: float | None = None,
    ordering: str = "newest",
) -> QuerySet[FarmWorkspace]:
    """Return active public farms with optional text, address, and PostGIS radius filters."""
    qs = FarmWorkspace.objects.filter(is_active=True)

    cleaned_query = (query or "").strip()
    if cleaned_query:
        qs = qs.filter(
            Q(name__icontains=cleaned_query)
            | Q(description__icontains=cleaned_query)
            | Q(primary_focus__icontains=cleaned_query)
            | Q(district__icontains=cleaned_query)
            | Q(municipality__icontains=cleaned_query)
        )

    cleaned_province = (province or "").strip().lower()
    if cleaned_province:
        qs = qs.filter(province=cleaned_province)

    cleaned_district = (district or "").strip()
    if cleaned_district:
        qs = qs.filter(district__iexact=cleaned_district)

    if verified_only:
        qs = qs.filter(verification_status=VerificationStatus.VERIFIED)

    has_origin = lat is not None and lng is not None
    if has_origin:
        origin = Point(float(lng), float(lat), srid=4326)
        qs = qs.annotate(distance=Distance("location", origin))
        if radius_km is not None and radius_km > 0:
            qs = qs.filter(location__dwithin=(origin, D(km=float(radius_km))))

    if ordering == "distance" and has_origin:
        qs = qs.order_by("distance", "-created_at")
    elif ordering == "name":
        qs = qs.order_by("name", "-created_at")
    elif ordering == "verified":
        qs = qs.order_by(
            "-verified_at",
            "-created_at",
        )
    else:
        qs = qs.order_by("-created_at")

    return qs


def get_public_farm_by_slug(
    slug: str,
    *,
    lat: float | None = None,
    lng: float | None = None,
) -> FarmWorkspace | None:
    """Return an active public farm storefront by slug, optionally annotated with distance."""
    qs = FarmWorkspace.objects.filter(is_active=True, slug=slug)
    if lat is not None and lng is not None:
        origin = Point(float(lng), float(lat), srid=4326)
        qs = qs.annotate(distance=Distance("location", origin))
    return qs.first()

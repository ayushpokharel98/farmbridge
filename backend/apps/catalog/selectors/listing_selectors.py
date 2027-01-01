"""Public marketplace discovery and farm-scoped listing selectors."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Q, QuerySet
from django.utils import timezone

from apps.catalog.models import ListingStatus, ProduceListing
from apps.workspaces.models import FarmWorkspace, VerificationStatus


def _base_listing_queryset() -> QuerySet[ProduceListing]:
    return ProduceListing.objects.select_related(
        "farm",
        "crop",
        "crop__category",
    ).prefetch_related("photos")


def list_public_listings(
    *,
    query: str = "",
    category: str = "",
    crop: str = "",
    farm: str = "",
    province: str = "",
    district: str = "",
    unit: str = "",
    quality_grade: str = "",
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    is_negotiable: bool | None = None,
    is_organic: bool | None = None,
    verified_farm_only: bool = False,
    harvested_within_days: int | None = None,
    lat: float | None = None,
    lng: float | None = None,
    radius_km: float | None = None,
    ordering: str = "newest",
) -> QuerySet[ProduceListing]:
    """Return active public produce listings with filters and PostGIS radius search."""
    qs = _base_listing_queryset().filter(
        status=ListingStatus.ACTIVE,
        farm__is_active=True,
        crop__is_active=True,
    )

    cleaned_query = (query or "").strip()
    if cleaned_query:
        qs = qs.filter(
            Q(variety_title__icontains=cleaned_query)
            | Q(description__icontains=cleaned_query)
            | Q(crop__name_en__icontains=cleaned_query)
            | Q(crop__name_ne__icontains=cleaned_query)
            | Q(crop__category__name_en__icontains=cleaned_query)
            | Q(crop__category__name_ne__icontains=cleaned_query)
            | Q(farm__name__icontains=cleaned_query)
            | Q(farm__district__icontains=cleaned_query)
            | Q(farm__municipality__icontains=cleaned_query)
        )

    if category and category.strip():
        qs = qs.filter(crop__category__slug=category.strip().lower())
    if crop and crop.strip():
        qs = qs.filter(crop__slug=crop.strip().lower())
    if farm and farm.strip():
        qs = qs.filter(farm__slug=farm.strip().lower())
    if province and province.strip():
        qs = qs.filter(farm__province=province.strip().lower())
    if district and district.strip():
        qs = qs.filter(farm__district__iexact=district.strip())
    if unit and unit.strip():
        qs = qs.filter(unit=unit.strip().lower())
    if quality_grade and quality_grade.strip():
        qs = qs.filter(quality_grade=quality_grade.strip().lower())

    if min_price is not None:
        qs = qs.filter(price_per_unit__gte=min_price)
    if max_price is not None:
        qs = qs.filter(price_per_unit__lte=max_price)
    if is_negotiable is not None:
        qs = qs.filter(is_negotiable=is_negotiable)
    if is_organic is not None:
        qs = qs.filter(is_organic=is_organic)
    if verified_farm_only:
        qs = qs.filter(farm__verification_status=VerificationStatus.VERIFIED)
    if harvested_within_days is not None and harvested_within_days > 0:
        cutoff = timezone.localdate() - timedelta(days=harvested_within_days)
        qs = qs.filter(harvest_date__gte=cutoff)

    has_origin = lat is not None and lng is not None
    if has_origin:
        origin = Point(float(lng), float(lat), srid=4326)
        qs = qs.annotate(distance=Distance("farm__location", origin))
        if radius_km is not None and radius_km > 0:
            qs = qs.filter(farm__location__dwithin=(origin, D(km=float(radius_km))))

    if ordering == "distance" and has_origin:
        qs = qs.order_by("distance", "-published_at", "-created_at")
    elif ordering == "price_asc":
        qs = qs.order_by("price_per_unit", "-published_at", "-created_at")
    elif ordering == "price_desc":
        qs = qs.order_by("-price_per_unit", "-published_at", "-created_at")
    elif ordering == "freshest":
        qs = qs.order_by("-harvest_date", "-published_at", "-created_at")
    elif ordering == "stock_desc":
        qs = qs.order_by("-available_quantity", "-published_at", "-created_at")
    else:
        qs = qs.order_by("-published_at", "-created_at")

    return qs


def get_public_listing_by_id(
    listing_id,
    *,
    lat: float | None = None,
    lng: float | None = None,
) -> ProduceListing | None:
    """Return an active or sold-out listing by ID for public detail pages."""
    qs = _base_listing_queryset().filter(
        pk=listing_id,
        status__in=[ListingStatus.ACTIVE, ListingStatus.SOLD_OUT],
        farm__is_active=True,
    )
    if lat is not None and lng is not None:
        origin = Point(float(lng), float(lat), srid=4326)
        qs = qs.annotate(distance=Distance("farm__location", origin))
    return qs.first()


def list_farm_listings_for_member(
    farm: FarmWorkspace,
    *,
    status_filter: str = "",
) -> QuerySet[ProduceListing]:
    """Return all listings (any status) for authorized members of a farm."""
    qs = _base_listing_queryset().filter(farm=farm)
    cleaned_status = (status_filter or "").strip().lower()
    if cleaned_status:
        qs = qs.filter(status=cleaned_status)
    return qs.order_by("-updated_at", "-created_at")


def get_farm_listing_for_member(
    farm: FarmWorkspace,
    listing_id,
) -> ProduceListing | None:
    """Return a single listing scoped to the given farm."""
    return _base_listing_queryset().filter(farm=farm, pk=listing_id).first()

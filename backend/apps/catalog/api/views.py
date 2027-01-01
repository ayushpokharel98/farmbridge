"""DRF views for bilingual taxonomy, public marketplace discovery, and farm listing management."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation

from django.core.exceptions import (
    PermissionDenied as DjangoPermissionDenied,
    ValidationError as DjangoValidationError,
)
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAuthenticatedAndEmailVerified
from apps.catalog.api.serializers.listings import (
    ListingPhotoReorderSerializer,
    ListingPhotoSerializer,
    ListingPhotoUploadSerializer,
    ManageListingSerializer,
    ManageListingWriteSerializer,
    PublicListingDetailSerializer,
    PublicListingListSerializer,
)
from apps.catalog.api.serializers.taxonomy import CategorySerializer, CropSerializer
from apps.catalog.api.throttles import ListingCreateThrottle, ListingPhotoUploadThrottle
from apps.catalog.selectors.listing_selectors import (
    get_farm_listing_for_member,
    get_public_listing_by_id,
    list_farm_listings_for_member,
    list_public_listings,
)
from apps.catalog.selectors.taxonomy_selectors import (
    list_active_categories_with_crops,
    list_active_crops,
)
from apps.catalog.services.listing_service import (
    create_listing,
    delete_listing,
    update_listing,
)
from apps.catalog.services.photo_service import (
    delete_listing_photo,
    reorder_listing_photos,
    upload_listing_photo,
)
from apps.workspaces.api.helpers import validation_error_response
from apps.workspaces.api.views.shared import resolve_member_workspace


def _parse_float(raw: str | None) -> float | None:
    if raw is None or raw.strip() == "":
        return None
    try:
        return float(raw)
    except ValueError:
        return None


def _parse_decimal(raw: str | None) -> Decimal | None:
    if raw is None or raw.strip() == "":
        return None
    try:
        return Decimal(raw)
    except (InvalidOperation, ValueError):
        return None


def _parse_int(raw: str | None) -> int | None:
    if raw is None or raw.strip() == "":
        return None
    try:
        return int(raw)
    except ValueError:
        return None


def _parse_optional_bool(raw: str | None) -> bool | None:
    if raw is None or raw.strip() == "":
        return None
    lowered = raw.strip().lower()
    if lowered in {"1", "true", "yes"}:
        return True
    if lowered in {"0", "false", "no"}:
        return False
    return None


class ListingPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class CategoryListView(APIView):
    """Public list of active categories with nested bilingual crops."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        categories = list_active_categories_with_crops()
        return Response(CategorySerializer(categories, many=True).data)


class CropListView(APIView):
    """Public searchable flat list of active crops (English & Nepali)."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        crops = list_active_crops(
            query=request.query_params.get("q", ""),
            category_slug=request.query_params.get("category", ""),
        )
        return Response(CropSerializer(crops, many=True).data)


class PublicListingListView(APIView):
    """Public marketplace search/discovery across active ready-stock listings."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        params = request.query_params
        lat = _parse_float(params.get("lat"))
        lng = _parse_float(params.get("lng"))
        radius_km = _parse_float(params.get("radius_km"))
        if lat is not None and not (-90.0 <= lat <= 90.0):
            return Response({"lat": "Latitude must be between -90 and 90."}, status=400)
        if lng is not None and not (-180.0 <= lng <= 180.0):
            return Response({"lng": "Longitude must be between -180 and 180."}, status=400)
        if radius_km is not None and not (0 < radius_km <= 500):
            return Response({"radius_km": "Radius must be between 0 and 500 km."}, status=400)

        min_price = _parse_decimal(params.get("min_price"))
        max_price = _parse_decimal(params.get("max_price"))
        if min_price is not None and min_price < 0:
            return Response({"min_price": "Minimum price cannot be negative."}, status=400)
        if max_price is not None and max_price < 0:
            return Response({"max_price": "Maximum price cannot be negative."}, status=400)

        harvested_within = _parse_int(params.get("harvested_within_days"))
        if harvested_within is not None and harvested_within <= 0:
            return Response(
                {"harvested_within_days": "Must be a positive number of days."},
                status=400,
            )

        qs = list_public_listings(
            query=params.get("q", ""),
            category=params.get("category", ""),
            crop=params.get("crop", ""),
            farm=params.get("farm", ""),
            province=params.get("province", ""),
            district=params.get("district", ""),
            unit=params.get("unit", ""),
            quality_grade=params.get("quality_grade", ""),
            min_price=min_price,
            max_price=max_price,
            is_negotiable=_parse_optional_bool(params.get("is_negotiable")),
            is_organic=_parse_optional_bool(params.get("is_organic")),
            verified_farm_only=_parse_optional_bool(params.get("verified")) is True,
            harvested_within_days=harvested_within,
            lat=lat,
            lng=lng,
            radius_km=radius_km,
            ordering=params.get("ordering", "newest"),
        )

        paginator = ListingPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            PublicListingListSerializer(page, many=True).data
        )


class PublicListingDetailView(APIView):
    """Public detail view for an active or sold-out produce listing."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, listing_id):
        lat = _parse_float(request.query_params.get("lat"))
        lng = _parse_float(request.query_params.get("lng"))
        listing = get_public_listing_by_id(listing_id, lat=lat, lng=lng)
        if not listing:
            raise NotFound("Produce listing not found.")
        return Response(PublicListingDetailSerializer(listing).data)


class FarmListingListCreateView(APIView):
    """Farm-scoped listing management: members read, owner/manager create."""

    permission_classes = [IsAuthenticatedAndEmailVerified]

    def get_throttles(self):
        if self.request.method == "POST":
            return [ListingCreateThrottle()]
        return []

    def get(self, request, farm_id):
        farm, _ = resolve_member_workspace(request.user, "farm", farm_id)
        qs = list_farm_listings_for_member(
            farm,
            status_filter=request.query_params.get("status", ""),
        )
        return Response(ManageListingSerializer(qs, many=True).data)

    def post(self, request, farm_id):
        farm, _ = resolve_member_workspace(request.user, "farm", farm_id)
        serializer = ManageListingWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            listing = create_listing(request.user, farm, serializer.validated_data)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response(
            ManageListingSerializer(listing).data,
            status=status.HTTP_201_CREATED,
        )


class FarmListingDetailView(APIView):
    """Farm-scoped listing detail, partial update, and draft deletion."""

    permission_classes = [IsAuthenticatedAndEmailVerified]

    def _get_listing(self, request, farm_id, listing_id):
        farm, _ = resolve_member_workspace(request.user, "farm", farm_id)
        listing = get_farm_listing_for_member(farm, listing_id)
        if not listing:
            raise NotFound("Listing not found.")
        return listing

    def get(self, request, farm_id, listing_id):
        listing = self._get_listing(request, farm_id, listing_id)
        return Response(ManageListingSerializer(listing).data)

    def patch(self, request, farm_id, listing_id):
        listing = self._get_listing(request, farm_id, listing_id)
        serializer = ManageListingWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            updated = update_listing(request.user, listing, serializer.validated_data)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response(ManageListingSerializer(updated).data)

    def delete(self, request, farm_id, listing_id):
        listing = self._get_listing(request, farm_id, listing_id)
        try:
            delete_listing(request.user, listing)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response(status=status.HTTP_204_NO_CONTENT)


class FarmListingPhotoUploadView(APIView):
    """Upload a sanitized photo (max 5 per listing) to private RustFS."""

    permission_classes = [IsAuthenticatedAndEmailVerified]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ListingPhotoUploadThrottle]

    def post(self, request, farm_id, listing_id):
        farm, _ = resolve_member_workspace(request.user, "farm", farm_id)
        listing = get_farm_listing_for_member(farm, listing_id)
        if not listing:
            raise NotFound("Listing not found.")

        serializer = ListingPhotoUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            photo = upload_listing_photo(
                request.user,
                listing,
                serializer.validated_data["file"],
                caption=serializer.validated_data.get("caption", ""),
                is_primary=serializer.validated_data.get("is_primary", False),
            )
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(ListingPhotoSerializer(photo).data, status=status.HTTP_201_CREATED)


class FarmListingPhotoReorderView(APIView):
    """Reorder listing photos and/or switch the primary photo."""

    permission_classes = [IsAuthenticatedAndEmailVerified]
    parser_classes = [JSONParser]

    def patch(self, request, farm_id, listing_id):
        farm, _ = resolve_member_workspace(request.user, "farm", farm_id)
        listing = get_farm_listing_for_member(farm, listing_id)
        if not listing:
            raise NotFound("Listing not found.")

        serializer = ListingPhotoReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            photos = reorder_listing_photos(
                request.user,
                listing,
                ordered_ids=serializer.validated_data.get("ordered_ids"),
                primary_photo_id=serializer.validated_data.get("primary_photo_id"),
            )
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(ListingPhotoSerializer(photos, many=True).data)


class FarmListingPhotoDeleteView(APIView):
    """Delete a listing photo and queue async RustFS cleanup."""

    permission_classes = [IsAuthenticatedAndEmailVerified]

    def delete(self, request, farm_id, listing_id, photo_id):
        farm, _ = resolve_member_workspace(request.user, "farm", farm_id)
        listing = get_farm_listing_for_member(farm, listing_id)
        if not listing:
            raise NotFound("Listing not found.")

        try:
            delete_listing_photo(request.user, listing, photo_id)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(status=status.HTTP_204_NO_CONTENT)

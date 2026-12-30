"""Public Farm directory/storefront and authenticated Farm management views."""

from __future__ import annotations

from django.core.exceptions import (
    PermissionDenied as DjangoPermissionDenied,
    ValidationError as DjangoValidationError,
)
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAuthenticatedAndEmailVerified
from apps.workspaces.api.helpers import validation_error_response
from apps.workspaces.api.serializers.workspaces import (
    FarmCreateUpdateSerializer,
    FarmManageSerializer,
    PublicFarmDetailSerializer,
    PublicFarmListSerializer,
)
from apps.workspaces.api.throttles import WorkspaceCreateThrottle
from apps.workspaces.api.views.shared import (
    BaseWorkspaceInvitationDetailView,
    BaseWorkspaceInvitationsView,
    BaseWorkspaceLeaveView,
    BaseWorkspaceMediaView,
    BaseWorkspaceMemberDetailView,
    BaseWorkspaceMembersView,
    BaseWorkspaceVerificationDocDetailView,
    BaseWorkspaceVerificationDocsView,
    resolve_member_workspace,
)
from apps.workspaces.selectors.farm_selectors import (
    get_public_farm_by_slug,
    list_public_farms,
)
from apps.workspaces.services.workspace_service import (
    create_farm_workspace,
    update_farm_workspace,
)


def _parse_float(raw: str | None) -> float | None:
    if raw is None or raw.strip() == "":
        return None
    try:
        return float(raw)
    except ValueError:
        return None


class FarmDirectoryPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class FarmListCreateView(APIView):
    """GET: public Pokhara farms directory. POST: create own FarmWorkspace (max 1)."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticatedAndEmailVerified()]

    def get_authenticators(self):
        if self.request.method == "GET":
            return []
        return super().get_authenticators()

    def get_throttles(self):
        if self.request.method == "POST":
            return [WorkspaceCreateThrottle()]
        return []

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

        verified_only = params.get("verified", "").lower() in {"1", "true", "yes"}
        qs = list_public_farms(
            query=params.get("q", ""),
            province=params.get("province", ""),
            district=params.get("district", ""),
            verified_only=verified_only,
            lat=lat,
            lng=lng,
            radius_km=radius_km,
            ordering=params.get("ordering", "newest"),
        )

        paginator = FarmDirectoryPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = PublicFarmListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        serializer = FarmCreateUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            farm, membership = create_farm_workspace(request.user, serializer.validated_data)
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(
            FarmManageSerializer(farm, context={"membership": membership}).data,
            status=status.HTTP_201_CREATED,
        )


class PublicFarmDetailView(APIView):
    """Public read-only Farm storefront."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, slug: str):
        lat = _parse_float(request.query_params.get("lat"))
        lng = _parse_float(request.query_params.get("lng"))
        farm = get_public_farm_by_slug(slug, lat=lat, lng=lng)
        if not farm:
            raise NotFound("Farm not found.")
        return Response(PublicFarmDetailSerializer(farm).data)


class FarmManageView(APIView):
    """Private read/update endpoint for members/managers of a FarmWorkspace."""

    permission_classes = [IsAuthenticatedAndEmailVerified]

    def get(self, request, workspace_id):
        farm, membership = resolve_member_workspace(request.user, "farm", workspace_id)
        return Response(FarmManageSerializer(farm, context={"membership": membership}).data)

    def patch(self, request, workspace_id):
        farm, membership = resolve_member_workspace(request.user, "farm", workspace_id)
        serializer = FarmCreateUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            updated = update_farm_workspace(request.user, farm, serializer.validated_data)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response(FarmManageSerializer(updated, context={"membership": membership}).data)


class FarmLogoView(BaseWorkspaceMediaView):
    workspace_kind = "farm"
    media_field = "logo_key"
    serializer_class = FarmManageSerializer


class FarmCoverView(BaseWorkspaceMediaView):
    workspace_kind = "farm"
    media_field = "cover_key"
    serializer_class = FarmManageSerializer


class FarmMembersView(BaseWorkspaceMembersView):
    workspace_kind = "farm"


class FarmMemberDetailView(BaseWorkspaceMemberDetailView):
    workspace_kind = "farm"


class FarmLeaveView(BaseWorkspaceLeaveView):
    workspace_kind = "farm"


class FarmInvitationsView(BaseWorkspaceInvitationsView):
    workspace_kind = "farm"


class FarmInvitationDetailView(BaseWorkspaceInvitationDetailView):
    workspace_kind = "farm"


class FarmVerificationDocsView(BaseWorkspaceVerificationDocsView):
    workspace_kind = "farm"


class FarmVerificationDocDetailView(BaseWorkspaceVerificationDocDetailView):
    workspace_kind = "farm"

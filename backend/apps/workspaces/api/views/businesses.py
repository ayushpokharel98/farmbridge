"""Private Business Buyer Workspace and Individual Buyer Profile views."""

from __future__ import annotations

from django.core.exceptions import (
    PermissionDenied as DjangoPermissionDenied,
    ValidationError as DjangoValidationError,
)
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAuthenticatedAndEmailVerified
from apps.workspaces.api.helpers import validation_error_response
from apps.workspaces.api.serializers.workspaces import (
    BusinessCreateUpdateSerializer,
    BusinessManageSerializer,
    IndividualBuyerSerializer,
    IndividualBuyerWriteSerializer,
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
from apps.workspaces.models import IndividualBuyerProfile
from apps.workspaces.services.workspace_service import (
    create_business_workspace,
    update_business_workspace,
    upsert_individual_buyer_profile,
)


class BusinessCreateView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    throttle_classes = [WorkspaceCreateThrottle]

    def post(self, request):
        serializer = BusinessCreateUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            business, membership = create_business_workspace(
                request.user, serializer.validated_data
            )
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(
            BusinessManageSerializer(business, context={"membership": membership}).data,
            status=status.HTTP_201_CREATED,
        )


class BusinessManageView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]

    def get(self, request, workspace_id):
        business, membership = resolve_member_workspace(request.user, "business", workspace_id)
        return Response(
            BusinessManageSerializer(business, context={"membership": membership}).data
        )

    def patch(self, request, workspace_id):
        business, membership = resolve_member_workspace(request.user, "business", workspace_id)
        serializer = BusinessCreateUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            updated = update_business_workspace(request.user, business, serializer.validated_data)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response(
            BusinessManageSerializer(updated, context={"membership": membership}).data
        )


class BusinessLogoView(BaseWorkspaceMediaView):
    workspace_kind = "business"
    media_field = "logo_key"
    serializer_class = BusinessManageSerializer


class BusinessMembersView(BaseWorkspaceMembersView):
    workspace_kind = "business"


class BusinessMemberDetailView(BaseWorkspaceMemberDetailView):
    workspace_kind = "business"


class BusinessLeaveView(BaseWorkspaceLeaveView):
    workspace_kind = "business"


class BusinessInvitationsView(BaseWorkspaceInvitationsView):
    workspace_kind = "business"


class BusinessInvitationDetailView(BaseWorkspaceInvitationDetailView):
    workspace_kind = "business"


class BusinessVerificationDocsView(BaseWorkspaceVerificationDocsView):
    workspace_kind = "business"


class BusinessVerificationDocDetailView(BaseWorkspaceVerificationDocDetailView):
    workspace_kind = "business"


class IndividualBuyerView(APIView):
    """Owner-only endpoint for IndividualBuyerProfile."""

    permission_classes = [IsAuthenticatedAndEmailVerified]

    def get(self, request):
        profile = IndividualBuyerProfile.objects.filter(user=request.user).first()
        if profile is None:
            return Response(None, status=status.HTTP_200_OK)
        return Response(IndividualBuyerSerializer(profile).data)

    def put(self, request):
        serializer = IndividualBuyerWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            profile = upsert_individual_buyer_profile(request.user, serializer.validated_data)
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response(IndividualBuyerSerializer(profile).data)

    def patch(self, request):
        existing = IndividualBuyerProfile.objects.filter(user=request.user).first()
        serializer = IndividualBuyerWriteSerializer(
            data=request.data,
            partial=existing is not None,
        )
        serializer.is_valid(raise_exception=True)
        try:
            profile = upsert_individual_buyer_profile(request.user, serializer.validated_data)
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response(IndividualBuyerSerializer(profile).data)

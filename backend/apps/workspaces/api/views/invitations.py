"""Participation summary and invitation preview/accept/decline views."""

from __future__ import annotations

from django.core.exceptions import (
    PermissionDenied as DjangoPermissionDenied,
    ValidationError as DjangoValidationError,
)
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAuthenticatedAndEmailVerified
from apps.workspaces.api.helpers import validation_error_response
from apps.workspaces.api.serializers.memberships import PublicInvitationPreviewSerializer
from apps.workspaces.api.serializers.workspaces import (
    BusinessManageSerializer,
    FarmManageSerializer,
    IndividualBuyerSerializer,
    PendingUserInvitationSerializer,
)
from apps.workspaces.api.throttles import InvitationRespondThrottle
from apps.workspaces.selectors.workspace_selectors import get_user_participation_summary
from apps.workspaces.services.membership_service import (
    accept_invitation_by_id,
    accept_invitation_by_token,
    decline_invitation_by_id,
    decline_invitation_by_token,
    inspect_invitation_by_token,
)


class MyWorkspacesSummaryView(APIView):
    """Return every workspace/profile the authenticated user owns or participates in."""

    permission_classes = [IsAuthenticatedAndEmailVerified]

    def get(self, request):
        summary = get_user_participation_summary(request.user)
        farms = [
            FarmManageSerializer(m.workspace, context={"membership": m}).data
            for m in summary["farm_memberships"]
        ]
        businesses = [
            BusinessManageSerializer(m.workspace, context={"membership": m}).data
            for m in summary["business_memberships"]
        ]
        individual = (
            IndividualBuyerSerializer(summary["individual_buyer"]).data
            if summary["individual_buyer"]
            else None
        )
        pending_invites = PendingUserInvitationSerializer(
            summary["pending_invitations"], many=True
        ).data

        return Response(
            {
                "farms": farms,
                "businesses": businesses,
                "individual_buyer": individual,
                "pending_invitations": pending_invites,
                "can_create_farm": summary["can_create_farm"],
                "can_create_business": summary["can_create_business"],
            }
        )


class PublicInvitationPreviewView(APIView):
    """Non-sensitive preview for invitees following an emailed invitation link."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, token: str):
        invitation = inspect_invitation_by_token(token)
        if not invitation:
            raise NotFound("Invitation not found.")
        return Response(PublicInvitationPreviewSerializer(invitation).data)


class AcceptInvitationTokenView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    throttle_classes = [InvitationRespondThrottle]

    def post(self, request, token: str):
        try:
            invitation, membership = accept_invitation_by_token(request.user, token)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(
            {
                "detail": "Invitation accepted.",
                "workspace_type": invitation.workspace_type,
                "workspace_id": str(invitation.workspace.pk),
                "role": membership.role,
            },
            status=status.HTTP_200_OK,
        )


class DeclineInvitationTokenView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    throttle_classes = [InvitationRespondThrottle]

    def post(self, request, token: str):
        try:
            decline_invitation_by_token(request.user, token)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response({"detail": "Invitation declined."}, status=status.HTTP_200_OK)


class AcceptInvitationIdView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    throttle_classes = [InvitationRespondThrottle]

    def post(self, request, invitation_id):
        try:
            invitation, membership = accept_invitation_by_id(request.user, invitation_id)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(
            {
                "detail": "Invitation accepted.",
                "workspace_type": invitation.workspace_type,
                "workspace_id": str(invitation.workspace.pk),
                "role": membership.role,
            },
            status=status.HTTP_200_OK,
        )


class DeclineInvitationIdView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    throttle_classes = [InvitationRespondThrottle]

    def post(self, request, invitation_id):
        try:
            decline_invitation_by_id(request.user, invitation_id)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response({"detail": "Invitation declined."}, status=status.HTTP_200_OK)

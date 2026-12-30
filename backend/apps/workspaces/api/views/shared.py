"""Shared view helpers for Farm and Business workspace management endpoints."""

from __future__ import annotations

import logging

from django.conf import settings
from django.core.exceptions import (
    PermissionDenied as DjangoPermissionDenied,
    ValidationError as DjangoValidationError,
)
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, NotFound
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAuthenticatedAndEmailVerified
from apps.common.storage import StorageError
from apps.workspaces.api.helpers import validation_error_response
from apps.workspaces.api.serializers.memberships import (
    InvitationCreateSerializer,
    MemberRoleUpdateSerializer,
    WorkspaceInvitationSerializer,
    WorkspaceMemberSerializer,
)
from apps.workspaces.api.serializers.verification import (
    VerificationDocumentSerializer,
    VerificationDocumentUploadSerializer,
)
from apps.workspaces.api.serializers.workspaces import WorkspaceMediaUploadSerializer
from apps.workspaces.api.throttles import (
    WorkspaceInviteThrottle,
    WorkspaceMediaUploadThrottle,
)
from apps.workspaces.models import VerificationDocument, WorkspaceInvitation
from apps.workspaces.selectors.workspace_selectors import (
    get_business_for_member,
    get_farm_for_member,
    get_membership_model,
    is_farm_workspace,
    list_verification_documents,
    list_workspace_invitations,
    list_workspace_members,
)
from apps.workspaces.services.membership_service import (
    create_invitation,
    leave_workspace,
    remove_member,
    revoke_invitation,
    update_member_role,
)
from apps.workspaces.services.verification_service import (
    delete_verification_document,
    upload_verification_document,
)
from apps.workspaces.services.workspace_service import (
    delete_workspace_media,
    update_workspace_media,
)

logger = logging.getLogger(__name__)


def resolve_member_workspace(user, workspace_kind: str, workspace_id):
    if workspace_kind == "farm":
        workspace, membership = get_farm_for_member(user, workspace_id)
    else:
        workspace, membership = get_business_for_member(user, workspace_id)
    if workspace is None or membership is None:
        raise NotFound("Workspace not found.")
    return workspace, membership


class BaseWorkspaceMediaView(APIView):
    """Upload or remove logo/cover images stored privately in RustFS."""

    permission_classes = [IsAuthenticatedAndEmailVerified]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [WorkspaceMediaUploadThrottle]
    workspace_kind = "farm"
    media_field = "logo_key"
    serializer_class = None

    def patch(self, request, workspace_id):
        workspace, membership = resolve_member_workspace(
            request.user, self.workspace_kind, workspace_id
        )
        serializer = WorkspaceMediaUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        max_bytes = (
            settings.WORKSPACE_LOGO_MAX_BYTES
            if self.media_field == "logo_key"
            else settings.WORKSPACE_COVER_MAX_BYTES
        )
        try:
            updated = update_workspace_media(
                request.user,
                workspace,
                field_name=self.media_field,
                uploaded_file=serializer.validated_data["file"],
                max_bytes=max_bytes,
            )
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        except StorageError:
            logger.exception("Workspace media upload failed")
            return Response(
                {"detail": "Could not store image. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            self.serializer_class(updated, context={"membership": membership}).data,
            status=status.HTTP_200_OK,
        )

    def delete(self, request, workspace_id):
        workspace, membership = resolve_member_workspace(
            request.user, self.workspace_kind, workspace_id
        )
        try:
            updated = delete_workspace_media(
                request.user,
                workspace,
                field_name=self.media_field,
            )
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(
            self.serializer_class(updated, context={"membership": membership}).data,
            status=status.HTTP_200_OK,
        )


class BaseWorkspaceMembersView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    workspace_kind = "farm"

    def get(self, request, workspace_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        members = list_workspace_members(workspace)
        return Response(WorkspaceMemberSerializer(members, many=True).data)


class BaseWorkspaceMemberDetailView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    workspace_kind = "farm"

    def patch(self, request, workspace_id, membership_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        model = get_membership_model(workspace)
        target = get_object_or_404(model, pk=membership_id, workspace=workspace)
        serializer = MemberRoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            updated = update_member_role(
                request.user, workspace, target, serializer.validated_data["role"]
            )
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(WorkspaceMemberSerializer(updated).data)

    def delete(self, request, workspace_id, membership_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        model = get_membership_model(workspace)
        target = get_object_or_404(model, pk=membership_id, workspace=workspace)

        try:
            remove_member(request.user, workspace, target)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(status=status.HTTP_204_NO_CONTENT)


class BaseWorkspaceLeaveView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    workspace_kind = "farm"

    def post(self, request, workspace_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        try:
            leave_workspace(request.user, workspace)
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        return Response({"detail": "You have left the workspace."}, status=status.HTTP_200_OK)


class BaseWorkspaceInvitationsView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    throttle_classes = [WorkspaceInviteThrottle]
    workspace_kind = "farm"

    def get_throttles(self):
        if self.request.method == "GET":
            return []
        return super().get_throttles()

    def get(self, request, workspace_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        invitations = list_workspace_invitations(workspace)
        return Response(WorkspaceInvitationSerializer(invitations, many=True).data)

    def post(self, request, workspace_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        serializer = InvitationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            invitation = create_invitation(
                request.user,
                workspace,
                email=serializer.validated_data["email"],
                role=serializer.validated_data["role"],
            )
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(
            WorkspaceInvitationSerializer(invitation).data,
            status=status.HTTP_201_CREATED,
        )


class BaseWorkspaceInvitationDetailView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    workspace_kind = "farm"

    def delete(self, request, workspace_id, invitation_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        ws_filter = (
            {"farm_workspace": workspace}
            if is_farm_workspace(workspace)
            else {"business_workspace": workspace}
        )
        invitation = get_object_or_404(WorkspaceInvitation, pk=invitation_id, **ws_filter)

        try:
            revoke_invitation(request.user, invitation)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(status=status.HTTP_204_NO_CONTENT)


class BaseWorkspaceVerificationDocsView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [WorkspaceMediaUploadThrottle]
    workspace_kind = "farm"

    def get_throttles(self):
        if self.request.method == "GET":
            return []
        return super().get_throttles()

    def get(self, request, workspace_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        docs = list_verification_documents(workspace)
        return Response(VerificationDocumentSerializer(docs, many=True).data)

    def post(self, request, workspace_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        serializer = VerificationDocumentUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            doc = upload_verification_document(
                request.user,
                workspace,
                document_type=serializer.validated_data["document_type"],
                uploaded_file=serializer.validated_data["file"],
                caption=serializer.validated_data.get("caption", ""),
            )
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)
        except StorageError:
            logger.exception("Verification doc upload failed")
            return Response(
                {"detail": "Could not store verification image. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            VerificationDocumentSerializer(doc).data,
            status=status.HTTP_201_CREATED,
        )


class BaseWorkspaceVerificationDocDetailView(APIView):
    permission_classes = [IsAuthenticatedAndEmailVerified]
    workspace_kind = "farm"

    def delete(self, request, workspace_id, doc_id):
        workspace, _ = resolve_member_workspace(request.user, self.workspace_kind, workspace_id)
        ws_filter = (
            {"farm_workspace": workspace}
            if is_farm_workspace(workspace)
            else {"business_workspace": workspace}
        )
        doc = get_object_or_404(VerificationDocument, pk=doc_id, **ws_filter)

        try:
            delete_verification_document(request.user, workspace, doc)
        except DjangoPermissionDenied as exc:
            raise PermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            return validation_error_response(exc)

        return Response(status=status.HTTP_204_NO_CONTENT)

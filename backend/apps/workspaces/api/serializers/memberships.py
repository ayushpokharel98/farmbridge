"""Serializers for workspace memberships and invitations."""

from __future__ import annotations

from rest_framework import serializers

from apps.common.ip import mask_email
from apps.workspaces.models import InvitableRole, WorkspaceInvitation


class WorkspaceMemberSerializer(serializers.Serializer):
    id = serializers.UUIDField(read_only=True)
    user_id = serializers.UUIDField(source="user.id", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    role = serializers.CharField(read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    created_at = serializers.DateTimeField(read_only=True)


class MemberRoleUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=InvitableRole.choices)


class InvitationCreateSerializer(serializers.Serializer):
    email = serializers.EmailField(trim_whitespace=True, max_length=254)
    role = serializers.ChoiceField(choices=InvitableRole.choices, default=InvitableRole.MEMBER)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


class WorkspaceInvitationSerializer(serializers.ModelSerializer):
    invited_by_name = serializers.SerializerMethodField()
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    is_actionable = serializers.BooleanField(read_only=True)

    class Meta:
        model = WorkspaceInvitation
        fields = [
            "id",
            "email",
            "role",
            "role_display",
            "status",
            "invited_by_name",
            "is_actionable",
            "expires_at",
            "responded_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_invited_by_name(self, obj: WorkspaceInvitation) -> str:
        return obj.invited_by.full_name or obj.invited_by.email


class PublicInvitationPreviewSerializer(serializers.ModelSerializer):
    """Non-sensitive preview shown to invitees opening an email link before login."""

    workspace_name = serializers.SerializerMethodField()
    workspace_type = serializers.CharField(read_only=True)
    inviter_name = serializers.SerializerMethodField()
    masked_email = serializers.SerializerMethodField()
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    is_actionable = serializers.BooleanField(read_only=True)

    class Meta:
        model = WorkspaceInvitation
        fields = [
            "id",
            "workspace_name",
            "workspace_type",
            "inviter_name",
            "masked_email",
            "role",
            "role_display",
            "status",
            "is_actionable",
            "expires_at",
        ]
        read_only_fields = fields

    def get_workspace_name(self, obj: WorkspaceInvitation) -> str:
        ws = obj.workspace
        return ws.name if ws else ""

    def get_inviter_name(self, obj: WorkspaceInvitation) -> str:
        return obj.invited_by.full_name or obj.invited_by.email

    def get_masked_email(self, obj: WorkspaceInvitation) -> str:
        return mask_email(obj.email)

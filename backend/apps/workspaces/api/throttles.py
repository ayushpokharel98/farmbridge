"""User-scoped rate-limit throttles for workspace creation, invites, and uploads."""

from __future__ import annotations

from rest_framework.throttling import UserRateThrottle


class WorkspaceCreateThrottle(UserRateThrottle):
    scope = "workspace_create"


class WorkspaceInviteThrottle(UserRateThrottle):
    scope = "workspace_invite"


class WorkspaceMediaUploadThrottle(UserRateThrottle):
    scope = "workspace_media_upload"


class InvitationRespondThrottle(UserRateThrottle):
    scope = "invitation_respond"

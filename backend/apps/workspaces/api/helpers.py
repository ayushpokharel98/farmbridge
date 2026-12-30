"""Helper exceptions and role-checking utilities for workspace API views."""

from __future__ import annotations

from django.core.exceptions import (
    PermissionDenied as DjangoPermissionDenied,
    ValidationError as DjangoValidationError,
)
from rest_framework import status
from rest_framework.response import Response

from apps.workspaces.models import WorkspaceRole
from apps.workspaces.selectors.workspace_selectors import get_workspace_membership


def require_workspace_role(workspace, user, allowed_roles: tuple[str, ...]) -> None:
    membership = get_workspace_membership(workspace, user)
    if not membership or membership.role not in allowed_roles:
        raise DjangoPermissionDenied("You do not have permission to perform this action.")


def is_manager_or_owner(membership) -> bool:
    return bool(membership and membership.role in (WorkspaceRole.OWNER, WorkspaceRole.MANAGER))


def validation_error_response(exc: DjangoValidationError) -> Response:
    if hasattr(exc, "message_dict"):
        return Response(exc.message_dict, status=status.HTTP_400_BAD_REQUEST)
    return Response({"detail": exc.messages[0] if exc.messages else str(exc)}, status=status.HTTP_400_BAD_REQUEST)

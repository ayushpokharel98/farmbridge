"""Transactional workspace membership and SHA-256 hashed invitation services."""

from __future__ import annotations

import hashlib
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone

from apps.users.models import CustomUser
from apps.users.selectors.user_selector import is_user_email_verified
from apps.workspaces.models import (
    BusinessMembership,
    FarmMembership,
    FarmWorkspace,
    InvitableRole,
    InvitationStatus,
    WorkspaceInvitation,
    WorkspaceRole,
)
from apps.workspaces.selectors.workspace_selectors import get_membership_model, get_workspace_membership
from apps.workspaces.services.email_service import queue_workspace_invitation_email

logger = logging.getLogger(__name__)


def hash_invite_token(raw_token: str) -> str:
    return hashlib.sha256((raw_token or "").strip().encode("utf-8")).hexdigest()


def _workspace_filter(workspace) -> dict:
    return (
        {"farm_workspace": workspace}
        if isinstance(workspace, FarmWorkspace)
        else {"business_workspace": workspace}
    )


def _workspace_type_label(workspace) -> str:
    return "Farm Workspace" if isinstance(workspace, FarmWorkspace) else "Business Buyer Workspace"


@transaction.atomic
def create_invitation(
    actor: CustomUser,
    workspace,
    *,
    email: str,
    role: str,
) -> WorkspaceInvitation:
    """Create a 7-day hashed email invitation and queue notification email on commit."""
    membership = get_workspace_membership(workspace, actor)
    if not membership or membership.role not in (WorkspaceRole.OWNER, WorkspaceRole.MANAGER):
        raise PermissionDenied("Only workspace owners or managers can invite team members.")
    if role not in InvitableRole.values:
        raise ValidationError({"role": "Invited role must be manager or member."})
    if role == InvitableRole.MANAGER and membership.role != WorkspaceRole.OWNER:
        raise PermissionDenied("Only the workspace owner can invite a manager.")

    normalized_email = (email or "").strip().lower()
    if not normalized_email:
        raise ValidationError({"email": "Email address is required."})

    membership_model = get_membership_model(workspace)
    if membership_model.objects.filter(
        workspace=workspace, user__email__iexact=normalized_email
    ).exists():
        raise ValidationError({"email": "This user is already a member of this workspace."})

    ws_filter = _workspace_filter(workspace)
    # Supersede any prior pending invitation for the same workspace & email.
    WorkspaceInvitation.objects.filter(
        **ws_filter,
        email__iexact=normalized_email,
        status=InvitationStatus.PENDING,
    ).update(status=InvitationStatus.REVOKED, responded_at=timezone.now())

    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_invite_token(raw_token)
    expires_at = timezone.now() + timedelta(days=settings.WORKSPACE_INVITE_EXPIRY_DAYS)

    invitation = WorkspaceInvitation.objects.create(
        **ws_filter,
        email=normalized_email,
        role=role,
        token_hash=token_hash,
        invited_by=actor,
        status=InvitationStatus.PENDING,
        expires_at=expires_at,
    )

    queue_workspace_invitation_email(
        to_email=normalized_email,
        workspace_name=workspace.name,
        workspace_type_label=_workspace_type_label(workspace),
        inviter_name=actor.full_name or actor.email,
        role_label=invitation.get_role_display(),
        raw_token=raw_token,
        expires_at=expires_at,
    )

    logger.info(
        "Created workspace invitation id=%s workspace_type=%s workspace_id=%s role=%s",
        invitation.pk,
        invitation.workspace_type,
        workspace.pk,
        role,
    )
    return invitation


@transaction.atomic
def revoke_invitation(actor: CustomUser, invitation: WorkspaceInvitation) -> WorkspaceInvitation:
    """Revoke a pending invitation (owner or manager only)."""
    workspace = invitation.workspace
    membership = get_workspace_membership(workspace, actor)
    if not membership or membership.role not in (WorkspaceRole.OWNER, WorkspaceRole.MANAGER):
        raise PermissionDenied("Only workspace owners or managers can revoke invitations.")
    if invitation.role == InvitableRole.MANAGER and membership.role != WorkspaceRole.OWNER:
        raise PermissionDenied("Only the workspace owner can revoke a manager invitation.")

    locked = WorkspaceInvitation.objects.select_for_update().get(pk=invitation.pk)
    if locked.status != InvitationStatus.PENDING:
        raise ValidationError({"detail": "Only pending invitations can be revoked."})

    locked.status = InvitationStatus.REVOKED
    locked.responded_at = timezone.now()
    locked.save(update_fields=["status", "responded_at", "updated_at"])
    logger.info("Revoked workspace invitation id=%s by user_id=%s", locked.pk, actor.pk)
    return locked


def inspect_invitation_by_token(raw_token: str) -> WorkspaceInvitation | None:
    """Look up an invitation by raw token hash and refresh expired status if needed."""
    if not raw_token:
        return None
    token_hash = hash_invite_token(raw_token)
    invitation = (
        WorkspaceInvitation.objects.select_related(
            "farm_workspace", "business_workspace", "invited_by"
        )
        .filter(token_hash=token_hash)
        .first()
    )
    if invitation and invitation.status == InvitationStatus.PENDING and invitation.is_expired:
        invitation.status = InvitationStatus.EXPIRED
        invitation.save(update_fields=["status", "updated_at"])
    return invitation


def _accept_locked_invitation(
    user: CustomUser, locked: WorkspaceInvitation
) -> tuple[WorkspaceInvitation, FarmMembership | BusinessMembership]:
    if not is_user_email_verified(user):
        raise PermissionDenied("Please verify your email address before accepting an invitation.")
    if user.email.strip().lower() != locked.email.strip().lower():
        raise PermissionDenied("This invitation was sent to a different email address.")
    if locked.status == InvitationStatus.PENDING and locked.is_expired:
        locked.status = InvitationStatus.EXPIRED
        locked.save(update_fields=["status", "updated_at"])
        return locked, None
    if locked.status != InvitationStatus.PENDING:
        raise ValidationError({"detail": f"This invitation is already {locked.status}."})

    workspace = locked.workspace
    membership_model = get_membership_model(workspace)
    membership, _ = membership_model.objects.get_or_create(
        workspace=workspace,
        user=user,
        defaults={
            "role": locked.role,
            "invited_by": locked.invited_by,
        },
    )

    locked.status = InvitationStatus.ACCEPTED
    locked.responded_at = timezone.now()
    locked.save(update_fields=["status", "responded_at", "updated_at"])
    logger.info(
        "Accepted invitation id=%s user_id=%s workspace_type=%s workspace_id=%s",
        locked.pk,
        user.pk,
        locked.workspace_type,
        workspace.pk,
    )
    return locked, membership


def _decline_locked_invitation(user: CustomUser, locked: WorkspaceInvitation) -> WorkspaceInvitation:
    if user.email.strip().lower() != locked.email.strip().lower():
        raise PermissionDenied("This invitation was sent to a different email address.")
    if locked.status == InvitationStatus.PENDING and locked.is_expired:
        locked.status = InvitationStatus.EXPIRED
        locked.save(update_fields=["status", "updated_at"])
        return locked
    if locked.status != InvitationStatus.PENDING:
        raise ValidationError({"detail": f"This invitation is already {locked.status}."})

    locked.status = InvitationStatus.DECLINED
    locked.responded_at = timezone.now()
    locked.save(update_fields=["status", "responded_at", "updated_at"])
    logger.info("Declined invitation id=%s user_id=%s", locked.pk, user.pk)
    return locked


def accept_invitation_by_token(
    user: CustomUser, raw_token: str
) -> tuple[WorkspaceInvitation, FarmMembership | BusinessMembership]:
    token_hash = hash_invite_token(raw_token)
    with transaction.atomic():
        locked = (
            WorkspaceInvitation.objects.select_for_update(of=("self",))
            .select_related("farm_workspace", "business_workspace", "invited_by")
            .filter(token_hash=token_hash)
            .first()
        )
        if not locked:
            raise ValidationError({"detail": "Invitation not found."})
        invitation, membership = _accept_locked_invitation(user, locked)
    if membership is None:
        raise ValidationError({"detail": "This invitation has expired."})
    return invitation, membership


def accept_invitation_by_id(
    user: CustomUser, invitation_id
) -> tuple[WorkspaceInvitation, FarmMembership | BusinessMembership]:
    with transaction.atomic():
        locked = (
            WorkspaceInvitation.objects.select_for_update(of=("self",))
            .select_related("farm_workspace", "business_workspace", "invited_by")
            .filter(pk=invitation_id)
            .first()
        )
        if not locked:
            raise ValidationError({"detail": "Invitation not found."})
        invitation, membership = _accept_locked_invitation(user, locked)
    if membership is None:
        raise ValidationError({"detail": "This invitation has expired."})
    return invitation, membership


def decline_invitation_by_token(user: CustomUser, raw_token: str) -> WorkspaceInvitation:
    token_hash = hash_invite_token(raw_token)
    with transaction.atomic():
        locked = (
            WorkspaceInvitation.objects.select_for_update()
            .filter(token_hash=token_hash)
            .first()
        )
        if not locked:
            raise ValidationError({"detail": "Invitation not found."})
        result = _decline_locked_invitation(user, locked)
    if result.status == InvitationStatus.EXPIRED:
        raise ValidationError({"detail": "This invitation has expired."})
    return result


def decline_invitation_by_id(user: CustomUser, invitation_id) -> WorkspaceInvitation:
    with transaction.atomic():
        locked = (
            WorkspaceInvitation.objects.select_for_update()
            .filter(pk=invitation_id)
            .first()
        )
        if not locked:
            raise ValidationError({"detail": "Invitation not found."})
        result = _decline_locked_invitation(user, locked)
    if result.status == InvitationStatus.EXPIRED:
        raise ValidationError({"detail": "This invitation has expired."})
    return result


@transaction.atomic
def update_member_role(
    actor: CustomUser,
    workspace,
    target_membership: FarmMembership | BusinessMembership,
    new_role: str,
):
    """Change a member's role (owner only for role changes; protects last owner)."""
    actor_membership = get_workspace_membership(workspace, actor)
    if not actor_membership or actor_membership.role != WorkspaceRole.OWNER:
        raise PermissionDenied("Only the workspace owner can change member roles.")
    if new_role not in InvitableRole.values:
        raise ValidationError({"role": "Role must be manager or member."})

    model = get_membership_model(workspace)
    locked = model.objects.select_for_update().get(pk=target_membership.pk, workspace=workspace)
    if locked.role == WorkspaceRole.OWNER:
        raise ValidationError({"detail": "The workspace owner role cannot be demoted."})

    locked.role = new_role
    locked.save(update_fields=["role", "updated_at"])
    logger.info(
        "Updated membership id=%s role=%s by user_id=%s",
        locked.pk,
        new_role,
        actor.pk,
    )
    return locked


@transaction.atomic
def remove_member(
    actor: CustomUser,
    workspace,
    target_membership: FarmMembership | BusinessMembership,
) -> None:
    """Remove a member from a workspace with strict last-owner protection."""
    actor_membership = get_workspace_membership(workspace, actor)
    if not actor_membership or actor_membership.role not in (
        WorkspaceRole.OWNER,
        WorkspaceRole.MANAGER,
    ):
        raise PermissionDenied("Only workspace owners or managers can remove members.")

    model = get_membership_model(workspace)
    locked = model.objects.select_for_update().get(pk=target_membership.pk, workspace=workspace)

    if locked.role == WorkspaceRole.OWNER:
        raise ValidationError({"detail": "Cannot remove the sole workspace owner."})
    if locked.role == WorkspaceRole.MANAGER and actor_membership.role != WorkspaceRole.OWNER:
        raise PermissionDenied("Only the workspace owner can remove a manager.")

    locked.delete()
    logger.info("Removed membership id=%s by user_id=%s", target_membership.pk, actor.pk)


@transaction.atomic
def leave_workspace(user: CustomUser, workspace) -> None:
    """Allow a non-owner member to voluntarily leave a workspace."""
    model = get_membership_model(workspace)
    locked = model.objects.select_for_update().filter(workspace=workspace, user=user).first()
    if not locked:
        raise ValidationError({"detail": "You are not a member of this workspace."})
    if locked.role == WorkspaceRole.OWNER:
        raise ValidationError({"detail": "The sole owner cannot leave the workspace."})
    locked.delete()
    logger.info("User id=%s left workspace id=%s", user.pk, workspace.pk)

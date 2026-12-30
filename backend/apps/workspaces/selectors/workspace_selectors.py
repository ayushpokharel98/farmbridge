"""Selectors for authenticated workspace participation, members, invites, and docs."""

from __future__ import annotations

from uuid import UUID

from django.db.models import QuerySet
from django.utils import timezone

from apps.workspaces.models import (
    BusinessBuyerWorkspace,
    BusinessMembership,
    FarmMembership,
    FarmWorkspace,
    IndividualBuyerProfile,
    InvitationStatus,
    VerificationDocument,
    WorkspaceInvitation,
    WorkspaceRole,
)


def is_farm_workspace(workspace) -> bool:
    return isinstance(workspace, FarmWorkspace)


def get_membership_model(workspace):
    return FarmMembership if is_farm_workspace(workspace) else BusinessMembership


def get_workspace_membership(workspace, user) -> FarmMembership | BusinessMembership | None:
    if not user or not user.is_authenticated:
        return None
    model = get_membership_model(workspace)
    return model.objects.select_related("user", "workspace").filter(workspace=workspace, user=user).first()


def get_farm_for_member(user, farm_id: UUID | str) -> tuple[FarmWorkspace, FarmMembership] | tuple[None, None]:
    membership = (
        FarmMembership.objects.select_related("workspace", "user")
        .filter(workspace_id=farm_id, user=user)
        .first()
    )
    if not membership:
        return None, None
    return membership.workspace, membership


def get_business_for_member(
    user, business_id: UUID | str
) -> tuple[BusinessBuyerWorkspace, BusinessMembership] | tuple[None, None]:
    membership = (
        BusinessMembership.objects.select_related("workspace", "user")
        .filter(workspace_id=business_id, user=user)
        .first()
    )
    if not membership:
        return None, None
    return membership.workspace, membership


def list_workspace_members(workspace) -> QuerySet:
    model = get_membership_model(workspace)
    return (
        model.objects.select_related("user", "user__profile", "invited_by")
        .filter(workspace=workspace)
        .order_by("created_at")
    )


def list_workspace_invitations(workspace) -> QuerySet[WorkspaceInvitation]:
    filter_kwargs = (
        {"farm_workspace": workspace}
        if is_farm_workspace(workspace)
        else {"business_workspace": workspace}
    )
    return (
        WorkspaceInvitation.objects.select_related("invited_by", "farm_workspace", "business_workspace")
        .filter(**filter_kwargs)
        .order_by("-created_at")
    )


def list_verification_documents(workspace) -> QuerySet[VerificationDocument]:
    filter_kwargs = (
        {"farm_workspace": workspace}
        if is_farm_workspace(workspace)
        else {"business_workspace": workspace}
    )
    return (
        VerificationDocument.objects.select_related("uploaded_by", "reviewed_by")
        .filter(**filter_kwargs)
        .order_by("-created_at")
    )


def list_pending_invitations_for_user(user) -> QuerySet[WorkspaceInvitation]:
    if not user or not user.is_authenticated or not user.email:
        return WorkspaceInvitation.objects.none()
    return (
        WorkspaceInvitation.objects.select_related("invited_by", "farm_workspace", "business_workspace")
        .filter(
            email__iexact=user.email.strip().lower(),
            status=InvitationStatus.PENDING,
            expires_at__gt=timezone.now(),
        )
        .order_by("-created_at")
    )


def get_user_participation_summary(user) -> dict:
    """Fetch all farm/business memberships, individual buyer profile, and pending invites."""
    farm_memberships = list(
        FarmMembership.objects.select_related("workspace")
        .filter(user=user)
        .order_by("-role", "-created_at")
    )
    business_memberships = list(
        BusinessMembership.objects.select_related("workspace")
        .filter(user=user)
        .order_by("-role", "-created_at")
    )
    individual_buyer = IndividualBuyerProfile.objects.filter(user=user).first()
    pending_invitations = list(list_pending_invitations_for_user(user))

    owns_farm = any(m.role == WorkspaceRole.OWNER for m in farm_memberships)
    owns_business = any(m.role == WorkspaceRole.OWNER for m in business_memberships)

    return {
        "farm_memberships": farm_memberships,
        "business_memberships": business_memberships,
        "individual_buyer": individual_buyer,
        "pending_invitations": pending_invitations,
        "can_create_farm": not owns_farm,
        "can_create_business": not owns_business,
    }

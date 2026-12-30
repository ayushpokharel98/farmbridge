"""Explicit workspace membership models with ownership-cap DB constraints."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimestampedModel
from apps.workspaces.models.base import WorkspaceRole


class FarmMembership(TimestampedModel):
    """Connects a user to a FarmWorkspace with an explicit role.

    Database constraints guarantee each user owns at most 1 FarmWorkspace
    and each FarmWorkspace has at most 1 owner, while allowing unlimited
    manager/member memberships via invitation.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(
        "workspaces.FarmWorkspace",
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="farm_memberships",
    )
    role = models.CharField(
        max_length=16,
        choices=WorkspaceRole.choices,
        default=WorkspaceRole.MEMBER,
        db_index=True,
    )
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    class Meta:
        verbose_name = "farm membership"
        verbose_name_plural = "farm memberships"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["workspace", "user"],
                name="unique_farm_membership_per_user",
            ),
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(role=WorkspaceRole.OWNER),
                name="unique_farm_owner_per_user",
            ),
            models.UniqueConstraint(
                fields=["workspace"],
                condition=Q(role=WorkspaceRole.OWNER),
                name="unique_owner_per_farm_workspace",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user.email} -> {self.workspace.name} ({self.role})"


class BusinessMembership(TimestampedModel):
    """Connects a user to a BusinessBuyerWorkspace with an explicit role.

    Database constraints guarantee each user owns at most 1 BusinessBuyerWorkspace
    and each BusinessBuyerWorkspace has at most 1 owner, while allowing unlimited
    manager/member memberships via invitation.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(
        "workspaces.BusinessBuyerWorkspace",
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="business_memberships",
    )
    role = models.CharField(
        max_length=16,
        choices=WorkspaceRole.choices,
        default=WorkspaceRole.MEMBER,
        db_index=True,
    )
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    class Meta:
        verbose_name = "business membership"
        verbose_name_plural = "business memberships"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["workspace", "user"],
                name="unique_business_membership_per_user",
            ),
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(role=WorkspaceRole.OWNER),
                name="unique_business_owner_per_user",
            ),
            models.UniqueConstraint(
                fields=["workspace"],
                condition=Q(role=WorkspaceRole.OWNER),
                name="unique_owner_per_business_workspace",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user.email} -> {self.workspace.name} ({self.role})"

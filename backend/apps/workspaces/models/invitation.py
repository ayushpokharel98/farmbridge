"""Email-based workspace invitation model with SHA-256 hashed tokens."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower
from django.utils import timezone

from apps.common.models import TimestampedModel
from apps.workspaces.models.base import InvitableRole


class InvitationStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    ACCEPTED = "accepted", "Accepted"
    DECLINED = "declined", "Declined"
    REVOKED = "revoked", "Revoked"
    EXPIRED = "expired", "Expired"


class WorkspaceInvitation(TimestampedModel):
    """Single-use invitation to join either a FarmWorkspace or BusinessBuyerWorkspace."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    farm_workspace = models.ForeignKey(
        "workspaces.FarmWorkspace",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="invitations",
    )
    business_workspace = models.ForeignKey(
        "workspaces.BusinessBuyerWorkspace",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="invitations",
    )
    email = models.EmailField(max_length=254, db_index=True)
    role = models.CharField(
        max_length=16,
        choices=InvitableRole.choices,
        default=InvitableRole.MEMBER,
    )
    token_hash = models.CharField(max_length=64, unique=True)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_workspace_invitations",
    )
    status = models.CharField(
        max_length=16,
        choices=InvitationStatus.choices,
        default=InvitationStatus.PENDING,
        db_index=True,
    )
    expires_at = models.DateTimeField()
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "workspace invitation"
        verbose_name_plural = "workspace invitations"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(farm_workspace__isnull=False, business_workspace__isnull=True)
                    | Q(farm_workspace__isnull=True, business_workspace__isnull=False)
                ),
                name="invitation_exactly_one_workspace",
            ),
            models.UniqueConstraint(
                "farm_workspace",
                Lower("email"),
                condition=Q(
                    farm_workspace__isnull=False,
                    status=InvitationStatus.PENDING,
                ),
                name="unique_pending_farm_invite_ci",
            ),
            models.UniqueConstraint(
                "business_workspace",
                Lower("email"),
                condition=Q(
                    business_workspace__isnull=False,
                    status=InvitationStatus.PENDING,
                ),
                name="unique_pending_business_invite_ci",
            ),
        ]

    @property
    def workspace(self):
        return self.farm_workspace if self.farm_workspace_id else self.business_workspace

    @property
    def workspace_type(self) -> str:
        return "farm" if self.farm_workspace_id else "business"

    @property
    def is_expired(self) -> bool:
        return timezone.now() >= self.expires_at

    @property
    def is_actionable(self) -> bool:
        return self.status == InvitationStatus.PENDING and not self.is_expired

    def save(self, *args, **kwargs) -> None:
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"Invite({self.email} -> {self.workspace} [{self.status}])"

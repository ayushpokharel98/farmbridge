"""Private verification document model for Verified Farm / Verified Business badges."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimestampedModel


class VerificationDocumentType(models.TextChoices):
    CITIZENSHIP_FRONT = "citizenship_front", "Citizenship (Front)"
    CITIZENSHIP_BACK = "citizenship_back", "Citizenship (Back)"
    BUSINESS_REGISTRATION = "business_registration", "Business Registration"
    PAN_CERTIFICATE = "pan_certificate", "PAN / VAT Certificate"
    FARM_PHOTO = "farm_photo", "Farm Photo"
    OTHER = "other", "Other Supporting Image"


class DocumentReviewStatus(models.TextChoices):
    PENDING = "pending", "Pending Review"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class VerificationDocument(TimestampedModel):
    """Image-only verification document stored privately in RustFS."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    farm_workspace = models.ForeignKey(
        "workspaces.FarmWorkspace",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="verification_documents",
    )
    business_workspace = models.ForeignKey(
        "workspaces.BusinessBuyerWorkspace",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="verification_documents",
    )
    document_type = models.CharField(
        max_length=32,
        choices=VerificationDocumentType.choices,
    )
    document_key = models.CharField(max_length=512)
    caption = models.CharField(max_length=255, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="uploaded_verification_documents",
    )
    status = models.CharField(
        max_length=16,
        choices=DocumentReviewStatus.choices,
        default=DocumentReviewStatus.PENDING,
        db_index=True,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_verification_documents",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(max_length=1000, blank=True)

    class Meta:
        verbose_name = "verification document"
        verbose_name_plural = "verification documents"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(farm_workspace__isnull=False, business_workspace__isnull=True)
                    | Q(farm_workspace__isnull=True, business_workspace__isnull=False)
                ),
                name="verification_doc_exactly_one_workspace",
            ),
        ]

    @property
    def workspace(self):
        return self.farm_workspace if self.farm_workspace_id else self.business_workspace

    def save(self, *args, **kwargs) -> None:
        if self.caption:
            self.caption = self.caption.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"Doc({self.get_document_type_display()} -> {self.workspace} [{self.status}])"

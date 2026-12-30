"""Verification document upload and admin badge review services (images only)."""

from __future__ import annotations

import logging

from django.conf import settings
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone

from apps.common.image_validation import validate_and_sanitize_image
from apps.common.storage import generate_object_key, upload_bytes
from apps.common.tasks import delete_storage_object_task
from apps.workspaces.models import (
    DocumentReviewStatus,
    FarmWorkspace,
    VerificationDocument,
    VerificationDocumentType,
    VerificationStatus,
    WorkspaceRole,
)
from apps.workspaces.selectors.workspace_selectors import get_workspace_membership
from apps.workspaces.services.email_service import (
    queue_verification_approved_email,
    queue_verification_rejected_email,
)

logger = logging.getLogger(__name__)


def _workspace_filter(workspace) -> dict:
    return (
        {"farm_workspace": workspace}
        if isinstance(workspace, FarmWorkspace)
        else {"business_workspace": workspace}
    )


def _badge_label(workspace) -> str:
    return "Verified Farm" if isinstance(workspace, FarmWorkspace) else "Verified Business"


def _require_manager_or_owner(workspace, user) -> None:
    membership = get_workspace_membership(workspace, user)
    if not membership or membership.role not in (WorkspaceRole.OWNER, WorkspaceRole.MANAGER):
        raise PermissionDenied("Only workspace owners or managers can manage verification documents.")


def upload_verification_document(
    actor,
    workspace,
    *,
    document_type: str,
    uploaded_file,
    caption: str = "",
) -> VerificationDocument:
    """Validate an image-only verification doc, upload to RustFS, and mark pending review."""
    _require_manager_or_owner(workspace, actor)

    if document_type not in VerificationDocumentType.values:
        raise ValidationError({"document_type": "Select a valid document type."})

    # Strict image-only validation (JPEG/PNG/WebP, EXIF stripped, max 10 MiB).
    sanitized = validate_and_sanitize_image(
        uploaded_file,
        max_bytes=settings.WORKSPACE_VERIFICATION_DOC_MAX_BYTES,
        min_dimension=64,
        max_dimension=4096,
    )

    ws_filter = _workspace_filter(workspace)
    active_count = VerificationDocument.objects.filter(
        **ws_filter,
        status__in=[DocumentReviewStatus.PENDING, DocumentReviewStatus.APPROVED],
    ).count()
    if active_count >= settings.WORKSPACE_MAX_VERIFICATION_DOCS:
        raise ValidationError(
            {
                "detail": (
                    f"You can attach up to {settings.WORKSPACE_MAX_VERIFICATION_DOCS} "
                    "verification images per submission."
                )
            }
        )

    prefix = f"verification/{workspace.workspace_kind}/{workspace.pk}"
    object_key = generate_object_key(prefix=prefix, extension=sanitized.extension)
    upload_bytes(
        sanitized.data,
        object_key=object_key,
        content_type=sanitized.content_type,
        cache_control="private, no-store",
    )

    model_cls = type(workspace)
    try:
        with transaction.atomic():
            locked_ws = model_cls.objects.select_for_update().get(pk=workspace.pk)
            current_active = VerificationDocument.objects.filter(
                **ws_filter,
                status__in=[DocumentReviewStatus.PENDING, DocumentReviewStatus.APPROVED],
            ).count()
            if current_active >= settings.WORKSPACE_MAX_VERIFICATION_DOCS:
                raise ValidationError(
                    {
                        "detail": (
                            f"You can attach up to {settings.WORKSPACE_MAX_VERIFICATION_DOCS} "
                            "verification images per submission."
                        )
                    }
                )

            doc = VerificationDocument.objects.create(
                **ws_filter,
                document_type=document_type,
                document_key=object_key,
                caption=(caption or "").strip(),
                uploaded_by=actor,
                status=DocumentReviewStatus.PENDING,
            )

            if locked_ws.verification_status != VerificationStatus.VERIFIED:
                locked_ws.verification_status = VerificationStatus.PENDING
                locked_ws.verification_rejection_reason = ""
                locked_ws.save(
                    update_fields=[
                        "verification_status",
                        "verification_rejection_reason",
                        "updated_at",
                    ]
                )
    except Exception:
        delete_storage_object_task.delay(object_key)
        raise

    logger.info(
        "Uploaded verification doc id=%s workspace_type=%s workspace_id=%s",
        doc.pk,
        workspace.workspace_kind,
        workspace.pk,
    )
    return doc


@transaction.atomic
def delete_verification_document(actor, workspace, document: VerificationDocument) -> None:
    """Delete a pending or rejected verification doc and schedule RustFS cleanup."""
    _require_manager_or_owner(workspace, actor)

    locked = VerificationDocument.objects.select_for_update().get(pk=document.pk)
    if locked.workspace.pk != workspace.pk:
        raise PermissionDenied("Document does not belong to this workspace.")
    if locked.status == DocumentReviewStatus.APPROVED:
        raise ValidationError({"detail": "Approved verification documents cannot be deleted."})

    object_key = locked.document_key
    locked.delete()
    transaction.on_commit(lambda key=object_key: delete_storage_object_task.delay(key))

    # If no remaining pending documents and not verified, reset status appropriately.
    ws_filter = _workspace_filter(workspace)
    model_cls = type(workspace)
    locked_ws = model_cls.objects.select_for_update().get(pk=workspace.pk)
    if locked_ws.verification_status == VerificationStatus.PENDING:
        has_pending = VerificationDocument.objects.filter(
            **ws_filter, status=DocumentReviewStatus.PENDING
        ).exists()
        if not has_pending:
            locked_ws.verification_status = VerificationStatus.UNVERIFIED
            locked_ws.save(update_fields=["verification_status", "updated_at"])

    logger.info("Deleted verification doc id=%s by user_id=%s", document.pk, actor.pk)


@transaction.atomic
def approve_workspace_verification(reviewer, workspace):
    """Admin action: approve pending docs, award verified badge, and email owner."""
    now = timezone.now()
    model_cls = type(workspace)
    locked_ws = model_cls.objects.select_for_update().get(pk=workspace.pk)
    ws_filter = _workspace_filter(locked_ws)

    VerificationDocument.objects.filter(
        **ws_filter,
        status=DocumentReviewStatus.PENDING,
    ).update(
        status=DocumentReviewStatus.APPROVED,
        reviewed_by=reviewer,
        reviewed_at=now,
        rejection_reason="",
        updated_at=now,
    )

    locked_ws.verification_status = VerificationStatus.VERIFIED
    locked_ws.verified_at = now
    locked_ws.verification_rejection_reason = ""
    locked_ws.save(
        update_fields=[
            "verification_status",
            "verified_at",
            "verification_rejection_reason",
            "updated_at",
        ]
    )

    owner = locked_ws.created_by
    queue_verification_approved_email(
        to_email=owner.email,
        owner_first_name=owner.first_name,
        workspace_name=locked_ws.name,
        badge_label=_badge_label(locked_ws),
    )
    logger.info(
        "Approved verification for %s id=%s by reviewer_id=%s",
        locked_ws.workspace_kind,
        locked_ws.pk,
        reviewer.pk,
    )
    return locked_ws


@transaction.atomic
def reject_workspace_verification(reviewer, workspace, *, reason: str):
    """Admin action: reject pending docs with reason and email owner."""
    cleaned_reason = (reason or "").strip()
    if not cleaned_reason:
        raise ValidationError({"reason": "A rejection reason is required."})

    now = timezone.now()
    model_cls = type(workspace)
    locked_ws = model_cls.objects.select_for_update().get(pk=workspace.pk)
    ws_filter = _workspace_filter(locked_ws)

    VerificationDocument.objects.filter(
        **ws_filter,
        status=DocumentReviewStatus.PENDING,
    ).update(
        status=DocumentReviewStatus.REJECTED,
        reviewed_by=reviewer,
        reviewed_at=now,
        rejection_reason=cleaned_reason,
        updated_at=now,
    )

    locked_ws.verification_status = VerificationStatus.REJECTED
    locked_ws.verified_at = None
    locked_ws.verification_rejection_reason = cleaned_reason
    locked_ws.save(
        update_fields=[
            "verification_status",
            "verified_at",
            "verification_rejection_reason",
            "updated_at",
        ]
    )

    owner = locked_ws.created_by
    queue_verification_rejected_email(
        to_email=owner.email,
        owner_first_name=owner.first_name,
        workspace_name=locked_ws.name,
        rejection_reason=cleaned_reason,
    )
    logger.info(
        "Rejected verification for %s id=%s by reviewer_id=%s",
        locked_ws.workspace_kind,
        locked_ws.pk,
        reviewer.pk,
    )
    return locked_ws

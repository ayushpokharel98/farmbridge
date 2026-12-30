"""Branded transactional email helpers for workspace invitations and verification."""

from __future__ import annotations

import logging
from uuid import uuid4

from django.conf import settings
from django.db import transaction
from django.template.loader import render_to_string

from apps.common.ip import mask_email
from apps.notifications.tasks import send_transactional_email_task

logger = logging.getLogger(__name__)


def _queue_workspace_email(
    *,
    template_name: str,
    to_email: str,
    context: dict,
) -> None:
    prefix = f"workspaces/email/{template_name}"
    subject = " ".join(render_to_string(f"{prefix}_subject.txt", context).splitlines()).strip()
    subject = f"[FarmBridge] {subject}"
    text_body = render_to_string(f"{prefix}_message.txt", context).strip()
    html_body = render_to_string(f"{prefix}_message.html", context).strip()

    payload = {
        "idempotency_key": uuid4().hex,
        "template_name": template_name,
        "subject": subject,
        "text_body": text_body,
        "html_body": html_body,
        "to_email": to_email,
        "from_email": settings.DEFAULT_FROM_EMAIL,
        "headers": None,
    }

    def _dispatch() -> None:
        send_transactional_email_task.delay(**payload)
        logger.info(
            "Queued workspace email template=%s recipient=%s",
            template_name,
            mask_email(to_email),
        )

    transaction.on_commit(_dispatch)


def queue_workspace_invitation_email(
    *,
    to_email: str,
    workspace_name: str,
    workspace_type_label: str,
    inviter_name: str,
    role_label: str,
    raw_token: str,
    expires_at,
) -> None:
    invite_url = f"{settings.FRONTEND_URL.rstrip('/')}/invitations/{raw_token}"
    _queue_workspace_email(
        template_name="workspace_invitation",
        to_email=to_email,
        context={
            "workspace_name": workspace_name,
            "workspace_type_label": workspace_type_label,
            "inviter_name": inviter_name,
            "role_label": role_label,
            "invite_url": invite_url,
            "expires_at": expires_at,
        },
    )


def queue_verification_approved_email(
    *,
    to_email: str,
    owner_first_name: str,
    workspace_name: str,
    badge_label: str,
) -> None:
    workspaces_url = f"{settings.FRONTEND_URL.rstrip('/')}/workspaces"
    _queue_workspace_email(
        template_name="verification_approved",
        to_email=to_email,
        context={
            "owner_first_name": owner_first_name,
            "workspace_name": workspace_name,
            "badge_label": badge_label,
            "workspaces_url": workspaces_url,
        },
    )


def queue_verification_rejected_email(
    *,
    to_email: str,
    owner_first_name: str,
    workspace_name: str,
    rejection_reason: str,
) -> None:
    workspaces_url = f"{settings.FRONTEND_URL.rstrip('/')}/workspaces"
    _queue_workspace_email(
        template_name="verification_rejected",
        to_email=to_email,
        context={
            "owner_first_name": owner_first_name,
            "workspace_name": workspace_name,
            "rejection_reason": rejection_reason,
            "workspaces_url": workspaces_url,
        },
    )

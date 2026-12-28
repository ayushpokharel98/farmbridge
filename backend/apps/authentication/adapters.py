"""django-allauth account and headless adapters for FarmBridge."""

from __future__ import annotations

import dataclasses
import logging
from typing import Any, Optional
from uuid import uuid4

from allauth.account.adapter import DefaultAccountAdapter
from allauth.account.models import EmailAddress
from allauth.core import context as allauth_context
from allauth.headless.adapter import DefaultHeadlessAdapter
from django.db import transaction
from django.http import HttpRequest

from apps.common.ip import get_client_ip as extract_trusted_client_ip
from apps.common.ip import mask_email
from apps.notifications.tasks import send_transactional_email_task
from apps.users.services.profile_service import ensure_profile

logger = logging.getLogger(__name__)


class FarmBridgeAccountAdapter(DefaultAccountAdapter):
    """Integrates atomic profile creation, trusted client IP, and async emails."""

    def clean_email(self, email: str) -> str:
        return (super().clean_email(email) or "").strip().lower()

    def get_client_ip(self, request: HttpRequest) -> str:
        return extract_trusted_client_ip(request)

    def save_user(self, request: HttpRequest, user, form, commit: bool = True):
        user = super().save_user(request, user, form, commit=False)
        cleaned = getattr(form, "cleaned_data", {}) or {}
        if "first_name" in cleaned:
            user.first_name = cleaned["first_name"].strip()
        if "last_name" in cleaned:
            user.last_name = cleaned["last_name"].strip()
        if user.email:
            user.email = user.email.strip().lower()

        if commit:
            with transaction.atomic():
                user.save()
                ensure_profile(user)
                logger.info("Registered user_id=%s", user.pk)

        return user

    def get_user_display(self, user) -> str:
        full_name = getattr(user, "full_name", "")
        return full_name or getattr(user, "email", "")

    def send_mail(self, template_prefix: str, email: str, context: dict[str, Any]) -> None:
        request = allauth_context.request
        ctx: dict[str, Any] = {
            "request": request,
            "email": email,
        }
        ctx.update(context)

        msg = self.render_mail(template_prefix, email, ctx)
        html_body: str | None = None
        for content, mimetype in getattr(msg, "alternatives", []):
            if mimetype == "text/html":
                html_body = content
                break

        idempotency_key = uuid4().hex
        template_name = template_prefix.rsplit("/", 1)[-1]
        payload = {
            "idempotency_key": idempotency_key,
            "template_name": template_name,
            "subject": msg.subject,
            "text_body": msg.body,
            "html_body": html_body,
            "to_email": email,
            "from_email": msg.from_email,
            "headers": dict(msg.extra_headers) if msg.extra_headers else None,
        }

        def _dispatch() -> None:
            send_transactional_email_task.delay(**payload)
            logger.info(
                "Queued email template=%s recipient=%s",
                template_name,
                mask_email(email),
            )

        transaction.on_commit(_dispatch)


class FarmBridgeHeadlessAdapter(DefaultHeadlessAdapter):
    """Extends allauth Headless user payloads with FarmBridge identity fields."""

    def get_user_dataclass(self):
        def dc_field(attr: str, typ: Any, description: str, example: Any):
            return (
                attr,
                typ,
                dataclasses.field(
                    metadata={
                        "description": description,
                        "example": example,
                    }
                ),
            )

        return dataclasses.make_dataclass(
            "User",
            [
                dc_field("id", Optional[str], "The user UUID.", "00000000-0000-0000-0000-000000000000"),
                dc_field("display", str, "The display name for the user.", "Ayush Pokharel"),
                dc_field("email", Optional[str], "The primary email address.", "user@example.com"),
                dc_field("first_name", str, "First name.", "Ayush"),
                dc_field("last_name", str, "Last name.", "Pokharel"),
                dc_field("account_status", str, "Account lifecycle status.", "active"),
                dc_field(
                    "is_email_verified",
                    bool,
                    "Whether the user has a verified email address.",
                    True,
                ),
                dc_field(
                    "has_usable_password",
                    bool,
                    "Whether the account has a password set.",
                    True,
                ),
            ],
        )

    def user_as_dataclass(self, user):
        user_dc = self.get_user_dataclass()
        primary_email = EmailAddress.objects.get_primary_email(user) if user.pk else None
        is_verified = (
            EmailAddress.objects.filter(user_id=user.pk, verified=True).exists()
            if user.pk
            else False
        )
        display_name = getattr(user, "full_name", "") or (primary_email or "")
        return user_dc(
            id=str(user.pk) if user.pk else None,
            display=display_name,
            email=primary_email or getattr(user, "email", None),
            first_name=getattr(user, "first_name", ""),
            last_name=getattr(user, "last_name", ""),
            account_status=getattr(user, "account_status", "active"),
            is_email_verified=is_verified,
            has_usable_password=user.has_usable_password(),
        )

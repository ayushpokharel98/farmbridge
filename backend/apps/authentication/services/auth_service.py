"""Auth workflow helpers: verification resend superseding and session revocation."""

from __future__ import annotations

import logging

from allauth.account.models import EmailAddress, EmailConfirmation
from allauth.usersessions.models import UserSession
from django.contrib.sessions.models import Session
from django.db import transaction
from django.http import HttpRequest

from apps.common.ip import mask_email
from apps.users.models import AccountStatus

logger = logging.getLogger(__name__)


def resend_verification_email(request: HttpRequest, email: str) -> None:
    """Supersede pending confirmations and send a fresh verification link.

    Always returns without disclosing whether the address exists or is verified.
    """
    normalized = (email or "").strip().lower()
    if not normalized:
        return

    with transaction.atomic():
        email_address = (
            EmailAddress.objects.select_related("user")
            .select_for_update()
            .filter(
                email__iexact=normalized,
                verified=False,
                user__is_active=True,
                user__account_status=AccountStatus.ACTIVE,
            )
            .first()
        )
        if not email_address:
            logger.info(
                "Resend verification ignored (no unverified active account) email=%s",
                mask_email(normalized),
            )
            return

        # Invalidate all prior confirmation records so old links cannot be used.
        EmailConfirmation.objects.filter(email_address=email_address).delete()
        confirmation = EmailConfirmation.create(email_address)
        confirmation.save()
        confirmation.send(request)
        logger.info(
            "Issued replacement verification email for user_id=%s email=%s",
            email_address.user_id,
            mask_email(normalized),
        )


def revoke_all_user_sessions(user, *, exclude_session_key: str | None = None) -> int:
    """Delete tracked UserSession and Django Session rows for the given user.

    Invalidates all backing sessions for RS256 refresh tokens immediately.
    """
    if not user or not user.pk:
        return 0

    qs = UserSession.objects.filter(user=user)
    if exclude_session_key:
        qs = qs.exclude(session_key=exclude_session_key)

    session_keys = list(qs.values_list("session_key", flat=True))
    if not session_keys:
        return 0

    Session.objects.filter(session_key__in=session_keys).delete()
    deleted_count, _ = UserSession.objects.filter(session_key__in=session_keys).delete()
    logger.info(
        "Revoked %s session(s) for user_id=%s",
        len(session_keys),
        user.pk,
    )
    return max(deleted_count, len(session_keys))

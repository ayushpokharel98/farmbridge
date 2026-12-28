"""Minimal security audit and session-invalidation receivers for allauth events.

Business logic such as Profile creation is intentionally NOT performed in signals.
"""

from __future__ import annotations

import logging

from allauth.account.signals import (
    email_confirmed,
    password_changed,
    password_reset,
    user_logged_in,
    user_logged_out,
)
from django.dispatch import receiver

from apps.authentication.services.auth_service import revoke_all_user_sessions
from apps.common.ip import get_client_ip, mask_email

logger = logging.getLogger(__name__)


@receiver(password_reset)
def handle_password_reset(sender, request, user, **kwargs) -> None:
    """Revoke every active session (and refresh token) after a password reset."""
    revoke_all_user_sessions(user)
    logger.info(
        "Security event=password_reset user_id=%s ip=%s",
        user.pk,
        get_client_ip(request) if request else "unknown",
    )


@receiver(password_changed)
def handle_password_changed(sender, request, user, **kwargs) -> None:
    """Revoke other active sessions after a password change."""
    current_key = None
    if request is not None:
        if hasattr(request, "session") and request.session.session_key:
            current_key = request.session.session_key
        else:
            from allauth.headless import app_settings as headless_settings

            current_key = headless_settings.TOKEN_STRATEGY.get_session_token(request)
    revoke_all_user_sessions(user, exclude_session_key=current_key)
    logger.info(
        "Security event=password_changed user_id=%s ip=%s",
        user.pk,
        get_client_ip(request) if request else "unknown",
    )


@receiver(email_confirmed)
def handle_email_confirmed(sender, request, email_address, **kwargs) -> None:
    logger.info(
        "Security event=email_confirmed user_id=%s email=%s ip=%s",
        email_address.user_id,
        mask_email(email_address.email),
        get_client_ip(request) if request else "unknown",
    )


@receiver(user_logged_in)
def handle_user_logged_in(sender, request, user, **kwargs) -> None:
    logger.info(
        "Security event=user_logged_in user_id=%s ip=%s",
        user.pk,
        get_client_ip(request) if request else "unknown",
    )


@receiver(user_logged_out)
def handle_user_logged_out(sender, request, user, **kwargs) -> None:
    if user:
        logger.info(
            "Security event=user_logged_out user_id=%s ip=%s",
            user.pk,
            get_client_ip(request) if request else "unknown",
        )

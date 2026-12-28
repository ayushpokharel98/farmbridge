"""Celery tasks for reliable asynchronous email delivery."""

from __future__ import annotations

import logging

from celery import shared_task
from django.core.cache import cache

from apps.common.ip import mask_email
from apps.notifications.services.email_service import send_rendered_email

logger = logging.getLogger(__name__)

IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60  # 24 hours


@shared_task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_backoff_max=600,
    retry_jitter=True,
    max_retries=5,
)
def send_transactional_email_task(
    self,
    *,
    idempotency_key: str,
    template_name: str,
    subject: str,
    text_body: str,
    html_body: str | None,
    to_email: str,
    from_email: str | None = None,
    headers: dict[str, str] | None = None,
) -> bool:
    """Send a rendered transactional email with retry/backoff and idempotency.

    Never logs message bodies, verification/reset links, or raw tokens.
    """
    cache_key = f"email:sent:{idempotency_key}"
    if cache.get(cache_key):
        logger.info(
            "Skipped duplicate email template=%s recipient=%s",
            template_name,
            mask_email(to_email),
        )
        return False

    try:
        sent_count = send_rendered_email(
            subject=subject,
            text_body=text_body,
            html_body=html_body,
            to_email=to_email,
            from_email=from_email,
            headers=headers,
        )
    except Exception as exc:
        logger.warning(
            "Email delivery attempt failed template=%s recipient=%s attempt=%s error=%s",
            template_name,
            mask_email(to_email),
            self.request.retries + 1,
            type(exc).__name__,
        )
        raise

    if sent_count > 0:
        cache.set(cache_key, True, timeout=IDEMPOTENCY_TTL_SECONDS)
        logger.info(
            "Email delivered template=%s recipient=%s",
            template_name,
            mask_email(to_email),
        )
        return True

    logger.warning(
        "Email backend reported zero messages sent template=%s recipient=%s",
        template_name,
        mask_email(to_email),
    )
    return False

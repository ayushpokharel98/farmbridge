"""Low-level email sending wrapper decoupled from authentication logic."""

from __future__ import annotations

from django.conf import settings
from django.core.mail import EmailMultiAlternatives


def send_rendered_email(
    *,
    subject: str,
    text_body: str,
    html_body: str | None = None,
    to_email: str,
    from_email: str | None = None,
    headers: dict[str, str] | None = None,
) -> int:
    """Send a pre-rendered plain-text/HTML email and return Django's sent count.

    Raises backend exceptions on failure so Celery retries can handle transient
    SMTP or network issues.
    """
    message = EmailMultiAlternatives(
        subject=subject,
        body=text_body,
        from_email=from_email or settings.DEFAULT_FROM_EMAIL,
        to=[to_email],
        headers=headers or None,
    )
    if html_body:
        message.attach_alternative(html_body, "text/html")
    return message.send(fail_silently=False)

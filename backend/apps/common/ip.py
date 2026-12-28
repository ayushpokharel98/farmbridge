"""Trusted client IP extraction helpers."""

from __future__ import annotations

import ipaddress

from django.conf import settings
from django.http import HttpRequest


def _is_valid_ip(value: str) -> bool:
    try:
        ipaddress.ip_address(value)
        return True
    except ValueError:
        return False


def get_client_ip(request: HttpRequest) -> str:
    """Return the client IP without blindly trusting spoofable proxy headers.

    When ``DJANGO_TRUST_PROXY`` is False (default), returns ``REMOTE_ADDR``.
    When True, walks ``X-Forwarded-For`` from the right by
    ``TRUSTED_PROXY_COUNT`` hops so attacker-prepended entries are ignored.
    """
    remote_addr = (request.META.get("REMOTE_ADDR") or "").strip()

    if not getattr(settings, "DJANGO_TRUST_PROXY", False):
        return remote_addr or "unknown"

    proxy_count = max(0, int(getattr(settings, "TRUSTED_PROXY_COUNT", 1)))
    if proxy_count == 0:
        return remote_addr or "unknown"

    xff = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if not xff:
        return remote_addr or "unknown"

    hops = [part.strip() for part in xff.split(",") if part.strip()]
    if not hops:
        return remote_addr or "unknown"

    # With N trusted proxies appending to XFF, index -N is the client address.
    index = max(0, len(hops) - proxy_count)
    candidate = hops[index]
    if _is_valid_ip(candidate):
        return candidate

    return remote_addr or "unknown"


def mask_email(email: str) -> str:
    """Mask an email address for safe structured security logging."""
    if not email or "@" not in email:
        return "***"
    local, _, domain = email.strip().lower().partition("@")
    if len(local) <= 1:
        masked_local = "*"
    else:
        masked_local = f"{local[0]}***"
    return f"{masked_local}@{domain}"

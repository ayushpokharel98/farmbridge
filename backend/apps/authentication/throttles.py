"""Rate limiting throttles using trusted client IP and normalized email keys."""

from __future__ import annotations

import hashlib

from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle

from apps.common.ip import get_client_ip


class TrustedIPMixin:
    """Override DRF's default X-Forwarded-For handling with trusted proxy extraction."""

    def get_ident(self, request) -> str:
        return get_client_ip(request._request if hasattr(request, "_request") else request)


class ResendVerificationIPThrottle(TrustedIPMixin, SimpleRateThrottle):
    scope = "resend_verification_ip"

    def get_cache_key(self, request, view) -> str:
        return self.cache_format % {
            "scope": self.scope,
            "ident": self.get_ident(request),
        }


class ResendVerificationEmailThrottle(SimpleRateThrottle):
    scope = "resend_verification_email"

    def get_cache_key(self, request, view) -> str | None:
        raw_email = request.data.get("email") if hasattr(request, "data") else None
        if not isinstance(raw_email, str):
            return None
        normalized = raw_email.strip().lower()
        if not normalized:
            return None
        digest = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
        return self.cache_format % {
            "scope": self.scope,
            "ident": digest,
        }


class AvatarUploadThrottle(UserRateThrottle):
    scope = "avatar_upload"


class ProfileUpdateThrottle(UserRateThrottle):
    scope = "profile_update"

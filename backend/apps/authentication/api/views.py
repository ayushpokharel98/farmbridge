"""Thin DRF view for enumeration-safe verification email resend."""

from __future__ import annotations

import math

from rest_framework import status
from rest_framework.exceptions import Throttled
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.api.serializers import ResendVerificationSerializer
from apps.authentication.services.auth_service import resend_verification_email
from apps.authentication.throttles import (
    ResendVerificationEmailThrottle,
    ResendVerificationIPThrottle,
)


class ResendVerificationView(APIView):
    """Issue a new allauth EmailConfirmation while superseding previous links.

    Returns an identical 200 response whether or not the email exists or is
    already verified, preventing account enumeration.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ResendVerificationIPThrottle, ResendVerificationEmailThrottle]

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        resend_verification_email(request._request, serializer.validated_data["email"])
        return Response(
            {
                "detail": (
                    "If an unverified account exists for this email address, "
                    "a new verification link has been sent."
                )
            },
            status=status.HTTP_200_OK,
        )

    def throttled(self, request, wait):
        retry_after = max(1, math.ceil(wait)) if wait is not None else 60
        raise Throttled(
            wait=retry_after,
            detail=f"Too many verification requests. Please try again in {retry_after} seconds.",
        )

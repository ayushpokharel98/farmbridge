"""Authenticated account and profile API views."""

from __future__ import annotations

import logging

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAuthenticatedAndEmailVerified
from apps.authentication.throttles import AvatarUploadThrottle, ProfileUpdateThrottle
from apps.common.storage import StorageError
from apps.users.api.serializers.profile import (
    AccountProfileUpdateSerializer,
    AccountSerializer,
    AvatarUploadSerializer,
    ProfileSerializer,
)
from apps.users.selectors.user_selector import get_profile_for_user, get_user_with_profile
from apps.users.services.profile_service import (
    delete_avatar,
    update_account_and_profile,
    update_avatar,
)

logger = logging.getLogger(__name__)


class MeView(APIView):
    """Retrieve or partially update the authenticated user's account and profile."""

    permission_classes = [IsAuthenticatedAndEmailVerified]
    throttle_classes = [ProfileUpdateThrottle]

    def get_throttles(self):
        if self.request.method == "GET":
            return []
        return super().get_throttles()

    def get(self, request):
        user = get_user_with_profile(request.user.pk) or request.user
        get_profile_for_user(user)
        return Response(AccountSerializer(user).data, status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = AccountProfileUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user_data, profile_data = serializer.split_validated_data()

        try:
            updated_user = update_account_and_profile(
                request.user,
                user_data=user_data,
                profile_data=profile_data,
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "message_dict") else {"detail": exc.messages}
            return Response(detail, status=status.HTTP_400_BAD_REQUEST)

        refreshed = get_user_with_profile(updated_user.pk) or updated_user
        return Response(AccountSerializer(refreshed).data, status=status.HTTP_200_OK)


class AvatarView(APIView):
    """Upload or remove the authenticated user's profile picture in RustFS."""

    permission_classes = [IsAuthenticatedAndEmailVerified]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [AvatarUploadThrottle]

    def patch(self, request):
        serializer = AvatarUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            profile = update_avatar(
                request.user,
                serializer.validated_data["avatar"],
                max_bytes=settings.AVATAR_MAX_UPLOAD_BYTES,
            )
        except DjangoValidationError as exc:
            messages = exc.messages if hasattr(exc, "messages") else [str(exc)]
            return Response({"avatar": messages}, status=status.HTTP_400_BAD_REQUEST)
        except StorageError:
            logger.exception("Avatar upload storage failure for user_id=%s", request.user.pk)
            return Response(
                {"detail": "Could not store profile picture. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(ProfileSerializer(profile).data, status=status.HTTP_200_OK)

    def delete(self, request):
        profile = delete_avatar(request.user)
        return Response(ProfileSerializer(profile).data, status=status.HTTP_200_OK)

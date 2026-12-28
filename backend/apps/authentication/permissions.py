"""Authentication permissions enforcing active and verified accounts."""

from __future__ import annotations

from rest_framework.permissions import BasePermission

from apps.users.models import AccountStatus
from apps.users.selectors.user_selector import is_user_email_verified


class IsAuthenticatedAndEmailVerified(BasePermission):
    """Allow access only to active, authenticated users with a verified email."""

    message = "You must verify your email address to access this resource."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if not user.is_active:
            return False
        if getattr(user, "account_status", AccountStatus.ACTIVE) != AccountStatus.ACTIVE:
            return False
        return is_user_email_verified(user)

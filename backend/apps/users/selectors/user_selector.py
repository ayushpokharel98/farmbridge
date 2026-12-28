"""Selectors for CustomUser, Profile, and authoritative email verification state."""

from __future__ import annotations

from uuid import UUID

from allauth.account.models import EmailAddress

from apps.users.models import CustomUser, Profile


def get_user_with_profile(user_id: UUID | str) -> CustomUser | None:
    """Fetch a user alongside profile and email verification records in one pass."""
    return (
        CustomUser.objects.select_related("profile")
        .prefetch_related("emailaddress_set")
        .filter(pk=user_id)
        .first()
    )


def get_user_by_email(email: str) -> CustomUser | None:
    """Fetch a user by normalized email address."""
    normalized = (email or "").strip().lower()
    if not normalized:
        return None
    return CustomUser.objects.filter(email__iexact=normalized).first()


def get_primary_email_address(user: CustomUser) -> EmailAddress | None:
    """Return the user's primary allauth EmailAddress record, if any."""
    return (
        EmailAddress.objects.filter(user=user)
        .order_by("-primary", "-verified", "id")
        .first()
    )


def is_user_email_verified(user: CustomUser) -> bool:
    """Return True iff the user has at least one verified EmailAddress."""
    if not user or not user.is_authenticated:
        return False
    return EmailAddress.objects.filter(user=user, verified=True).exists()


def get_profile_for_user(user: CustomUser) -> Profile:
    """Return the user's profile, creating one safely if missing."""
    profile, _ = Profile.objects.get_or_create(
        user=user,
        defaults={"display_name": user.full_name},
    )
    return profile

"""Profile lifecycle, updates, and RustFS avatar management."""

from __future__ import annotations

import logging
from typing import Any

from django.db import transaction

from apps.common.image_validation import validate_and_sanitize_image
from apps.common.storage import generate_object_key, upload_bytes
from apps.common.tasks import delete_storage_object_task
from apps.users.models import CustomUser, Profile

logger = logging.getLogger(__name__)

_MUTABLE_USER_FIELDS = frozenset({"first_name", "last_name"})
_MUTABLE_PROFILE_FIELDS = frozenset(
    {
        "display_name",
        "bio",
        "phone_number",
        "date_of_birth",
        "gender",
        "country",
        "preferred_language",
        "timezone",
        "province",
        "district",
        "municipality",
    }
)


@transaction.atomic
def ensure_profile(user: CustomUser) -> Profile:
    """Idempotently ensure the given user has a Profile row."""
    profile, created = Profile.objects.get_or_create(
        user=user,
        defaults={"display_name": user.full_name},
    )
    if created:
        logger.info("Created profile for user_id=%s", user.pk)
    return profile


@transaction.atomic
def update_account_and_profile(
    user: CustomUser,
    *,
    user_data: dict[str, Any],
    profile_data: dict[str, Any],
) -> CustomUser:
    """Atomically update permitted account names and profile attributes."""
    profile = ensure_profile(user)

    user_updates: list[str] = []
    for field, value in user_data.items():
        if field in _MUTABLE_USER_FIELDS:
            setattr(user, field, value)
            user_updates.append(field)

    if user_updates:
        user_updates.append("updated_at")
        user.save(update_fields=user_updates)

    profile_updates: list[str] = []
    for field, value in profile_data.items():
        if field in _MUTABLE_PROFILE_FIELDS:
            setattr(profile, field, value)
            profile_updates.append(field)

    if profile_updates:
        profile.full_clean()
        profile_updates.append("updated_at")
        profile.save(update_fields=profile_updates)

    user.profile = profile
    return user


def update_avatar(user: CustomUser, uploaded_file, *, max_bytes: int) -> Profile:
    """Validate, sanitize, upload to RustFS, and attach a new profile avatar."""
    sanitized = validate_and_sanitize_image(uploaded_file, max_bytes=max_bytes)
    new_key = generate_object_key(
        prefix=f"users/{user.pk}/avatars",
        extension=sanitized.extension,
    )

    upload_bytes(
        sanitized.data,
        object_key=new_key,
        content_type=sanitized.content_type,
        cache_control="private, max-age=300",
    )

    try:
        with transaction.atomic():
            profile = ensure_profile(user)
            locked_profile = Profile.objects.select_for_update().get(pk=profile.pk)
            old_key = locked_profile.avatar_key
            locked_profile.avatar_key = new_key
            locked_profile.save(update_fields=["avatar_key", "updated_at"])

            if old_key and old_key != new_key:
                transaction.on_commit(
                    lambda key=old_key: delete_storage_object_task.delay(key)
                )
    except Exception:
        # Clean up the freshly uploaded object if the database update fails.
        delete_storage_object_task.delay(new_key)
        raise

    logger.info("Updated avatar for user_id=%s", user.pk)
    return locked_profile


@transaction.atomic
def delete_avatar(user: CustomUser) -> Profile:
    """Detach the current avatar and schedule asynchronous RustFS deletion."""
    profile = ensure_profile(user)
    locked_profile = Profile.objects.select_for_update().get(pk=profile.pk)
    old_key = locked_profile.avatar_key
    if old_key:
        locked_profile.avatar_key = ""
        locked_profile.save(update_fields=["avatar_key", "updated_at"])
        transaction.on_commit(lambda key=old_key: delete_storage_object_task.delay(key))
        logger.info("Removed avatar for user_id=%s", user.pk)
    return locked_profile

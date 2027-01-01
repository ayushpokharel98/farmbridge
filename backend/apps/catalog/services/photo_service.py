"""Private RustFS photo upload, reordering, and deletion for produce listings."""

from __future__ import annotations

import logging
from uuid import UUID

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import transaction

from apps.catalog.models import ListingPhoto, ProduceListing
from apps.common.image_validation import validate_and_sanitize_image
from apps.common.storage import StorageError, generate_object_key, upload_bytes
from apps.common.tasks import delete_storage_object_task
from apps.workspaces.api.helpers import require_workspace_role
from apps.workspaces.models import WorkspaceRole

logger = logging.getLogger(__name__)

_MANAGER_ROLES = (WorkspaceRole.OWNER, WorkspaceRole.MANAGER)


def _require_farm_manager(listing: ProduceListing, actor) -> None:
    require_workspace_role(listing.farm, actor, _MANAGER_ROLES)


def _schedule_delete(object_key: str) -> None:
    if object_key:
        transaction.on_commit(lambda k=object_key: delete_storage_object_task.delay(k))


def upload_listing_photo(
    actor,
    listing: ProduceListing,
    uploaded_file,
    *,
    caption: str = "",
    is_primary: bool = False,
) -> ListingPhoto:
    """Validate, sanitize, upload to private RustFS, and attach a listing photo."""
    _require_farm_manager(listing, actor)

    max_photos = settings.CATALOG_MAX_LISTING_PHOTOS
    if listing.photos.count() >= max_photos:
        raise ValidationError({"file": f"A listing can have at most {max_photos} photos."})

    sanitized = validate_and_sanitize_image(
        uploaded_file,
        max_bytes=settings.CATALOG_LISTING_PHOTO_MAX_BYTES,
    )
    object_key = generate_object_key(
        prefix=f"catalog/listings/{listing.id}",
        extension=sanitized.extension,
    )
    try:
        upload_bytes(
            sanitized.data,
            object_key=object_key,
            content_type=sanitized.content_type,
        )
    except StorageError as exc:
        raise ValidationError({"file": "Failed to upload photo. Please try again."}) from exc

    try:
        with transaction.atomic():
            locked = ProduceListing.objects.select_for_update(of=("self",)).get(pk=listing.pk)
            existing_count = locked.photos.count()
            if existing_count >= max_photos:
                delete_storage_object_task.delay(object_key)
                raise ValidationError({"file": f"A listing can have at most {max_photos} photos."})

            make_primary = bool(is_primary or existing_count == 0)
            if make_primary:
                locked.photos.filter(is_primary=True).update(is_primary=False)

            photo = ListingPhoto.objects.create(
                listing=locked,
                object_key=object_key,
                caption=(caption or "").strip()[:160],
                sort_order=existing_count,
                is_primary=make_primary,
                uploaded_by=actor,
            )
    except ValidationError:
        raise
    except Exception:
        delete_storage_object_task.delay(object_key)
        raise

    logger.info(
        "Uploaded listing photo id=%s listing_id=%s actor_id=%s primary=%s",
        photo.id,
        listing.id,
        actor.id,
        photo.is_primary,
    )
    return photo


@transaction.atomic
def reorder_listing_photos(
    actor,
    listing: ProduceListing,
    *,
    ordered_ids: list[UUID] | None = None,
    primary_photo_id: UUID | None = None,
) -> list[ListingPhoto]:
    """Reorder photos and/or switch the primary photo safely."""
    _require_farm_manager(listing, actor)

    locked = ProduceListing.objects.select_for_update(of=("self",)).get(pk=listing.pk)
    photos = list(locked.photos.order_by("sort_order", "created_at"))
    photo_by_id = {photo.id: photo for photo in photos}

    if ordered_ids is not None:
        if len(ordered_ids) != len(photo_by_id) or set(ordered_ids) != set(photo_by_id.keys()):
            raise ValidationError(
                {"ordered_ids": "Provide all photo IDs belonging to this listing exactly once."}
            )
        for index, photo_id in enumerate(ordered_ids):
            photo = photo_by_id[photo_id]
            if photo.sort_order != index:
                photo.sort_order = index
                photo.save(update_fields=["sort_order", "updated_at"])

    if primary_photo_id is not None:
        if primary_photo_id not in photo_by_id:
            raise ValidationError({"primary_photo_id": "Photo not found on this listing."})
        locked.photos.filter(is_primary=True).update(is_primary=False)
        locked.photos.filter(pk=primary_photo_id).update(is_primary=True)

    return list(locked.photos.order_by("sort_order", "created_at"))


@transaction.atomic
def delete_listing_photo(actor, listing: ProduceListing, photo_id: UUID) -> None:
    """Delete a listing photo, promote a new primary if needed, and queue storage cleanup."""
    _require_farm_manager(listing, actor)

    locked = ProduceListing.objects.select_for_update(of=("self",)).get(pk=listing.pk)
    photo = locked.photos.filter(pk=photo_id).first()
    if photo is None:
        raise ValidationError({"detail": "Photo not found."})

    was_primary = photo.is_primary
    object_key = photo.object_key
    photo.delete()

    remaining = list(locked.photos.order_by("sort_order", "created_at"))
    for index, item in enumerate(remaining):
        updates: list[str] = []
        if item.sort_order != index:
            item.sort_order = index
            updates.append("sort_order")
        if was_primary and index == 0 and not item.is_primary:
            item.is_primary = True
            updates.append("is_primary")
        if updates:
            updates.append("updated_at")
            item.save(update_fields=updates)

    _schedule_delete(object_key)
    logger.info("Deleted listing photo id=%s listing_id=%s actor_id=%s", photo_id, listing.id, actor.id)

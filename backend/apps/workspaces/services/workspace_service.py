"""Workspace creation, updates, individual buyer profile, and RustFS media services."""

from __future__ import annotations

import logging
from typing import Any
from uuid import uuid4

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils.text import slugify

from apps.common.image_validation import validate_and_sanitize_image
from apps.common.storage import generate_object_key, upload_bytes
from apps.common.tasks import delete_storage_object_task
from apps.workspaces.models import (
    BusinessBuyerWorkspace,
    BusinessMembership,
    FarmMembership,
    FarmWorkspace,
    IndividualBuyerProfile,
    WorkspaceRole,
)
from apps.workspaces.selectors.workspace_selectors import get_workspace_membership

logger = logging.getLogger(__name__)

_FARM_MUTABLE_FIELDS = frozenset(
    {
        "name",
        "description",
        "contact_phone",
        "province",
        "district",
        "municipality",
        "ward",
        "landmark",
        "location",
        "show_exact_location",
        "farm_size_label",
        "primary_focus",
    }
)
_BUSINESS_MUTABLE_FIELDS = frozenset(
    {
        "name",
        "description",
        "contact_phone",
        "business_type",
        "registration_number",
        "province",
        "district",
        "municipality",
        "ward",
        "landmark",
        "location",
    }
)
_INDIVIDUAL_MUTABLE_FIELDS = frozenset(
    {
        "contact_phone",
        "delivery_notes",
        "province",
        "district",
        "municipality",
        "ward",
        "landmark",
        "location",
    }
)


def _generate_unique_slug(model_cls, name: str) -> str:
    base = slugify(name)[:150] or "workspace"
    slug = base
    while model_cls.objects.filter(slug=slug).exists():
        slug = f"{base}-{uuid4().hex[:6]}"
    return slug


def _require_manager_or_owner(workspace, user) -> None:
    membership = get_workspace_membership(workspace, user)
    if not membership or membership.role not in (WorkspaceRole.OWNER, WorkspaceRole.MANAGER):
        raise PermissionDenied("Only workspace owners or managers can perform this action.")


@transaction.atomic
def create_farm_workspace(user, data: dict[str, Any]) -> tuple[FarmWorkspace, FarmMembership]:
    """Create a FarmWorkspace and its initial owner membership atomically."""
    if FarmMembership.objects.filter(user=user, role=WorkspaceRole.OWNER).exists():
        raise ValidationError({"detail": "You can only own one Farm Workspace."})

    allowed = {k: v for k, v in data.items() if k in _FARM_MUTABLE_FIELDS}
    farm = FarmWorkspace(
        **allowed,
        slug=_generate_unique_slug(FarmWorkspace, allowed.get("name", "")),
        created_by=user,
    )
    farm.full_clean()
    farm.save()

    membership = FarmMembership.objects.create(
        workspace=farm,
        user=user,
        role=WorkspaceRole.OWNER,
    )
    logger.info("Created FarmWorkspace id=%s owner_id=%s", farm.pk, user.pk)
    return farm, membership


@transaction.atomic
def update_farm_workspace(user, farm: FarmWorkspace, data: dict[str, Any]) -> FarmWorkspace:
    """Update permitted fields on a FarmWorkspace (owner or manager only)."""
    _require_manager_or_owner(farm, user)
    updated_fields: list[str] = []
    for key, value in data.items():
        if key in _FARM_MUTABLE_FIELDS:
            setattr(farm, key, value)
            updated_fields.append(key)

    if updated_fields:
        farm.full_clean()
        updated_fields.append("updated_at")
        farm.save(update_fields=updated_fields)
        logger.info("Updated FarmWorkspace id=%s by user_id=%s", farm.pk, user.pk)
    return farm


@transaction.atomic
def create_business_workspace(
    user, data: dict[str, Any]
) -> tuple[BusinessBuyerWorkspace, BusinessMembership]:
    """Create a BusinessBuyerWorkspace and its initial owner membership atomically."""
    if BusinessMembership.objects.filter(user=user, role=WorkspaceRole.OWNER).exists():
        raise ValidationError({"detail": "You can only own one Business Buyer Workspace."})

    allowed = {k: v for k, v in data.items() if k in _BUSINESS_MUTABLE_FIELDS}
    business = BusinessBuyerWorkspace(
        **allowed,
        slug=_generate_unique_slug(BusinessBuyerWorkspace, allowed.get("name", "")),
        created_by=user,
    )
    business.full_clean()
    business.save()

    membership = BusinessMembership.objects.create(
        workspace=business,
        user=user,
        role=WorkspaceRole.OWNER,
    )
    logger.info("Created BusinessBuyerWorkspace id=%s owner_id=%s", business.pk, user.pk)
    return business, membership


@transaction.atomic
def update_business_workspace(
    user, business: BusinessBuyerWorkspace, data: dict[str, Any]
) -> BusinessBuyerWorkspace:
    """Update permitted fields on a BusinessBuyerWorkspace (owner or manager only)."""
    _require_manager_or_owner(business, user)
    updated_fields: list[str] = []
    for key, value in data.items():
        if key in _BUSINESS_MUTABLE_FIELDS:
            setattr(business, key, value)
            updated_fields.append(key)

    if updated_fields:
        business.full_clean()
        updated_fields.append("updated_at")
        business.save(update_fields=updated_fields)
        logger.info("Updated BusinessBuyerWorkspace id=%s by user_id=%s", business.pk, user.pk)
    return business


@transaction.atomic
def upsert_individual_buyer_profile(user, data: dict[str, Any]) -> IndividualBuyerProfile:
    """Create or update the authenticated user's IndividualBuyerProfile."""
    allowed = {k: v for k, v in data.items() if k in _INDIVIDUAL_MUTABLE_FIELDS}
    profile = IndividualBuyerProfile.objects.filter(user=user).first()
    if profile is None:
        profile = IndividualBuyerProfile(user=user, **allowed)
        profile.full_clean()
        profile.save()
        logger.info("Created IndividualBuyerProfile id=%s user_id=%s", profile.pk, user.pk)
    else:
        updated_fields: list[str] = []
        for key, value in allowed.items():
            setattr(profile, key, value)
            updated_fields.append(key)
        if updated_fields:
            profile.full_clean()
            updated_fields.append("updated_at")
            profile.save(update_fields=updated_fields)
            logger.info("Updated IndividualBuyerProfile id=%s user_id=%s", profile.pk, user.pk)
    return profile


def update_workspace_media(
    user,
    workspace,
    *,
    field_name: str,
    uploaded_file,
    max_bytes: int,
):
    """Sanitize, upload logo/cover image to RustFS, and clean up superseded key on commit."""
    _require_manager_or_owner(workspace, user)
    if field_name not in {"logo_key", "cover_key"} or not hasattr(workspace, field_name):
        raise ValidationError({"detail": "Unsupported workspace media field."})

    folder = "logos" if field_name == "logo_key" else "covers"
    min_dim = 64
    max_dim = 4096
    sanitized = validate_and_sanitize_image(
        uploaded_file,
        max_bytes=max_bytes,
        min_dimension=min_dim,
        max_dimension=max_dim,
    )
    prefix = f"workspaces/{workspace.workspace_kind}/{workspace.pk}/{folder}"
    new_key = generate_object_key(prefix=prefix, extension=sanitized.extension)

    upload_bytes(
        sanitized.data,
        object_key=new_key,
        content_type=sanitized.content_type,
        cache_control="private, max-age=300",
    )

    model_cls = type(workspace)
    try:
        with transaction.atomic():
            locked = model_cls.objects.select_for_update().get(pk=workspace.pk)
            old_key = getattr(locked, field_name)
            setattr(locked, field_name, new_key)
            locked.save(update_fields=[field_name, "updated_at"])
            if old_key and old_key != new_key:
                transaction.on_commit(lambda key=old_key: delete_storage_object_task.delay(key))
    except Exception:
        delete_storage_object_task.delay(new_key)
        raise

    logger.info("Updated %s for %s id=%s", field_name, workspace.workspace_kind, workspace.pk)
    return locked


@transaction.atomic
def delete_workspace_media(user, workspace, *, field_name: str):
    """Remove logo/cover reference and schedule asynchronous RustFS deletion."""
    _require_manager_or_owner(workspace, user)
    if field_name not in {"logo_key", "cover_key"} or not hasattr(workspace, field_name):
        raise ValidationError({"detail": "Unsupported workspace media field."})

    model_cls = type(workspace)
    locked = model_cls.objects.select_for_update().get(pk=workspace.pk)
    old_key = getattr(locked, field_name)
    if old_key:
        setattr(locked, field_name, "")
        locked.save(update_fields=[field_name, "updated_at"])
        transaction.on_commit(lambda key=old_key: delete_storage_object_task.delay(key))
        logger.info("Removed %s for %s id=%s", field_name, workspace.workspace_kind, workspace.pk)
    return locked

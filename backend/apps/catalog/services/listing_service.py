"""Transactional services for creating, updating, and archiving produce listings."""

from __future__ import annotations

import logging
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.catalog.models import (
    DISCRETE_UNITS,
    Crop,
    ListingStatus,
    ProduceListing,
    ProduceUnit,
)
from apps.common.tasks import delete_storage_object_task
from apps.workspaces.api.helpers import require_workspace_role
from apps.workspaces.models import FarmWorkspace, WorkspaceRole

logger = logging.getLogger(__name__)

_MANAGER_ROLES = (WorkspaceRole.OWNER, WorkspaceRole.MANAGER)


def _require_farm_manager(farm: FarmWorkspace, actor) -> None:
    require_workspace_role(farm, actor, _MANAGER_ROLES)


def _validate_listing_values(
    *,
    crop: Crop,
    variety_title: str,
    unit: str,
    price_per_unit: Decimal,
    available_quantity: Decimal,
    min_order_quantity: Decimal,
    harvest_date,
    target_status: str,
    explicit_status: bool,
    previous_status: str | None = None,
) -> str:
    """Validate domain rules and return the resolved listing status."""
    errors: dict[str, str] = {}

    if not crop.is_active or not crop.category.is_active:
        errors["crop"] = "Selected crop is not currently available."

    if crop.is_other and not (variety_title or "").strip():
        errors["variety_title"] = "Please enter a custom title describing this produce item."

    if price_per_unit <= 0:
        errors["price_per_unit"] = "Price per unit must be greater than 0."

    if available_quantity < 0:
        errors["available_quantity"] = "Available quantity cannot be negative."

    if min_order_quantity <= 0:
        errors["min_order_quantity"] = "Minimum order quantity must be greater than 0."

    if unit in DISCRETE_UNITS:
        unit_label = ProduceUnit(unit).label
        if available_quantity % 1 != 0:
            errors["available_quantity"] = f"Use a whole number when selling by {unit_label}."
        if min_order_quantity % 1 != 0:
            errors["min_order_quantity"] = f"Use a whole number when selling by {unit_label}."

    if harvest_date > timezone.localdate():
        errors["harvest_date"] = (
            "Harvest date cannot be in the future. Only harvested ready stock is allowed."
        )

    resolved_status = target_status
    if (
        previous_status == ListingStatus.ACTIVE
        and not explicit_status
        and available_quantity == 0
    ):
        resolved_status = ListingStatus.SOLD_OUT
    elif resolved_status == ListingStatus.ACTIVE:
        if available_quantity <= 0:
            errors["available_quantity"] = (
                "Available quantity must be greater than 0 to publish an active listing."
            )
        elif min_order_quantity > available_quantity:
            errors["min_order_quantity"] = (
                "Minimum order quantity cannot exceed available stock. "
                "Lower the MOQ or increase available stock."
            )

    if errors:
        raise ValidationError(errors)

    return resolved_status


@transaction.atomic
def create_listing(actor, farm: FarmWorkspace, data: dict) -> ProduceListing:
    """Create a new ready-stock produce listing for a farm."""
    _require_farm_manager(farm, actor)

    crop: Crop = data["crop"]
    variety_title: str = (data.get("variety_title") or "").strip()
    unit: str = data.get("unit") or crop.default_unit
    price_per_unit: Decimal = data["price_per_unit"]
    available_quantity: Decimal = data["available_quantity"]
    min_order_quantity: Decimal = data.get("min_order_quantity", Decimal("1.00"))
    harvest_date = data["harvest_date"]
    requested_status: str = data.get("status", ListingStatus.DRAFT)

    resolved_status = _validate_listing_values(
        crop=crop,
        variety_title=variety_title,
        unit=unit,
        price_per_unit=price_per_unit,
        available_quantity=available_quantity,
        min_order_quantity=min_order_quantity,
        harvest_date=harvest_date,
        target_status=requested_status,
        explicit_status=True,
    )

    published_at = timezone.now() if resolved_status == ListingStatus.ACTIVE else None

    listing = ProduceListing(
        farm=farm,
        crop=crop,
        variety_title=variety_title,
        description=(data.get("description") or "").strip(),
        unit=unit,
        price_per_unit=price_per_unit,
        is_negotiable=bool(data.get("is_negotiable", True)),
        available_quantity=available_quantity,
        min_order_quantity=min_order_quantity,
        harvest_date=harvest_date,
        quality_grade=data.get("quality_grade", ""),
        is_organic=bool(data.get("is_organic", False)),
        packaging_note=(data.get("packaging_note") or "").strip(),
        status=resolved_status,
        published_at=published_at,
        created_by=actor,
    )
    listing.full_clean()
    listing.save()

    logger.info(
        "Created listing id=%s farm_id=%s status=%s actor_id=%s",
        listing.id,
        farm.id,
        listing.status,
        actor.id,
    )
    return (
        ProduceListing.objects.select_related("farm", "crop", "crop__category")
        .prefetch_related("photos")
        .get(pk=listing.pk)
    )


@transaction.atomic
def update_listing(actor, listing: ProduceListing, data: dict) -> ProduceListing:
    """Update a produce listing atomically with row-level locking."""
    _require_farm_manager(listing.farm, actor)

    locked = (
        ProduceListing.objects.select_for_update(of=("self",))
        .select_related("farm", "crop", "crop__category")
        .get(pk=listing.pk)
    )

    explicit_status = "status" in data
    crop: Crop = data.get("crop", locked.crop)
    variety_title: str = (
        data["variety_title"].strip()
        if "variety_title" in data
        else locked.variety_title
    )
    unit: str = data.get("unit", locked.unit)
    price_per_unit: Decimal = data.get("price_per_unit", locked.price_per_unit)
    available_quantity: Decimal = data.get("available_quantity", locked.available_quantity)
    min_order_quantity: Decimal = data.get("min_order_quantity", locked.min_order_quantity)
    harvest_date = data.get("harvest_date", locked.harvest_date)
    requested_status: str = data.get("status", locked.status)

    resolved_status = _validate_listing_values(
        crop=crop,
        variety_title=variety_title,
        unit=unit,
        price_per_unit=price_per_unit,
        available_quantity=available_quantity,
        min_order_quantity=min_order_quantity,
        harvest_date=harvest_date,
        target_status=requested_status,
        explicit_status=explicit_status,
        previous_status=locked.status,
    )

    locked.crop = crop
    locked.variety_title = variety_title
    if "description" in data:
        locked.description = (data["description"] or "").strip()
    locked.unit = unit
    locked.price_per_unit = price_per_unit
    if "is_negotiable" in data:
        locked.is_negotiable = bool(data["is_negotiable"])
    locked.available_quantity = available_quantity
    locked.min_order_quantity = min_order_quantity
    locked.harvest_date = harvest_date
    if "quality_grade" in data:
        locked.quality_grade = data["quality_grade"] or ""
    if "is_organic" in data:
        locked.is_organic = bool(data["is_organic"])
    if "packaging_note" in data:
        locked.packaging_note = (data["packaging_note"] or "").strip()

    locked.status = resolved_status
    if resolved_status == ListingStatus.ACTIVE and locked.published_at is None:
        locked.published_at = timezone.now()

    locked.full_clean()
    locked.save()

    logger.info(
        "Updated listing id=%s farm_id=%s status=%s actor_id=%s",
        locked.id,
        locked.farm_id,
        locked.status,
        actor.id,
    )
    return (
        ProduceListing.objects.select_related("farm", "crop", "crop__category")
        .prefetch_related("photos")
        .get(pk=locked.pk)
    )


@transaction.atomic
def delete_listing(actor, listing: ProduceListing) -> None:
    """Hard-delete a draft listing and schedule RustFS photo cleanup on commit."""
    _require_farm_manager(listing.farm, actor)

    locked = ProduceListing.objects.select_for_update(of=("self",)).get(pk=listing.pk)
    if locked.status != ListingStatus.DRAFT:
        raise ValidationError(
            {"status": "Only draft listings can be deleted. Archive published listings instead."}
        )

    object_keys = list(locked.photos.values_list("object_key", flat=True))
    listing_id = locked.id
    farm_id = locked.farm_id
    locked.delete()

    for key in object_keys:
        if key:
            transaction.on_commit(lambda k=key: delete_storage_object_task.delay(k))

    logger.info("Deleted draft listing id=%s farm_id=%s actor_id=%s", listing_id, farm_id, actor.id)

"""Shared test fixtures for apps.catalog tests."""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from allauth.account.models import EmailAddress
from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.utils import timezone

from apps.catalog.models import Category, Crop, ListingStatus, ProduceListing, ProduceUnit
from apps.workspaces.models import FarmMembership, FarmWorkspace, VerificationStatus, WorkspaceRole

User = get_user_model()


def make_verified_user(email: str, *, password: str = "StrongPass#2026"):
    user = User.objects.create_user(
        email=email,
        password=password,
        first_name="Test",
        last_name="Farmer",
    )
    EmailAddress.objects.create(user=user, email=user.email, verified=True, primary=True)
    return user


def make_farm(
    owner,
    *,
    name: str = "Hemja Fresh Farm",
    slug: str | None = None,
    lat: float = 28.2700,
    lng: float = 83.9400,
    show_exact_location: bool = True,
    is_active: bool = True,
    verification_status: str = VerificationStatus.UNVERIFIED,
    district: str = "Kaski",
) -> FarmWorkspace:
    farm = FarmWorkspace.objects.create(
        name=name,
        slug=slug or name.lower().replace(" ", "-"),
        province="gandaki",
        district=district,
        municipality="Pokhara Metropolitan City",
        location=Point(lng, lat, srid=4326),
        show_exact_location=show_exact_location,
        is_active=is_active,
        verification_status=verification_status,
        created_by=owner,
    )
    FarmMembership.objects.create(workspace=farm, user=owner, role=WorkspaceRole.OWNER)
    return farm


def make_sample_taxonomy() -> tuple[Category, Crop, Crop]:
    cat = Category.objects.create(
        slug="vegetables",
        name_en="Vegetables",
        name_ne="तरकारी",
        icon_name="carrot",
        sort_order=0,
    )
    tomato = Crop.objects.create(
        category=cat,
        slug="tomato",
        name_en="Tomato",
        name_ne="गोलभेडा",
        default_unit=ProduceUnit.KG,
        is_other=False,
        sort_order=0,
    )
    other = Crop.objects.create(
        category=cat,
        slug="other-vegetable",
        name_en="Other Vegetable",
        name_ne="अन्य तरकारी",
        default_unit=ProduceUnit.KG,
        is_other=True,
        sort_order=99,
    )
    return cat, tomato, other


def make_listing(
    farm: FarmWorkspace,
    crop: Crop,
    *,
    variety_title: str = "Srijana Local Tomato",
    unit: str = ProduceUnit.KG,
    price_per_unit: Decimal = Decimal("85.00"),
    available_quantity: Decimal = Decimal("120.00"),
    min_order_quantity: Decimal = Decimal("5.00"),
    harvest_date: date | None = None,
    status: str = ListingStatus.ACTIVE,
    is_negotiable: bool = True,
    is_organic: bool = False,
    created_by=None,
) -> ProduceListing:
    return ProduceListing.objects.create(
        farm=farm,
        crop=crop,
        variety_title=variety_title,
        unit=unit,
        price_per_unit=price_per_unit,
        is_negotiable=is_negotiable,
        available_quantity=available_quantity,
        min_order_quantity=min_order_quantity,
        harvest_date=harvest_date or timezone.localdate(),
        is_organic=is_organic,
        status=status,
        published_at=timezone.now() if status == ListingStatus.ACTIVE else None,
        created_by=created_by,
    )

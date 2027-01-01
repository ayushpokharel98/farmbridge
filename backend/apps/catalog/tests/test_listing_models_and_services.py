"""Tests for ProduceListing DB constraints, validation, and transactional services."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from apps.catalog.models import ListingStatus, ProduceListing, ProduceUnit
from apps.catalog.services.listing_service import (
    create_listing,
    delete_listing,
    update_listing,
)
from apps.catalog.tests.helpers import make_farm, make_sample_taxonomy, make_verified_user


class ListingModelsAndServicesTests(TestCase):
    def setUp(self):
        self.owner = make_verified_user("owner@example.com")
        self.farm = make_farm(self.owner)
        self.cat, self.tomato, self.other_veg = make_sample_taxonomy()
        self.today = timezone.localdate()

    def test_db_constraints_enforce_positive_price_and_active_stock_covers_moq(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ProduceListing.objects.create(
                    farm=self.farm,
                    crop=self.tomato,
                    unit=ProduceUnit.KG,
                    price_per_unit=Decimal("0.00"),
                    available_quantity=Decimal("10.00"),
                    min_order_quantity=Decimal("1.00"),
                    harvest_date=self.today,
                    status=ListingStatus.DRAFT,
                )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ProduceListing.objects.create(
                    farm=self.farm,
                    crop=self.tomato,
                    unit=ProduceUnit.KG,
                    price_per_unit=Decimal("50.00"),
                    available_quantity=Decimal("3.00"),
                    min_order_quantity=Decimal("5.00"),
                    harvest_date=self.today,
                    status=ListingStatus.ACTIVE,
                )

    def test_future_harvest_date_rejected(self):
        with self.assertRaises(ValidationError) as ctx:
            create_listing(
                self.owner,
                self.farm,
                {
                    "crop": self.tomato,
                    "unit": ProduceUnit.KG,
                    "price_per_unit": Decimal("90.00"),
                    "available_quantity": Decimal("50.00"),
                    "min_order_quantity": Decimal("5.00"),
                    "harvest_date": self.today + timedelta(days=2),
                    "status": ListingStatus.ACTIVE,
                },
            )
        self.assertIn("harvest_date", ctx.exception.message_dict)

    def test_discrete_unit_rejects_fractional_quantity_while_kg_allows_decimal(self):
        with self.assertRaises(ValidationError) as ctx:
            create_listing(
                self.owner,
                self.farm,
                {
                    "crop": self.tomato,
                    "unit": ProduceUnit.CRATE,
                    "price_per_unit": Decimal("1200.00"),
                    "available_quantity": Decimal("2.50"),
                    "min_order_quantity": Decimal("1.00"),
                    "harvest_date": self.today,
                    "status": ListingStatus.ACTIVE,
                },
            )
        self.assertIn("available_quantity", ctx.exception.message_dict)

        listing = create_listing(
            self.owner,
            self.farm,
            {
                "crop": self.tomato,
                "unit": ProduceUnit.KG,
                "price_per_unit": Decimal("90.00"),
                "available_quantity": Decimal("12.50"),
                "min_order_quantity": Decimal("2.50"),
                "harvest_date": self.today,
                "status": ListingStatus.ACTIVE,
            },
        )
        self.assertEqual(listing.available_quantity, Decimal("12.50"))
        self.assertIsNotNone(listing.published_at)

    def test_other_crop_requires_variety_title(self):
        with self.assertRaises(ValidationError) as ctx:
            create_listing(
                self.owner,
                self.farm,
                {
                    "crop": self.other_veg,
                    "variety_title": "   ",
                    "unit": ProduceUnit.KG,
                    "price_per_unit": Decimal("100.00"),
                    "available_quantity": Decimal("20.00"),
                    "min_order_quantity": Decimal("2.00"),
                    "harvest_date": self.today,
                    "status": ListingStatus.DRAFT,
                },
            )
        self.assertIn("variety_title", ctx.exception.message_dict)

    def test_zero_stock_update_auto_marks_active_listing_sold_out_and_blocks_moq_overflow(self):
        listing = create_listing(
            self.owner,
            self.farm,
            {
                "crop": self.tomato,
                "unit": ProduceUnit.KG,
                "price_per_unit": Decimal("80.00"),
                "available_quantity": Decimal("20.00"),
                "min_order_quantity": Decimal("5.00"),
                "harvest_date": self.today,
                "status": ListingStatus.ACTIVE,
            },
        )

        # Reducing stock below MOQ while > 0 asks farmer to lower MOQ
        with self.assertRaises(ValidationError) as ctx:
            update_listing(self.owner, listing, {"available_quantity": Decimal("3.00")})
        self.assertIn("min_order_quantity", ctx.exception.message_dict)

        # Reducing stock to 0 auto-transitions ACTIVE -> SOLD_OUT
        updated = update_listing(self.owner, listing, {"available_quantity": Decimal("0.00")})
        self.assertEqual(updated.status, ListingStatus.SOLD_OUT)

    def test_only_draft_listings_can_be_hard_deleted(self):
        active = create_listing(
            self.owner,
            self.farm,
            {
                "crop": self.tomato,
                "unit": ProduceUnit.KG,
                "price_per_unit": Decimal("80.00"),
                "available_quantity": Decimal("10.00"),
                "min_order_quantity": Decimal("1.00"),
                "harvest_date": self.today,
                "status": ListingStatus.ACTIVE,
            },
        )
        with self.assertRaises(ValidationError):
            delete_listing(self.owner, active)

        draft = create_listing(
            self.owner,
            self.farm,
            {
                "crop": self.tomato,
                "unit": ProduceUnit.KG,
                "price_per_unit": Decimal("80.00"),
                "available_quantity": Decimal("10.00"),
                "min_order_quantity": Decimal("1.00"),
                "harvest_date": self.today,
                "status": ListingStatus.DRAFT,
            },
        )
        with patch("apps.catalog.services.listing_service.delete_storage_object_task.delay"):
            delete_listing(self.owner, draft)
        self.assertFalse(ProduceListing.objects.filter(pk=draft.pk).exists())

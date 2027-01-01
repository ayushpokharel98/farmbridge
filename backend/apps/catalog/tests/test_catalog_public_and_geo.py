"""Tests for public marketplace discovery, privacy rounding, and PostGIS radius search."""

from __future__ import annotations

from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import ListingStatus
from apps.catalog.tests.helpers import (
    make_farm,
    make_listing,
    make_sample_taxonomy,
    make_verified_user,
)
from apps.workspaces.models import VerificationStatus


class CatalogPublicAndGeoTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.u1 = make_verified_user("f1@example.com")
        self.u2 = make_verified_user("f2@example.com")
        self.u3 = make_verified_user("f3@example.com")

        # Hemja (~7.8 km north-west of Pokhara center), approximate location hidden
        self.near_farm = make_farm(
            self.u1,
            name="Hemja Fresh",
            lat=28.2734,
            lng=83.9432,
            show_exact_location=False,
            verification_status=VerificationStatus.VERIFIED,
        )
        # Kathmandu (~145 km away)
        self.far_farm = make_farm(
            self.u2,
            name="Valley Farm",
            lat=27.7172,
            lng=85.3240,
            district="Kathmandu",
        )
        self.inactive_farm = make_farm(
            self.u3,
            name="Closed Farm",
            is_active=False,
        )

        _, self.tomato, _ = make_sample_taxonomy()
        self.active_near = make_listing(
            self.near_farm,
            self.tomato,
            variety_title="Organic Srijana",
            price_per_unit=Decimal("95.00"),
            is_organic=True,
            is_negotiable=True,
        )
        self.active_far = make_listing(
            self.far_farm,
            self.tomato,
            variety_title="Kathmandu Tomato",
            price_per_unit=Decimal("60.00"),
            is_organic=False,
            is_negotiable=False,
        )
        self.draft = make_listing(self.near_farm, self.tomato, status=ListingStatus.DRAFT)
        self.sold_out = make_listing(
            self.near_farm,
            self.tomato,
            available_quantity=Decimal("0.00"),
            status=ListingStatus.SOLD_OUT,
        )
        self.inactive_farm_listing = make_listing(self.inactive_farm, self.tomato)

    def test_public_list_excludes_non_active_and_rounds_private_coordinates(self):
        res = self.client.get("/api/catalog/listings/")
        self.assertEqual(res.status_code, 200)
        ids = {item["id"] for item in res.json()["results"]}
        self.assertEqual(ids, {str(self.active_near.id), str(self.active_far.id)})

        near_item = next(
            item for item in res.json()["results"] if item["id"] == str(self.active_near.id)
        )
        self.assertTrue(near_item["farm"]["is_approximate_location"])
        self.assertEqual(near_item["farm"]["latitude"], 28.27)
        self.assertEqual(near_item["farm"]["longitude"], 83.94)

    def test_postgis_radius_and_nepali_search_filters(self):
        res = self.client.get(
            "/api/catalog/listings/",
            {
                "lat": "28.2096",
                "lng": "83.9856",
                "radius_km": "20",
                "ordering": "distance",
                "q": "गोलभेडा",
                "verified": "true",
                "is_organic": "true",
            },
        )
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], str(self.active_near.id))
        self.assertIsNotNone(results[0]["distance_km"])
        self.assertLess(results[0]["distance_km"], 15)

    def test_detail_allows_sold_out_but_hides_draft(self):
        res_sold = self.client.get(f"/api/catalog/listings/{self.sold_out.id}/")
        self.assertEqual(res_sold.status_code, 200)
        self.assertEqual(res_sold.json()["status"], ListingStatus.SOLD_OUT)

        res_draft = self.client.get(f"/api/catalog/listings/{self.draft.id}/")
        self.assertEqual(res_draft.status_code, 404)

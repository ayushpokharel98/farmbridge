"""API tests for public farm discovery, PostGIS radius queries, and privacy boundaries."""

from __future__ import annotations

from django.core.cache import cache
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.users.models import NepalProvince
from apps.workspaces.tests.test_models import make_verified_user


class PublicFarmsAndPrivacyApiTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.farmer1 = make_verified_user("farmer1@example.com", "Hari", "KC")
        self.farmer2 = make_verified_user("farmer2@example.com", "Maya", "Lama")
        self.outsider = make_verified_user("outsider@example.com", "Rabin", "Bhatta")

    def _create_farm_via_api(self, user, payload):
        self.client.force_authenticate(user=user)
        res = self.client.post("/api/workspaces/farms/", payload, format="json")
        self.client.force_authenticate(user=None)
        return res

    def test_create_farm_requires_location_and_enforces_one_owned_cap(self):
        self.client.force_authenticate(user=self.farmer1)
        # Missing lat/lng rejected
        missing_pin = self.client.post(
            "/api/workspaces/farms/",
            {
                "name": "No Pin Farm",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
            },
            format="json",
        )
        self.assertEqual(missing_pin.status_code, status.HTTP_400_BAD_REQUEST)

        ok = self.client.post(
            "/api/workspaces/farms/",
            {
                "name": "Hemja Fresh Farm",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "latitude": 28.2669,
                "longitude": 83.9389,
            },
            format="json",
        )
        self.assertEqual(ok.status_code, status.HTTP_201_CREATED, ok.data)

        # Second owned farm rejected cleanly with 400
        dup = self.client.post(
            "/api/workspaces/farms/",
            {
                "name": "Second Farm",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "latitude": 28.21,
                "longitude": 83.98,
            },
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

    def test_public_farms_postgis_radius_and_approximate_location_masking(self):
        # Pokhara Hemja (~7.8 km from Pokhara Lakeside center 28.2096, 83.9856)
        r1 = self._create_farm_via_api(
            self.farmer1,
            {
                "name": "Hemja Valley Organics",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "latitude": 28.2669,
                "longitude": 83.9389,
                "show_exact_location": False,
                "primary_focus": "Tomatoes & Greens",
            },
        )
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
        slug1 = r1.data["slug"]

        # Kathmandu (~145 km away from Pokhara)
        r2 = self._create_farm_via_api(
            self.farmer2,
            {
                "name": "Kathmandu Hill Farm",
                "province": NepalProvince.BAGMATI,
                "district": "Kathmandu",
                "municipality": "Kathmandu Metropolitan City",
                "latitude": 27.7172,
                "longitude": 85.3240,
                "show_exact_location": True,
            },
        )
        self.assertEqual(r2.status_code, status.HTTP_201_CREATED)

        # Unauthenticated directory query within 25 km of Pokhara
        res = self.client.get(
            "/api/workspaces/farms/",
            {"lat": 28.2096, "lng": 83.9856, "radius_km": 25, "ordering": "distance"},
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["count"], 1)
        farm_card = res.data["results"][0]
        self.assertEqual(farm_card["slug"], slug1)
        self.assertTrue(farm_card["is_approximate_location"])
        self.assertEqual(farm_card["latitude"], round(28.2669, 2))
        self.assertEqual(farm_card["longitude"], round(83.9389, 2))
        self.assertIsNotNone(farm_card["distance_km"])
        self.assertLess(farm_card["distance_km"], 25)

        # Public storefront works unauthenticated
        detail = self.client.get(f"/api/workspaces/farms/{slug1}/")
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertTrue(detail.data["is_approximate_location"])

    def test_business_and_individual_buyer_profiles_are_strictly_private(self):
        self.client.force_authenticate(user=self.farmer1)
        biz_res = self.client.post(
            "/api/workspaces/businesses/",
            {
                "name": "Lakeside Kitchen",
                "business_type": "restaurant",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "latitude": 28.2096,
                "longitude": 83.9595,
            },
            format="json",
        )
        self.assertEqual(biz_res.status_code, status.HTTP_201_CREATED)
        biz_id = biz_res.data["id"]

        # Unauthenticated cannot access business or individual buyer
        self.client.force_authenticate(user=None)
        self.assertEqual(
            self.client.get(f"/api/workspaces/businesses/{biz_id}/manage/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.get("/api/workspaces/individual-buyer/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Another authenticated user cannot read someone else's business
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(
            self.client.get(f"/api/workspaces/businesses/{biz_id}/manage/").status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Individual buyer upsert works for self only
        ind = self.client.put(
            "/api/workspaces/individual-buyer/",
            {
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "latitude": 28.21,
                "longitude": 83.98,
                "delivery_notes": "Call at main gate",
            },
            format="json",
        )
        self.assertEqual(ind.status_code, status.HTTP_200_OK)
        self.assertEqual(ind.data["delivery_notes"], "Call at main gate")

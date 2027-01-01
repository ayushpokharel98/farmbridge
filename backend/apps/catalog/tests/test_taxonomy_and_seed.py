"""Tests for bilingual taxonomy models, idempotent seeding, and public endpoints."""

from __future__ import annotations

from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from apps.catalog.models import Category, Crop


class TaxonomyAndSeedTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_seed_catalog_is_idempotent_and_includes_other_per_category(self):
        call_command("seed_catalog", stdout=StringIO())
        first_cat_count = Category.objects.count()
        first_crop_count = Crop.objects.count()

        self.assertEqual(first_cat_count, 8)
        self.assertGreaterEqual(first_crop_count, 55)

        for cat in Category.objects.all():
            self.assertTrue(
                cat.crops.filter(is_other=True).exists(),
                f"Category {cat.slug} is missing an 'Other' catch-all crop.",
            )

        # Second run must not duplicate rows
        call_command("seed_catalog", stdout=StringIO())
        self.assertEqual(Category.objects.count(), first_cat_count)
        self.assertEqual(Crop.objects.count(), first_crop_count)

    def test_public_taxonomy_endpoints_and_nepali_search(self):
        call_command("seed_catalog", stdout=StringIO())

        res_cats = self.client.get("/api/catalog/categories/")
        self.assertEqual(res_cats.status_code, 200)
        self.assertEqual(len(res_cats.json()), 8)
        veg = next(c for c in res_cats.json() if c["slug"] == "vegetables")
        self.assertEqual(veg["display_name"], "Vegetables / तरकारी")
        # Catch-all crop should sort last
        self.assertTrue(veg["crops"][-1]["is_other"])

        res_ne = self.client.get("/api/catalog/crops/", {"q": "गोलभेडा"})
        self.assertEqual(res_ne.status_code, 200)
        slugs = [c["slug"] for c in res_ne.json()]
        self.assertIn("tomato", slugs)

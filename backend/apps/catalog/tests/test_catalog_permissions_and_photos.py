"""Tests for listing role permissions, photo validation, reordering, and RustFS cleanup."""

from __future__ import annotations

import io
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from apps.catalog.models import ListingPhoto, ListingStatus, ProduceUnit
from apps.catalog.tests.helpers import (
    make_farm,
    make_listing,
    make_sample_taxonomy,
    make_verified_user,
)
from apps.workspaces.models import FarmMembership, WorkspaceRole


def _make_jpeg_bytes(width: int = 128, height: int = 128) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color=(35, 79, 58)).save(buf, format="JPEG")
    return buf.getvalue()


class CatalogPermissionsAndPhotosTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = make_verified_user("owner@example.com")
        self.manager = make_verified_user("manager@example.com")
        self.member = make_verified_user("member@example.com")
        self.outsider = make_verified_user("outsider@example.com")

        self.farm = make_farm(self.owner)
        FarmMembership.objects.create(
            workspace=self.farm, user=self.manager, role=WorkspaceRole.MANAGER
        )
        FarmMembership.objects.create(
            workspace=self.farm, user=self.member, role=WorkspaceRole.MEMBER
        )
        _, self.tomato, _ = make_sample_taxonomy()
        self.listing = make_listing(self.farm, self.tomato, created_by=self.owner)

    def test_role_permission_matrix(self):
        payload = {
            "crop_id": str(self.tomato.id),
            "variety_title": "Manager Tomato",
            "unit": ProduceUnit.KG,
            "price_per_unit": "90.00",
            "available_quantity": "25.00",
            "min_order_quantity": "5.00",
            "harvest_date": str(timezone.localdate()),
            "status": ListingStatus.ACTIVE,
        }
        url = f"/api/catalog/farms/{self.farm.id}/listings/"

        # Outsider -> 404
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(self.client.get(url).status_code, 404)

        # Member -> read-only
        self.client.force_authenticate(user=self.member)
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 403)

        # Manager -> can create
        self.client.force_authenticate(user=self.manager)
        res = self.client.post(url, payload, format="json")
        self.assertEqual(res.status_code, 201)

    @patch("apps.catalog.services.photo_service.upload_bytes")
    @patch("apps.catalog.services.photo_service.delete_storage_object_task.delay")
    @patch("apps.catalog.api.serializers.listings.generate_presigned_get_url", return_value="https://signed.example/p.jpg")
    def test_photo_validation_max_limit_reorder_and_cleanup(
        self, _mock_sign, mock_delete_delay, mock_upload
    ):
        self.client.force_authenticate(user=self.owner)
        upload_url = f"/api/catalog/farms/{self.farm.id}/listings/{self.listing.id}/photos/"

        # Reject PDF
        bad_pdf = SimpleUploadedFile("doc.pdf", b"%PDF-1.4 fake", content_type="application/pdf")
        res_pdf = self.client.post(upload_url, {"file": bad_pdf}, format="multipart")
        self.assertEqual(res_pdf.status_code, 400)
        mock_upload.assert_not_called()

        # Upload 2 valid JPEGs -> first automatically becomes primary
        p1 = self.client.post(
            upload_url,
            {"file": SimpleUploadedFile("a.jpg", _make_jpeg_bytes(), content_type="image/jpeg")},
            format="multipart",
        )
        p2 = self.client.post(
            upload_url,
            {"file": SimpleUploadedFile("b.jpg", _make_jpeg_bytes(), content_type="image/jpeg")},
            format="multipart",
        )
        self.assertEqual(p1.status_code, 201)
        self.assertEqual(p2.status_code, 201)
        self.assertTrue(p1.json()["is_primary"])
        self.assertFalse(p2.json()["is_primary"])

        id1, id2 = p1.json()["id"], p2.json()["id"]

        # Reorder & switch primary safely
        reorder_url = f"{upload_url}reorder/"
        res_reorder = self.client.patch(
            reorder_url,
            {"ordered_ids": [id2, id1], "primary_photo_id": id2},
            format="json",
        )
        self.assertEqual(res_reorder.status_code, 200)
        self.assertEqual(res_reorder.json()[0]["id"], id2)
        self.assertTrue(res_reorder.json()[0]["is_primary"])

        # Enforce max photo limit
        with override_settings(CATALOG_MAX_LISTING_PHOTOS=2):
            p3 = self.client.post(
                upload_url,
                {"file": SimpleUploadedFile("c.jpg", _make_jpeg_bytes(), content_type="image/jpeg")},
                format="multipart",
            )
            self.assertEqual(p3.status_code, 400)

        # Delete primary photo promotes remaining photo and schedules RustFS cleanup on commit
        with self.captureOnCommitCallbacks(execute=True):
            res_del = self.client.delete(f"{upload_url}{id2}/")
        self.assertEqual(res_del.status_code, 204)
        mock_delete_delay.assert_called_once()
        remaining = ListingPhoto.objects.get(listing=self.listing)
        self.assertEqual(str(remaining.id), id1)
        self.assertTrue(remaining.is_primary)

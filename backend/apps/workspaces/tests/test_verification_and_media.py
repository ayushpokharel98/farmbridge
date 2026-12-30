"""Tests for image-only verification documents, media uploads, and admin email workflow."""

from __future__ import annotations

import io
from unittest.mock import patch

from django.contrib.gis.geos import Point
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.users.models import NepalProvince
from apps.workspaces.models import (
    DocumentReviewStatus,
    VerificationDocument,
    VerificationStatus,
)
from apps.workspaces.services.verification_service import (
    approve_workspace_verification,
    reject_workspace_verification,
)
from apps.workspaces.services.workspace_service import create_farm_workspace
from apps.workspaces.tests.test_models import make_verified_user


def _png_bytes(size: tuple[int, int] = (128, 128)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color=(35, 79, 58)).save(buf, format="PNG")
    return buf.getvalue()


class VerificationAndMediaTests(TestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.client = APIClient()
        self.owner = make_verified_user("farmer@example.com", "Nabin", "Poudel")
        self.admin = make_verified_user("admin@example.com", "Staff", "Admin")
        self.admin.is_staff = True
        self.admin.save(update_fields=["is_staff"])
        self.farm, _ = create_farm_workspace(
            self.owner,
            {
                "name": "Sarangkot Greens",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "location": Point(83.9486, 28.2439, srid=4326),
            },
        )
        self.client.force_authenticate(user=self.owner)

    @patch("apps.workspaces.services.verification_service.delete_storage_object_task.delay")
    @patch("apps.workspaces.api.serializers.location.generate_presigned_get_url")
    @patch("apps.workspaces.services.verification_service.upload_bytes")
    def test_verification_docs_reject_pdf_enforce_limit_and_admin_actions(
        self, mock_upload, mock_presign, mock_delete_delay
    ):
        mock_presign.return_value = "http://localhost:9000/farmbridge-media/private-doc"

        # PDF strictly rejected (images only)
        pdf = SimpleUploadedFile("doc.pdf", b"%PDF-1.4 fake pdf", content_type="application/pdf")
        bad_pdf = self.client.post(
            f"/api/workspaces/farms/{self.farm.id}/verification-documents/",
            {"document_type": "citizenship_front", "file": pdf},
            format="multipart",
        )
        self.assertEqual(bad_pdf.status_code, status.HTTP_400_BAD_REQUEST)
        mock_upload.assert_not_called()

        # Upload 3 valid images
        doc_ids = []
        for idx in range(3):
            img = SimpleUploadedFile(f"doc-{idx}.png", _png_bytes(), content_type="image/png")
            res = self.client.post(
                f"/api/workspaces/farms/{self.farm.id}/verification-documents/",
                {"document_type": "citizenship_front", "file": img, "caption": f"Image {idx}"},
                format="multipart",
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
            doc_ids.append(res.data["id"])

        self.farm.refresh_from_db()
        self.assertEqual(self.farm.verification_status, VerificationStatus.PENDING)

        # 4th doc exceeds max 3 limit
        img4 = SimpleUploadedFile("doc-4.png", _png_bytes(), content_type="image/png")
        too_many = self.client.post(
            f"/api/workspaces/farms/{self.farm.id}/verification-documents/",
            {"document_type": "farm_photo", "file": img4},
            format="multipart",
        )
        self.assertEqual(too_many.status_code, status.HTTP_400_BAD_REQUEST)

        # Reject requires reason and sends email on commit
        with self.assertRaises(ValidationError):
            reject_workspace_verification(self.admin, self.farm, reason="   ")

        with self.captureOnCommitCallbacks(execute=True):
            reject_workspace_verification(self.admin, self.farm, reason="Photo is blurry")
        self.farm.refresh_from_db()
        self.assertEqual(self.farm.verification_status, VerificationStatus.REJECTED)
        self.assertEqual(self.farm.verification_rejection_reason, "Photo is blurry")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Photo is blurry", mail.outbox[0].body)

        # Delete rejected doc schedules RustFS cleanup
        with self.captureOnCommitCallbacks(execute=True):
            del_res = self.client.delete(
                f"/api/workspaces/farms/{self.farm.id}/verification-documents/{doc_ids[0]}/"
            )
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        mock_delete_delay.assert_called_once()

        # Upload replacement and approve via admin service
        replacement = SimpleUploadedFile("clear.png", _png_bytes(), content_type="image/png")
        rep_res = self.client.post(
            f"/api/workspaces/farms/{self.farm.id}/verification-documents/",
            {"document_type": "citizenship_front", "file": replacement},
            format="multipart",
        )
        self.assertEqual(rep_res.status_code, status.HTTP_201_CREATED)

        mail.outbox.clear()
        with self.captureOnCommitCallbacks(execute=True):
            approve_workspace_verification(self.admin, self.farm)
        self.farm.refresh_from_db()
        self.assertEqual(self.farm.verification_status, VerificationStatus.VERIFIED)
        self.assertIsNotNone(self.farm.verified_at)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Verified Farm", mail.outbox[0].body)
        self.assertTrue(
            VerificationDocument.objects.filter(
                pk=rep_res.data["id"], status=DocumentReviewStatus.APPROVED
            ).exists()
        )

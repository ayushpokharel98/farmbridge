"""Tests for authenticated profile updates and RustFS avatar validation."""

from __future__ import annotations

import io
from unittest.mock import patch

from allauth.account.models import EmailAddress
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from apps.users.models import AccountStatus, CustomUser, NepalProvince
from apps.users.services.profile_service import ensure_profile


def _make_image_bytes(fmt: str = "PNG", size: tuple[int, int] = (128, 128)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color=(35, 79, 58)).save(buf, format=fmt)
    return buf.getvalue()


class ProfileAndAvatarApiTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.password = "StrongPassword#2026!"
        self.user = CustomUser.objects.create_user(
            email="verified@example.com",
            password=self.password,
            first_name="Aarav",
            last_name="Gurung",
        )
        self.profile = ensure_profile(self.user)
        EmailAddress.objects.create(
            user=self.user,
            email=self.user.email,
            primary=True,
            verified=True,
        )

    def _authenticate(self, email: str, password: str) -> str:
        res = self.client.post(
            "/api/auth/app/v1/auth/login",
            {"email": email, "password": password},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        token = res.json()["meta"]["access_token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        return token

    def test_unauthenticated_me_returns_401(self):
        res = self.client.get("/api/users/me/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_unverified_user_cannot_access_protected_endpoint(self):
        unverified = CustomUser.objects.create_user(
            email="unverified@example.com",
            password=self.password,
            first_name="Unverified",
            last_name="User",
        )
        ensure_profile(unverified)
        EmailAddress.objects.create(
            user=unverified,
            email=unverified.email,
            primary=True,
            verified=False,
        )
        self.client.force_authenticate(user=unverified)
        res = self.client.get("/api/users/me/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_suspended_user_denied_access_even_with_force_auth(self):
        self.user.account_status = AccountStatus.SUSPENDED
        self.user.save()
        self.client.force_authenticate(user=self.user)
        res = self.client.get("/api/users/me/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_get_and_patch_me_updates_allowed_fields_only(self):
        self._authenticate(self.user.email, self.password)

        get_res = self.client.get("/api/users/me/")
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)
        self.assertEqual(get_res.data["email"], self.user.email)
        self.assertTrue(get_res.data["is_email_verified"])

        patch_res = self.client.patch(
            "/api/users/me/",
            {
                "first_name": "Bikram",
                "display_name": "Bikram Farm",
                "bio": "Organic vegetable producer in Kaski.",
                "phone_number": "+9779846123456",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "preferred_language": "ne",
                # Attempted privilege/identity escalation fields — must be ignored!
                "email": "attacker@example.com",
                "is_staff": True,
                "account_status": "suspended",
                "avatar_key": "evil/key.png",
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK, patch_res.data)
        self.user.refresh_from_db()
        self.profile.refresh_from_db()
        self.assertEqual(self.user.first_name, "Bikram")
        self.assertEqual(self.user.email, "verified@example.com")
        self.assertFalse(self.user.is_staff)
        self.assertEqual(self.user.account_status, AccountStatus.ACTIVE)
        self.assertEqual(self.profile.display_name, "Bikram Farm")
        self.assertEqual(self.profile.province, NepalProvince.GANDAKI)
        self.assertEqual(self.profile.preferred_language, "ne")
        self.assertEqual(self.profile.avatar_key, "")

    @patch("apps.users.services.profile_service.delete_storage_object_task.delay")
    @patch("apps.users.api.serializers.profile.generate_presigned_get_url")
    @patch("apps.users.services.profile_service.upload_bytes")
    def test_avatar_upload_replaces_old_key_and_delete_cleans_up(
        self, mock_upload, mock_presign, mock_delete_delay
    ):
        mock_upload.return_value = "users/test/avatars/new.png"
        mock_presign.return_value = "http://localhost:9000/farmbridge-media/signed"

        self.profile.avatar_key = "users/old/avatars/old.png"
        self.profile.save(update_fields=["avatar_key"])

        self._authenticate(self.user.email, self.password)
        upload_file = SimpleUploadedFile(
            "avatar.png",
            _make_image_bytes("PNG", (128, 128)),
            content_type="image/png",
        )

        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.patch(
                "/api/users/me/avatar/",
                {"avatar": upload_file},
                format="multipart",
            )

        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(
            res.data["avatar_url"],
            "http://localhost:9000/farmbridge-media/signed",
        )
        mock_upload.assert_called_once()
        mock_delete_delay.assert_called_once_with("users/old/avatars/old.png")

        self.profile.refresh_from_db()
        new_key = self.profile.avatar_key
        self.assertTrue(new_key.startswith(f"users/{self.user.pk}/avatars/"))

        mock_delete_delay.reset_mock()
        with self.captureOnCommitCallbacks(execute=True):
            del_res = self.client.delete("/api/users/me/avatar/")
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        self.assertIsNone(del_res.data["avatar_url"])
        mock_delete_delay.assert_called_once_with(new_key)

    @patch("apps.users.services.profile_service.upload_bytes")
    def test_avatar_validation_rejects_disguised_and_invalid_images(self, mock_upload):
        self._authenticate(self.user.email, self.password)

        # Fake JPEG bytes
        fake = SimpleUploadedFile(
            "evil.jpg",
            b"<?php echo 'hack'; ?>",
            content_type="image/jpeg",
        )
        res_fake = self.client.patch("/api/users/me/avatar/", {"avatar": fake}, format="multipart")
        self.assertEqual(res_fake.status_code, status.HTTP_400_BAD_REQUEST)

        # Too small dimensions
        tiny = SimpleUploadedFile(
            "tiny.png",
            _make_image_bytes("PNG", (16, 16)),
            content_type="image/png",
        )
        res_tiny = self.client.patch("/api/users/me/avatar/", {"avatar": tiny}, format="multipart")
        self.assertEqual(res_tiny.status_code, status.HTTP_400_BAD_REQUEST)

        # Oversized payload (> 5 MiB)
        oversized = SimpleUploadedFile(
            "huge.png",
            b"\x89PNG\r\n\x1a\n" + (b"0" * (5 * 1024 * 1024 + 10)),
            content_type="image/png",
        )
        res_big = self.client.patch("/api/users/me/avatar/", {"avatar": oversized}, format="multipart")
        self.assertEqual(res_big.status_code, status.HTTP_400_BAD_REQUEST)

        mock_upload.assert_not_called()

    @patch("apps.users.services.profile_service.delete_storage_object_task.delay")
    @patch("apps.users.services.profile_service.upload_bytes")
    def test_avatar_upload_cleans_up_new_object_if_db_fails(
        self, mock_upload, mock_delete_delay
    ):
        self._authenticate(self.user.email, self.password)
        upload_file = SimpleUploadedFile(
            "avatar.png",
            _make_image_bytes("PNG", (128, 128)),
            content_type="image/png",
        )
        with patch("apps.users.services.profile_service.Profile.objects.select_for_update") as mock_qs:
            mock_qs.side_effect = RuntimeError("DB failure")
            with self.assertRaises(RuntimeError):
                self.client.patch("/api/users/me/avatar/", {"avatar": upload_file}, format="multipart")

        mock_upload.assert_called_once()
        mock_delete_delay.assert_called_once()

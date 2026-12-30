"""End-to-end tests for django-allauth Headless App + RS256 JWT flows."""

from __future__ import annotations

import re
from datetime import timedelta
from unittest.mock import patch

from allauth.account.models import EmailAddress, EmailConfirmation
from allauth.usersessions.models import UserSession
from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.users.models import CustomUser, Profile
from apps.users.services.profile_service import ensure_profile


def _extract_link_key(body: str, segment: str) -> str:
    match = re.search(rf"/{segment}/([^\s\"'<>]+)", body)
    assert match, f"Could not find /{segment}/ key in email body:\n{body}"
    return match.group(1)


class AllauthHeadlessFlowsTests(TestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.client = APIClient()
        self.password = "ComplexPassword#2026!"

    def _signup(self, email: str = "aarav@example.com", **overrides):
        payload = {
            "first_name": "Aarav",
            "last_name": "Gurung",
            "email": email,
            "password": self.password,
            **overrides,
        }
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post("/api/auth/app/v1/auth/signup", payload, format="json")

    def _create_verified_user(self, email: str = "user@example.com") -> CustomUser:
        user = CustomUser.objects.create_user(
            email=email,
            password=self.password,
            first_name="Sita",
            last_name="Thapa",
        )
        ensure_profile(user)
        EmailAddress.objects.create(
            user=user,
            email=user.email,
            primary=True,
            verified=True,
        )
        return user

    def test_signup_creates_user_profile_unverified_email_and_sends_branded_mail(self):
        res = self._signup(email="  Aarav@Example.COM ")
        # Under mandatory verification, allauth returns 401 with verify_email pending flow.
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED, res.content)
        flows = res.json()["data"]["flows"]
        self.assertTrue(any(f["id"] == "verify_email" and f.get("is_pending") for f in flows))

        user = CustomUser.objects.get(email="aarav@example.com")
        self.assertEqual(user.first_name, "Aarav")
        self.assertEqual(user.last_name, "Gurung")
        self.assertFalse(user.is_email_verified)
        self.assertTrue(Profile.objects.filter(user=user).exists())
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("FarmBridge", mail.outbox[0].subject)
        self.assertIn("/verify-email/", mail.outbox[0].body)
        self.assertTrue(len(mail.outbox[0].alternatives) >= 1)

    def test_signup_rolls_back_user_if_profile_creation_fails(self):
        with patch(
            "apps.authentication.adapters.ensure_profile",
            side_effect=RuntimeError("Profile boom"),
        ):
            with self.assertRaises(RuntimeError):
                self._signup(email="rollback@example.com")

        self.assertFalse(CustomUser.objects.filter(email="rollback@example.com").exists())
        self.assertEqual(len(mail.outbox), 0)

    def test_signup_prevents_email_enumeration(self):
        self._create_verified_user("existing@example.com")
        res = self._signup(email="existing@example.com")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(CustomUser.objects.filter(email="existing@example.com").count(), 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("already exists", mail.outbox[0].subject.lower())

    def test_login_blocks_unverified_and_invalid_credentials(self):
        self._signup(email="pending@example.com")
        mail.outbox.clear()

        bad = self.client.post(
            "/api/auth/app/v1/auth/login",
            {"email": "pending@example.com", "password": "WrongPassword!123"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        unverified = self.client.post(
            "/api/auth/app/v1/auth/login",
            {"email": "pending@example.com", "password": self.password},
            format="json",
        )
        self.assertEqual(unverified.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(
            any(
                f["id"] == "verify_email" and f.get("is_pending")
                for f in unverified.json()["data"]["flows"]
            )
        )

    def test_full_verification_login_jwt_refresh_rotation_and_logout_lifecycle(self):
        self._signup(email="lifecycle@example.com")
        key = _extract_link_key(mail.outbox[0].body, "verify-email")

        # Validate key via GET header
        info_res = self.client.get(
            "/api/auth/app/v1/auth/email/verify",
            HTTP_X_EMAIL_VERIFICATION_KEY=key,
        )
        self.assertEqual(info_res.status_code, status.HTTP_200_OK, info_res.content)
        self.assertEqual(info_res.json()["data"]["email"], "lifecycle@example.com")

        # Confirm via POST
        confirm_res = self.client.post(
            "/api/auth/app/v1/auth/email/verify",
            {"key": key},
            format="json",
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_401_UNAUTHORIZED)
        user = CustomUser.objects.get(email="lifecycle@example.com")
        self.assertTrue(user.is_email_verified)

        # Reused key fails
        reuse_res = self.client.post(
            "/api/auth/app/v1/auth/email/verify",
            {"key": key},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Login returns RS256 JWT access + refresh tokens
        login_res = self.client.post(
            "/api/auth/app/v1/auth/login",
            {"email": "lifecycle@example.com", "password": self.password},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK, login_res.content)
        login_payload = login_res.json()
        access_token = login_payload["meta"]["access_token"]
        refresh_token = login_payload["meta"]["refresh_token"]
        self.assertTrue(access_token)
        self.assertTrue(refresh_token)
        self.assertTrue(login_payload["data"]["user"]["is_email_verified"])

        # Access DRF protected endpoint with RS256 Bearer token
        me_res = self.client.get(
            "/api/users/me/",
            HTTP_AUTHORIZATION=f"Bearer {access_token}",
        )
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["email"], "lifecycle@example.com")

        # Rotate refresh token
        refresh_res = self.client.post(
            "/api/auth/app/v1/tokens/refresh",
            {"refresh_token": refresh_token},
            format="json",
        )
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK, refresh_res.content)
        refresh_payload = refresh_res.json()
        new_access = refresh_payload["data"]["access_token"]
        new_refresh = refresh_payload["data"]["refresh_token"]
        self.assertNotEqual(new_refresh, refresh_token)

        # Old refresh token is invalidated
        old_refresh_res = self.client.post(
            "/api/auth/app/v1/tokens/refresh",
            {"refresh_token": refresh_token},
            format="json",
        )
        self.assertEqual(old_refresh_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Logout revokes session so new refresh token stops working
        logout_res = self.client.delete(
            "/api/auth/app/v1/auth/session",
            HTTP_AUTHORIZATION=f"Bearer {new_access}",
        )
        self.assertEqual(logout_res.status_code, status.HTTP_401_UNAUTHORIZED)

        after_logout_refresh = self.client.post(
            "/api/auth/app/v1/tokens/refresh",
            {"refresh_token": new_refresh},
            format="json",
        )
        self.assertEqual(after_logout_refresh.status_code, status.HTTP_400_BAD_REQUEST)

    def test_resend_verification_supersedes_old_link_and_rate_limits(self):
        self._signup(email="resend@example.com")
        old_key = _extract_link_key(mail.outbox[0].body, "verify-email")
        mail.outbox.clear()

        with self.captureOnCommitCallbacks(execute=True):
            resend_res = self.client.post(
                "/api/users/auth/resend-verification/",
                {"email": "RESEND@EXAMPLE.COM"},
                format="json",
            )
        self.assertEqual(resend_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        new_key = _extract_link_key(mail.outbox[0].body, "verify-email")
        self.assertNotEqual(old_key, new_key)

        # Old key no longer works
        old_confirm = self.client.post(
            "/api/auth/app/v1/auth/email/verify",
            {"key": old_key},
            format="json",
        )
        self.assertEqual(old_confirm.status_code, status.HTTP_400_BAD_REQUEST)

        # New key works
        new_confirm = self.client.post(
            "/api/auth/app/v1/auth/email/verify",
            {"key": new_key},
            format="json",
        )
        self.assertEqual(new_confirm.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(CustomUser.objects.get(email="resend@example.com").is_email_verified)

        # Generic 200 for unknown email (enumeration protection)
        unknown_res = self.client.post(
            "/api/users/auth/resend-verification/",
            {"email": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(unknown_res.status_code, status.HTTP_200_OK)
        self.assertEqual(unknown_res.data, resend_res.data)

        # Enforce per-email throttle (3/hour)
        for _ in range(2):
            r = self.client.post(
                "/api/users/auth/resend-verification/",
                {"email": "flood@example.com"},
                format="json",
            )
            self.assertEqual(r.status_code, status.HTTP_200_OK)
        r3 = self.client.post(
            "/api/users/auth/resend-verification/",
            {"email": "flood@example.com"},
            format="json",
        )
        self.assertEqual(r3.status_code, status.HTTP_200_OK)
        r4 = self.client.post(
            "/api/users/auth/resend-verification/",
            {"email": "flood@example.com"},
            format="json",
        )
        self.assertEqual(r4.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_expired_verification_link_rejected(self):
        self._signup(email="expired@example.com")
        key = _extract_link_key(mail.outbox[0].body, "verify-email")
        EmailConfirmation.objects.filter(key=key).update(
            sent=timezone.now() - timedelta(days=2)
        )
        res = self.client.post(
            "/api/auth/app/v1/auth/email/verify",
            {"key": key},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_password_reset_revokes_existing_sessions_and_prevents_enumeration(self):
        user = self._create_verified_user("reset@example.com")
        login_res = self.client.post(
            "/api/auth/app/v1/auth/login",
            {"email": user.email, "password": self.password},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        existing_refresh = login_res.json()["meta"]["refresh_token"]
        self.assertTrue(UserSession.objects.filter(user=user).exists())

        with self.captureOnCommitCallbacks(execute=True):
            req_existing = self.client.post(
                "/api/auth/app/v1/auth/password/request",
                {"email": user.email},
                format="json",
            )
            req_unknown = self.client.post(
                "/api/auth/app/v1/auth/password/request",
                {"email": "doesnotexist@example.com"},
                format="json",
            )
        self.assertEqual(req_existing.status_code, status.HTTP_200_OK)
        self.assertEqual(req_unknown.status_code, status.HTTP_200_OK)

        reset_mail = next(m for m in mail.outbox if user.email in m.to)
        reset_key = _extract_link_key(reset_mail.body, "reset-password")

        # Validate key
        val_res = self.client.get(
            "/api/auth/app/v1/auth/password/reset",
            HTTP_X_PASSWORD_RESET_KEY=reset_key,
        )
        self.assertEqual(val_res.status_code, status.HTTP_200_OK)

        # Reject weak password
        weak_res = self.client.post(
            "/api/auth/app/v1/auth/password/reset",
            {"key": reset_key, "password": "123"},
            format="json",
        )
        self.assertEqual(weak_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Reset with strong password
        new_password = "BrandNewPassword#2027!"
        with self.captureOnCommitCallbacks(execute=True):
            reset_res = self.client.post(
                "/api/auth/app/v1/auth/password/reset",
                {"key": reset_key, "password": new_password},
                format="json",
            )
        self.assertEqual(reset_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Reusing reset link fails
        reuse_res = self.client.post(
            "/api/auth/app/v1/auth/password/reset",
            {"key": reset_key, "password": "AnotherPassword#2028!"},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Previous refresh token is revoked
        refresh_after_reset = self.client.post(
            "/api/auth/app/v1/tokens/refresh",
            {"refresh_token": existing_refresh},
            format="json",
        )
        self.assertEqual(refresh_after_reset.status_code, status.HTTP_400_BAD_REQUEST)

        # New password works
        new_login = self.client.post(
            "/api/auth/app/v1/auth/login",
            {"email": user.email, "password": new_password},
            format="json",
        )
        self.assertEqual(new_login.status_code, status.HTTP_200_OK)

    def test_change_password_and_reauthentication_for_email_management(self):
        user = self._create_verified_user("security@example.com")
        login_res = self.client.post(
            "/api/auth/app/v1/auth/login",
            {"email": user.email, "password": self.password},
            format="json",
        )
        access_token = login_res.json()["meta"]["access_token"]
        headers = {"HTTP_AUTHORIZATION": f"Bearer {access_token}"}

        # Wrong current password rejected
        wrong_pw = self.client.post(
            "/api/auth/app/v1/account/password/change",
            {"current_password": "WrongPassword!99", "new_password": "UpdatedPassword#2027!"},
            format="json",
            **headers,
        )
        self.assertEqual(wrong_pw.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid password change succeeds and rotates the backing session key
        ok_pw = self.client.post(
            "/api/auth/app/v1/account/password/change",
            {"current_password": self.password, "new_password": "UpdatedPassword#2027!"},
            format="json",
            **headers,
        )
        self.assertEqual(ok_pw.status_code, status.HTTP_200_OK)
        rotated_session_token = ok_pw.json()["meta"]["session_token"]

        # Reauthentication succeeds using the rotated session token
        reauth_headers = {"HTTP_X_SESSION_TOKEN": rotated_session_token}
        reauth_res = self.client.post(
            "/api/auth/app/v1/auth/reauthenticate",
            {"password": "UpdatedPassword#2027!"},
            format="json",
            **reauth_headers,
        )
        self.assertEqual(reauth_res.status_code, status.HTTP_200_OK, reauth_res.content)

        # Can list email addresses
        emails_res = self.client.get("/api/auth/app/v1/account/email", **reauth_headers)
        self.assertEqual(emails_res.status_code, status.HTTP_200_OK)
        self.assertEqual(emails_res.json()["data"][0]["email"], user.email)

    def test_login_rate_limiting_returns_429(self):
        user = self._create_verified_user("ratelimit@example.com")
        hit_429 = False
        for _ in range(15):
            res = self.client.post(
                "/api/auth/app/v1/auth/login",
                {"email": user.email, "password": "WrongPassword!123"},
                format="json",
            )
            if res.status_code == status.HTTP_429_TOO_MANY_REQUESTS:
                hit_429 = True
                break
        self.assertTrue(hit_429, "Expected login endpoint to return HTTP 429 under brute force.")

    def test_allauth_deferred_cryptography_submodules_loaded_for_rs256_jwt(self):
        from allauth.core.internal import jwkkit
        from allauth.core.internal.deferred import cryptography as deferred_crypto
        from allauth.headless.tokens.strategies.jwt import internal as jwt_internal
        from django.conf import settings

        self.assertTrue(hasattr(deferred_crypto.hazmat.primitives, "serialization"))
        self.assertTrue(hasattr(deferred_crypto.hazmat.primitives, "ciphers"))
        self.assertTrue(hasattr(deferred_crypto.hazmat.primitives.asymmetric, "rsa"))
        self.assertTrue(hasattr(deferred_crypto, "x509"))
        self.assertTrue(hasattr(deferred_crypto.hazmat, "backends"))

        jwk_dict, private_key = jwkkit.load_jwk_from_pem(settings.HEADLESS_JWT_PRIVATE_KEY)
        self.assertEqual(jwk_dict["kty"], "RSA")
        self.assertIsNotNone(private_key)

        sid = jwt_internal.session_key_to_sid("test-session")
        self.assertEqual(jwt_internal.session_key_from_sid(sid), "test-session")

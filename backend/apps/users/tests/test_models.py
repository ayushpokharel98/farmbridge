"""Tests for CustomUser, CustomUserManager, and Profile invariants."""

from __future__ import annotations

from datetime import date, timedelta

from allauth.account.models import EmailAddress
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.users.models import (
    AccountStatus,
    CustomUser,
    NepalProvince,
    PreferredLanguage,
    Profile,
)
from apps.users.services.profile_service import ensure_profile


class CustomUserAndProfileModelTests(TestCase):
    def test_create_user_normalizes_email_and_omits_username(self):
        user = CustomUser.objects.create_user(
            email="  Aarav.Gurung@Example.COM ",
            password="StrongPassword#2026!",
            first_name=" Aarav ",
            last_name=" Gurung ",
        )
        self.assertEqual(user.email, "aarav.gurung@example.com")
        self.assertEqual(user.first_name, "Aarav")
        self.assertEqual(user.last_name, "Gurung")
        self.assertEqual(user.full_name, "Aarav Gurung")
        self.assertIsNone(user.username)
        self.assertEqual(user.account_status, AccountStatus.ACTIVE)
        self.assertTrue(user.check_password("StrongPassword#2026!"))
        self.assertFalse(user.is_email_verified)

    def test_create_user_requires_email(self):
        with self.assertRaises(ValueError):
            CustomUser.objects.create_user(email="", password="StrongPassword#2026!")

    def test_case_insensitive_email_uniqueness_enforced_by_db(self):
        CustomUser.objects.create_user(
            email="farmer@example.com",
            password="StrongPassword#2026!",
            first_name="Sita",
            last_name="Thapa",
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                # Bypass Python save() normalization to confirm the DB constraint itself.
                CustomUser.objects.bulk_create(
                    [
                        CustomUser(
                            email="FARMER@EXAMPLE.COM",
                            first_name="Duplicate",
                            last_name="User",
                        )
                    ]
                )

    def test_create_superuser_creates_profile_and_verified_primary_email(self):
        admin_user = CustomUser.objects.create_superuser(
            email="Admin@FarmBridge.np",
            password="AdminStrongPassword#2026!",
            first_name="Platform",
            last_name="Admin",
        )
        self.assertTrue(admin_user.is_staff)
        self.assertTrue(admin_user.is_superuser)
        self.assertTrue(admin_user.is_active)
        self.assertTrue(admin_user.is_email_verified)
        self.assertTrue(Profile.objects.filter(user=admin_user).exists())
        email_record = EmailAddress.objects.get(user=admin_user)
        self.assertTrue(email_record.primary)
        self.assertTrue(email_record.verified)

    def test_is_email_verified_derives_from_allauth_email_address(self):
        user = CustomUser.objects.create_user(
            email="verify@example.com",
            password="StrongPassword#2026!",
            first_name="Kiran",
            last_name="Rai",
        )
        addr = EmailAddress.objects.create(
            user=user,
            email=user.email,
            primary=True,
            verified=False,
        )
        self.assertFalse(user.is_email_verified)

        addr.verified = True
        addr.save(update_fields=["verified"])
        refreshed = CustomUser.objects.prefetch_related("emailaddress_set").get(pk=user.pk)
        self.assertTrue(refreshed.is_email_verified)

    def test_suspended_account_forces_is_active_false(self):
        user = CustomUser.objects.create_user(
            email="suspend@example.com",
            password="StrongPassword#2026!",
            first_name="Hari",
            last_name="KC",
        )
        user.account_status = AccountStatus.SUSPENDED
        user.save()
        user.refresh_from_db()
        self.assertFalse(user.is_active)

    def test_ensure_profile_is_idempotent_and_prevents_duplicates(self):
        user = CustomUser.objects.create_user(
            email="profile@example.com",
            password="StrongPassword#2026!",
            first_name="Maya",
            last_name="Lama",
        )
        p1 = ensure_profile(user)
        p2 = ensure_profile(user)
        self.assertEqual(p1.pk, p2.pk)
        self.assertEqual(p1.display_name, "Maya Lama")
        self.assertEqual(p1.country, "NP")
        self.assertEqual(p1.preferred_language, PreferredLanguage.EN)
        self.assertEqual(p1.timezone, "Asia/Kathmandu")

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Profile.objects.create(user=user)

    def test_profile_validation_for_nepal_fields_and_constraints(self):
        user = CustomUser.objects.create_user(
            email="valid@example.com",
            password="StrongPassword#2026!",
            first_name="Nabin",
            last_name="Poudel",
        )
        profile = Profile(
            user=user,
            country="NP",
            timezone="Asia/Kathmandu",
            province=NepalProvince.GANDAKI,
            district="Kaski",
            municipality="Pokhara Metropolitan City",
            phone_number="+9779846000000",
            date_of_birth=date(1995, 5, 10),
        )
        profile.full_clean()

        # Future DOB rejected
        profile.date_of_birth = date.today() + timedelta(days=1)
        with self.assertRaises(ValidationError) as ctx:
            profile.full_clean()
        self.assertIn("date_of_birth", ctx.exception.message_dict)

        # Invalid timezone rejected
        profile.date_of_birth = date(1995, 5, 10)
        profile.timezone = "Mars/Olympus"
        with self.assertRaises(ValidationError) as ctx:
            profile.full_clean()
        self.assertIn("timezone", ctx.exception.message_dict)

        # Invalid country code rejected
        profile.timezone = "Asia/Kathmandu"
        profile.country = "NEP"
        with self.assertRaises(ValidationError) as ctx:
            profile.full_clean()
        self.assertIn("country", ctx.exception.message_dict)

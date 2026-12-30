"""Model constraint tests for ownership caps, XOR FKs, and PostGIS locations."""

from __future__ import annotations

from datetime import timedelta

from allauth.account.models import EmailAddress
from django.contrib.gis.geos import Point
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from apps.users.models import CustomUser, NepalProvince
from apps.users.services.profile_service import ensure_profile
from apps.workspaces.models import (
    BusinessBuyerWorkspace,
    BusinessMembership,
    BusinessType,
    FarmMembership,
    FarmWorkspace,
    IndividualBuyerProfile,
    InvitableRole,
    VerificationDocument,
    VerificationDocumentType,
    WorkspaceInvitation,
    WorkspaceRole,
)


def make_verified_user(email: str, first_name: str = "Test", last_name: str = "User") -> CustomUser:
    user = CustomUser.objects.create_user(
        email=email,
        password="StrongPassword#2026!",
        first_name=first_name,
        last_name=last_name,
    )
    ensure_profile(user)
    EmailAddress.objects.create(user=user, email=user.email, primary=True, verified=True)
    return user


class WorkspaceModelConstraintTests(TestCase):
    def setUp(self):
        self.user = make_verified_user("owner@example.com", "Aarav", "Gurung")
        self.other = make_verified_user("other@example.com", "Sita", "Thapa")
        self.pokhara = Point(83.9856, 28.2096, srid=4326)

    def _create_farm(self, slug: str, owner: CustomUser) -> FarmWorkspace:
        farm = FarmWorkspace.objects.create(
            name=f"Farm {slug}",
            slug=slug,
            province=NepalProvince.GANDAKI,
            district="Kaski",
            municipality="Pokhara Metropolitan City",
            location=self.pokhara,
            created_by=owner,
        )
        return farm

    def _create_business(self, slug: str, owner: CustomUser) -> BusinessBuyerWorkspace:
        return BusinessBuyerWorkspace.objects.create(
            name=f"Biz {slug}",
            slug=slug,
            business_type=BusinessType.RESTAURANT,
            province=NepalProvince.GANDAKI,
            district="Kaski",
            municipality="Pokhara Metropolitan City",
            location=self.pokhara,
            created_by=owner,
        )

    def test_user_can_own_at_most_one_farm_and_join_multiple_as_member(self):
        f1 = self._create_farm("f1", self.user)
        f2 = self._create_farm("f2", self.other)
        FarmMembership.objects.create(workspace=f1, user=self.user, role=WorkspaceRole.OWNER)
        FarmMembership.objects.create(workspace=f2, user=self.other, role=WorkspaceRole.OWNER)

        # User cannot own a second farm
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                f3 = self._create_farm("f3", self.user)
                FarmMembership.objects.create(workspace=f3, user=self.user, role=WorkspaceRole.OWNER)

        # User CAN join f2 as manager/member
        FarmMembership.objects.create(workspace=f2, user=self.user, role=WorkspaceRole.MANAGER)
        self.assertEqual(self.user.farm_memberships.count(), 2)

    def test_user_can_own_at_most_one_business_workspace(self):
        b1 = self._create_business("b1", self.user)
        b2 = self._create_business("b2", self.other)
        BusinessMembership.objects.create(workspace=b1, user=self.user, role=WorkspaceRole.OWNER)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                BusinessMembership.objects.create(workspace=b2, user=self.user, role=WorkspaceRole.OWNER)

    def test_individual_buyer_profile_is_one_to_one_and_validates_ward(self):
        profile = IndividualBuyerProfile(
            user=self.user,
            province=NepalProvince.GANDAKI,
            district="Kaski",
            municipality="Pokhara Metropolitan City",
            ward=40,
            location=self.pokhara,
        )
        with self.assertRaises(ValidationError) as ctx:
            profile.full_clean()
        self.assertIn("ward", ctx.exception.message_dict)

        profile.ward = 10
        profile.full_clean()
        profile.save()

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                IndividualBuyerProfile.objects.create(
                    user=self.user,
                    province=NepalProvince.GANDAKI,
                    district="Kaski",
                    municipality="Pokhara",
                    location=self.pokhara,
                )

    def test_invitation_and_verification_doc_enforce_xor_workspace_fk(self):
        farm = self._create_farm("xor-f", self.user)
        biz = self._create_business("xor-b", self.user)
        expires = timezone.now() + timedelta(days=7)

        # Both set -> rejected
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                WorkspaceInvitation.objects.create(
                    farm_workspace=farm,
                    business_workspace=biz,
                    email="a@example.com",
                    role=InvitableRole.MEMBER,
                    token_hash="h" * 64,
                    invited_by=self.user,
                    expires_at=expires,
                )

        # Neither set -> rejected
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                VerificationDocument.objects.create(
                    document_type=VerificationDocumentType.CITIZENSHIP_FRONT,
                    document_key="verification/none/x.jpg",
                    uploaded_by=self.user,
                )

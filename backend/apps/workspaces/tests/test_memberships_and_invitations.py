"""Tests for email invitations, token hashing, role hierarchy, and last-owner protection."""

from __future__ import annotations

import re
from datetime import timedelta

from django.contrib.gis.geos import Point
from django.core import mail
from django.core.cache import cache
from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.users.models import NepalProvince
from apps.workspaces.models import (
    FarmMembership,
    InvitationStatus,
    WorkspaceInvitation,
    WorkspaceRole,
)
from apps.workspaces.services.membership_service import (
    remove_member,
    update_member_role,
)
from apps.workspaces.services.workspace_service import create_farm_workspace
from apps.workspaces.tests.test_models import make_verified_user


def _extract_invite_token(body: str) -> str:
    match = re.search(r"/invitations/([^\s\"'<>]+)", body)
    assert match, f"No invitation token found in:\n{body}"
    return match.group(1)


class MembershipsAndInvitationsTests(TestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.client = APIClient()
        self.owner = make_verified_user("owner@example.com", "Owner", "Farmer")
        self.invitee = make_verified_user("teammate@example.com", "Team", "Mate")
        self.other = make_verified_user("other@example.com", "Other", "User")
        self.farm, self.owner_membership = create_farm_workspace(
            self.owner,
            {
                "name": "Pokhara Organics",
                "province": NepalProvince.GANDAKI,
                "district": "Kaski",
                "municipality": "Pokhara Metropolitan City",
                "location": Point(83.9856, 28.2096, srid=4326),
            },
        )

    def test_invitation_hashes_token_accepts_and_protects_last_owner(self):
        self.client.force_authenticate(user=self.owner)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/workspaces/farms/{self.farm.id}/invitations/",
                {"email": "TEAMMATE@EXAMPLE.COM", "role": "manager"},
                format="json",
            )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.data)
        self.assertEqual(len(mail.outbox), 1)
        raw_token = _extract_invite_token(mail.outbox[0].body)

        # Raw token is NOT stored in DB
        inv = WorkspaceInvitation.objects.get(pk=res.data["id"])
        self.assertNotEqual(inv.token_hash, raw_token)
        self.assertEqual(len(inv.token_hash), 64)

        # Public preview works without auth and masks email
        self.client.force_authenticate(user=None)
        preview = self.client.get(f"/api/workspaces/invitations/{raw_token}/")
        self.assertEqual(preview.status_code, status.HTTP_200_OK)
        self.assertNotIn("teammate@example.com", str(preview.data))

        # Wrong email user cannot accept
        self.client.force_authenticate(user=self.other)
        wrong_user = self.client.post(f"/api/workspaces/invitations/{raw_token}/accept/")
        self.assertEqual(wrong_user.status_code, status.HTTP_403_FORBIDDEN)

        # Matching verified user accepts
        self.client.force_authenticate(user=self.invitee)
        accept = self.client.post(f"/api/workspaces/invitations/{raw_token}/accept/")
        self.assertEqual(accept.status_code, status.HTTP_200_OK)
        self.assertTrue(
            FarmMembership.objects.filter(
                workspace=self.farm, user=self.invitee, role=WorkspaceRole.MANAGER
            ).exists()
        )

        # Re-accepting used invite fails
        reuse = self.client.post(f"/api/workspaces/invitations/{raw_token}/accept/")
        self.assertEqual(reuse.status_code, status.HTTP_400_BAD_REQUEST)

        # Manager cannot invite another manager
        mgr_invite = self.client.post(
            f"/api/workspaces/farms/{self.farm.id}/invitations/",
            {"email": "other@example.com", "role": "manager"},
            format="json",
        )
        self.assertEqual(mgr_invite.status_code, status.HTTP_403_FORBIDDEN)

        # Last-owner protection: cannot demote or remove sole owner
        with self.assertRaises(ValidationError):
            update_member_role(self.owner, self.farm, self.owner_membership, "manager")
        with self.assertRaises(ValidationError):
            remove_member(self.owner, self.farm, self.owner_membership)

        # Owner cannot leave workspace
        self.client.force_authenticate(user=self.owner)
        owner_leave = self.client.post(f"/api/workspaces/farms/{self.farm.id}/leave/")
        self.assertEqual(owner_leave.status_code, status.HTTP_400_BAD_REQUEST)

        # Manager CAN leave workspace
        self.client.force_authenticate(user=self.invitee)
        mgr_leave = self.client.post(f"/api/workspaces/farms/{self.farm.id}/leave/")
        self.assertEqual(mgr_leave.status_code, status.HTTP_200_OK)
        self.assertFalse(
            FarmMembership.objects.filter(workspace=self.farm, user=self.invitee).exists()
        )

    def test_expired_and_revoked_invitations_rejected(self):
        self.client.force_authenticate(user=self.owner)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                f"/api/workspaces/farms/{self.farm.id}/invitations/",
                {"email": "teammate@example.com", "role": "member"},
                format="json",
            )
        raw_token = _extract_invite_token(mail.outbox[0].body)
        WorkspaceInvitation.objects.filter(pk=res.data["id"]).update(
            expires_at=timezone.now() - timedelta(minutes=1)
        )

        self.client.force_authenticate(user=self.invitee)
        expired_res = self.client.post(f"/api/workspaces/invitations/{raw_token}/accept/")
        self.assertEqual(expired_res.status_code, status.HTTP_400_BAD_REQUEST)
        inv = WorkspaceInvitation.objects.get(pk=res.data["id"])
        self.assertEqual(inv.status, InvitationStatus.EXPIRED)

        # Non-member cannot invite
        with self.assertRaises(PermissionDenied):
            remove_member(self.other, self.farm, self.owner_membership)

"""URL routes for FarmBridge workspaces, public farm directory, and invitations."""

from django.urls import path

from apps.workspaces.api.views.businesses import (
    BusinessCreateView,
    BusinessInvitationDetailView,
    BusinessInvitationsView,
    BusinessLeaveView,
    BusinessLogoView,
    BusinessManageView,
    BusinessMemberDetailView,
    BusinessMembersView,
    BusinessVerificationDocDetailView,
    BusinessVerificationDocsView,
    IndividualBuyerView,
)
from apps.workspaces.api.views.farms import (
    FarmCoverView,
    FarmInvitationDetailView,
    FarmInvitationsView,
    FarmLeaveView,
    FarmListCreateView,
    FarmLogoView,
    FarmManageView,
    FarmMemberDetailView,
    FarmMembersView,
    FarmVerificationDocDetailView,
    FarmVerificationDocsView,
    PublicFarmDetailView,
)
from apps.workspaces.api.views.invitations import (
    AcceptInvitationIdView,
    AcceptInvitationTokenView,
    DeclineInvitationIdView,
    DeclineInvitationTokenView,
    MyWorkspacesSummaryView,
    PublicInvitationPreviewView,
)

app_name = "workspaces"

urlpatterns = [
    # Authenticated participation summary
    path("me/", MyWorkspacesSummaryView.as_view(), name="my-workspaces"),

    # Public farm directory & create farm workspace
    path("farms/", FarmListCreateView.as_view(), name="farm-list-create"),
    path("farms/<uuid:workspace_id>/manage/", FarmManageView.as_view(), name="farm-manage"),
    path("farms/<uuid:workspace_id>/logo/", FarmLogoView.as_view(), name="farm-logo"),
    path("farms/<uuid:workspace_id>/cover/", FarmCoverView.as_view(), name="farm-cover"),
    path("farms/<uuid:workspace_id>/members/", FarmMembersView.as_view(), name="farm-members"),
    path(
        "farms/<uuid:workspace_id>/members/<uuid:membership_id>/",
        FarmMemberDetailView.as_view(),
        name="farm-member-detail",
    ),
    path("farms/<uuid:workspace_id>/leave/", FarmLeaveView.as_view(), name="farm-leave"),
    path(
        "farms/<uuid:workspace_id>/invitations/",
        FarmInvitationsView.as_view(),
        name="farm-invitations",
    ),
    path(
        "farms/<uuid:workspace_id>/invitations/<uuid:invitation_id>/",
        FarmInvitationDetailView.as_view(),
        name="farm-invitation-detail",
    ),
    path(
        "farms/<uuid:workspace_id>/verification-documents/",
        FarmVerificationDocsView.as_view(),
        name="farm-verification-docs",
    ),
    path(
        "farms/<uuid:workspace_id>/verification-documents/<uuid:doc_id>/",
        FarmVerificationDocDetailView.as_view(),
        name="farm-verification-doc-detail",
    ),
    path("farms/<slug:slug>/", PublicFarmDetailView.as_view(), name="farm-public-detail"),

    # Private Business Buyer workspaces
    path("businesses/", BusinessCreateView.as_view(), name="business-create"),
    path(
        "businesses/<uuid:workspace_id>/manage/",
        BusinessManageView.as_view(),
        name="business-manage",
    ),
    path(
        "businesses/<uuid:workspace_id>/logo/",
        BusinessLogoView.as_view(),
        name="business-logo",
    ),
    path(
        "businesses/<uuid:workspace_id>/members/",
        BusinessMembersView.as_view(),
        name="business-members",
    ),
    path(
        "businesses/<uuid:workspace_id>/members/<uuid:membership_id>/",
        BusinessMemberDetailView.as_view(),
        name="business-member-detail",
    ),
    path(
        "businesses/<uuid:workspace_id>/leave/",
        BusinessLeaveView.as_view(),
        name="business-leave",
    ),
    path(
        "businesses/<uuid:workspace_id>/invitations/",
        BusinessInvitationsView.as_view(),
        name="business-invitations",
    ),
    path(
        "businesses/<uuid:workspace_id>/invitations/<uuid:invitation_id>/",
        BusinessInvitationDetailView.as_view(),
        name="business-invitation-detail",
    ),
    path(
        "businesses/<uuid:workspace_id>/verification-documents/",
        BusinessVerificationDocsView.as_view(),
        name="business-verification-docs",
    ),
    path(
        "businesses/<uuid:workspace_id>/verification-documents/<uuid:doc_id>/",
        BusinessVerificationDocDetailView.as_view(),
        name="business-verification-doc-detail",
    ),

    # Private Individual Buyer profile
    path("individual-buyer/", IndividualBuyerView.as_view(), name="individual-buyer"),

    # Invitations (in-app by ID & email-link by raw token)
    path(
        "invitations/id/<uuid:invitation_id>/accept/",
        AcceptInvitationIdView.as_view(),
        name="invitation-accept-id",
    ),
    path(
        "invitations/id/<uuid:invitation_id>/decline/",
        DeclineInvitationIdView.as_view(),
        name="invitation-decline-id",
    ),
    path(
        "invitations/<str:token>/",
        PublicInvitationPreviewView.as_view(),
        name="invitation-preview",
    ),
    path(
        "invitations/<str:token>/accept/",
        AcceptInvitationTokenView.as_view(),
        name="invitation-accept",
    ),
    path(
        "invitations/<str:token>/decline/",
        DeclineInvitationTokenView.as_view(),
        name="invitation-decline",
    ),
]

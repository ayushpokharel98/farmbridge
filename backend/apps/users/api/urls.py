"""URL routes for FarmBridge users and auth helper endpoints."""

from django.urls import path

from apps.authentication.api.views import ResendVerificationView
from apps.users.api.views.profile import AvatarView, MeView

app_name = "users"

urlpatterns = [
    path("me/", MeView.as_view(), name="me"),
    path("me/avatar/", AvatarView.as_view(), name="me-avatar"),
    path(
        "auth/resend-verification/",
        ResendVerificationView.as_view(),
        name="resend-verification",
    ),
]

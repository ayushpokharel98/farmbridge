"""Root URL configuration for the FarmBridge project."""

from django.contrib import admin
from django.db import DatabaseError, connection
from django.http import HttpRequest, JsonResponse
from django.urls import include, path


def health_check(request: HttpRequest) -> JsonResponse:
    """Return service and database connectivity status."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        return JsonResponse(
            {
                "status": "degraded",
                "service": "farmbridge-backend",
                "database": "error",
            },
            status=503,
        )

    return JsonResponse(
        {
            "status": "ok",
            "service": "farmbridge-backend",
            "database": "connected",
        },
        status=200,
    )


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    path("api/auth/", include("allauth.headless.urls")),
    path("api/users/", include("apps.users.api.urls")),
    path("api/workspaces/", include("apps.workspaces.api.urls")),
    path("api/catalog/", include("apps.catalog.api.urls")),
]

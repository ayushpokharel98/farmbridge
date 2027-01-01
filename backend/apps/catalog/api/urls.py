"""URL routes for /api/catalog/."""

from django.urls import path

from apps.catalog.api.views import (
    CategoryListView,
    CropListView,
    FarmListingDetailView,
    FarmListingListCreateView,
    FarmListingPhotoDeleteView,
    FarmListingPhotoReorderView,
    FarmListingPhotoUploadView,
    PublicListingDetailView,
    PublicListingListView,
)

app_name = "catalog"

urlpatterns = [
    # Public taxonomy & marketplace discovery
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("crops/", CropListView.as_view(), name="crop-list"),
    path("listings/", PublicListingListView.as_view(), name="public-listing-list"),
    path(
        "listings/<uuid:listing_id>/",
        PublicListingDetailView.as_view(),
        name="public-listing-detail",
    ),
    # Farm-scoped management
    path(
        "farms/<uuid:farm_id>/listings/",
        FarmListingListCreateView.as_view(),
        name="farm-listing-list-create",
    ),
    path(
        "farms/<uuid:farm_id>/listings/<uuid:listing_id>/",
        FarmListingDetailView.as_view(),
        name="farm-listing-detail",
    ),
    path(
        "farms/<uuid:farm_id>/listings/<uuid:listing_id>/photos/",
        FarmListingPhotoUploadView.as_view(),
        name="farm-listing-photo-upload",
    ),
    path(
        "farms/<uuid:farm_id>/listings/<uuid:listing_id>/photos/reorder/",
        FarmListingPhotoReorderView.as_view(),
        name="farm-listing-photo-reorder",
    ),
    path(
        "farms/<uuid:farm_id>/listings/<uuid:listing_id>/photos/<uuid:photo_id>/",
        FarmListingPhotoDeleteView.as_view(),
        name="farm-listing-photo-delete",
    ),
]

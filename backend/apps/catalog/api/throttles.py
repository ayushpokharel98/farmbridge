"""DRF throttles for catalog mutation endpoints."""

from rest_framework.throttling import UserRateThrottle


class ListingCreateThrottle(UserRateThrottle):
    scope = "catalog_listing_create"


class ListingPhotoUploadThrottle(UserRateThrottle):
    scope = "catalog_photo_upload"

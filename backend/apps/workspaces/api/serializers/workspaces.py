"""Serializers for Farm, Business Buyer, Individual Buyer, and participation summary."""

from __future__ import annotations

from phonenumber_field.serializerfields import PhoneNumberField
from rest_framework import serializers

from apps.users.models import NepalProvince
from apps.workspaces.api.serializers.location import (
    distance_km_from_annotation,
    sign_media_key,
    validate_lat_lng,
)
from apps.workspaces.models import (
    BusinessBuyerWorkspace,
    BusinessType,
    FarmWorkspace,
    IndividualBuyerProfile,
    WorkspaceInvitation,
)


class PublicFarmListSerializer(serializers.ModelSerializer):
    """Public farm card representation; rounds coordinates to ~1 km when exact pin is hidden."""

    logo_url = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    is_approximate_location = serializers.SerializerMethodField()
    is_verified = serializers.BooleanField(read_only=True)
    distance_km = serializers.SerializerMethodField()
    province_display = serializers.CharField(source="get_province_display", read_only=True)

    class Meta:
        model = FarmWorkspace
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "province",
            "province_display",
            "district",
            "municipality",
            "ward",
            "landmark",
            "latitude",
            "longitude",
            "is_approximate_location",
            "show_exact_location",
            "farm_size_label",
            "primary_focus",
            "logo_url",
            "cover_url",
            "verification_status",
            "is_verified",
            "verified_at",
            "distance_km",
            "created_at",
        ]
        read_only_fields = fields

    def get_logo_url(self, obj: FarmWorkspace) -> str | None:
        return sign_media_key(obj.logo_key)

    def get_cover_url(self, obj: FarmWorkspace) -> str | None:
        return sign_media_key(obj.cover_key)

    def get_is_approximate_location(self, obj: FarmWorkspace) -> bool:
        return not obj.show_exact_location

    def get_latitude(self, obj: FarmWorkspace) -> float | None:
        lat = obj.latitude
        if lat is None:
            return None
        return lat if obj.show_exact_location else round(lat, 2)

    def get_longitude(self, obj: FarmWorkspace) -> float | None:
        lng = obj.longitude
        if lng is None:
            return None
        return lng if obj.show_exact_location else round(lng, 2)

    def get_distance_km(self, obj: FarmWorkspace) -> float | None:
        return distance_km_from_annotation(obj)


class PublicFarmDetailSerializer(PublicFarmListSerializer):
    contact_phone = PhoneNumberField(read_only=True)

    class Meta(PublicFarmListSerializer.Meta):
        fields = [*PublicFarmListSerializer.Meta.fields, "contact_phone"]
        read_only_fields = fields


class FarmManageSerializer(serializers.ModelSerializer):
    """Private management view returned to members of the FarmWorkspace."""

    contact_phone = PhoneNumberField(read_only=True)
    logo_url = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    latitude = serializers.FloatField(read_only=True)
    longitude = serializers.FloatField(read_only=True)
    is_verified = serializers.BooleanField(read_only=True)
    province_display = serializers.CharField(source="get_province_display", read_only=True)
    my_role = serializers.SerializerMethodField()

    class Meta:
        model = FarmWorkspace
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "contact_phone",
            "province",
            "province_display",
            "district",
            "municipality",
            "ward",
            "landmark",
            "latitude",
            "longitude",
            "show_exact_location",
            "farm_size_label",
            "primary_focus",
            "logo_url",
            "cover_url",
            "verification_status",
            "is_verified",
            "verified_at",
            "verification_rejection_reason",
            "is_active",
            "my_role",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_logo_url(self, obj: FarmWorkspace) -> str | None:
        return sign_media_key(obj.logo_key)

    def get_cover_url(self, obj: FarmWorkspace) -> str | None:
        return sign_media_key(obj.cover_key)

    def get_my_role(self, obj: FarmWorkspace) -> str | None:
        membership = self.context.get("membership")
        return membership.role if membership else None


class FarmCreateUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, trim_whitespace=True)
    description = serializers.CharField(
        max_length=2000, trim_whitespace=True, allow_blank=True, required=False
    )
    contact_phone = PhoneNumberField(allow_blank=True, allow_null=True, required=False)
    province = serializers.ChoiceField(choices=NepalProvince.choices)
    district = serializers.CharField(max_length=100, trim_whitespace=True)
    municipality = serializers.CharField(max_length=150, trim_whitespace=True)
    ward = serializers.IntegerField(min_value=1, max_value=35, allow_null=True, required=False)
    landmark = serializers.CharField(
        max_length=255, trim_whitespace=True, allow_blank=True, required=False
    )
    latitude = serializers.FloatField(required=False, allow_null=True)
    longitude = serializers.FloatField(required=False, allow_null=True)
    show_exact_location = serializers.BooleanField(required=False)
    farm_size_label = serializers.CharField(
        max_length=100, trim_whitespace=True, allow_blank=True, required=False
    )
    primary_focus = serializers.CharField(
        max_length=255, trim_whitespace=True, allow_blank=True, required=False
    )

    def validate_contact_phone(self, value):
        return value or ""

    def validate(self, attrs):
        point = validate_lat_lng(attrs, require_both=not self.partial)
        attrs.pop("latitude", None)
        attrs.pop("longitude", None)
        if point is not None:
            attrs["location"] = point
        return attrs


class BusinessManageSerializer(serializers.ModelSerializer):
    """Private management view returned to members of the BusinessBuyerWorkspace."""

    contact_phone = PhoneNumberField(read_only=True)
    logo_url = serializers.SerializerMethodField()
    latitude = serializers.FloatField(read_only=True)
    longitude = serializers.FloatField(read_only=True)
    is_verified = serializers.BooleanField(read_only=True)
    province_display = serializers.CharField(source="get_province_display", read_only=True)
    business_type_display = serializers.CharField(
        source="get_business_type_display", read_only=True
    )
    my_role = serializers.SerializerMethodField()

    class Meta:
        model = BusinessBuyerWorkspace
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "business_type",
            "business_type_display",
            "registration_number",
            "contact_phone",
            "province",
            "province_display",
            "district",
            "municipality",
            "ward",
            "landmark",
            "latitude",
            "longitude",
            "logo_url",
            "verification_status",
            "is_verified",
            "verified_at",
            "verification_rejection_reason",
            "is_active",
            "my_role",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_logo_url(self, obj: BusinessBuyerWorkspace) -> str | None:
        return sign_media_key(obj.logo_key)

    def get_my_role(self, obj: BusinessBuyerWorkspace) -> str | None:
        membership = self.context.get("membership")
        return membership.role if membership else None


class BusinessCreateUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, trim_whitespace=True)
    description = serializers.CharField(
        max_length=2000, trim_whitespace=True, allow_blank=True, required=False
    )
    business_type = serializers.ChoiceField(choices=BusinessType.choices)
    registration_number = serializers.CharField(
        max_length=64, trim_whitespace=True, allow_blank=True, required=False
    )
    contact_phone = PhoneNumberField(allow_blank=True, allow_null=True, required=False)
    province = serializers.ChoiceField(choices=NepalProvince.choices)
    district = serializers.CharField(max_length=100, trim_whitespace=True)
    municipality = serializers.CharField(max_length=150, trim_whitespace=True)
    ward = serializers.IntegerField(min_value=1, max_value=35, allow_null=True, required=False)
    landmark = serializers.CharField(
        max_length=255, trim_whitespace=True, allow_blank=True, required=False
    )
    latitude = serializers.FloatField(required=False, allow_null=True)
    longitude = serializers.FloatField(required=False, allow_null=True)

    def validate_contact_phone(self, value):
        return value or ""

    def validate(self, attrs):
        point = validate_lat_lng(attrs, require_both=not self.partial)
        attrs.pop("latitude", None)
        attrs.pop("longitude", None)
        if point is not None:
            attrs["location"] = point
        return attrs


class IndividualBuyerSerializer(serializers.ModelSerializer):
    contact_phone = PhoneNumberField(read_only=True)
    latitude = serializers.FloatField(read_only=True)
    longitude = serializers.FloatField(read_only=True)
    province_display = serializers.CharField(source="get_province_display", read_only=True)

    class Meta:
        model = IndividualBuyerProfile
        fields = [
            "id",
            "province",
            "province_display",
            "district",
            "municipality",
            "ward",
            "landmark",
            "latitude",
            "longitude",
            "contact_phone",
            "delivery_notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class IndividualBuyerWriteSerializer(serializers.Serializer):
    province = serializers.ChoiceField(choices=NepalProvince.choices)
    district = serializers.CharField(max_length=100, trim_whitespace=True)
    municipality = serializers.CharField(max_length=150, trim_whitespace=True)
    ward = serializers.IntegerField(min_value=1, max_value=35, allow_null=True, required=False)
    landmark = serializers.CharField(
        max_length=255, trim_whitespace=True, allow_blank=True, required=False
    )
    latitude = serializers.FloatField(required=False, allow_null=True)
    longitude = serializers.FloatField(required=False, allow_null=True)
    contact_phone = PhoneNumberField(allow_blank=True, allow_null=True, required=False)
    delivery_notes = serializers.CharField(
        max_length=500, trim_whitespace=True, allow_blank=True, required=False
    )

    def validate_contact_phone(self, value):
        return value or ""

    def validate(self, attrs):
        point = validate_lat_lng(attrs, require_both=not self.partial)
        attrs.pop("latitude", None)
        attrs.pop("longitude", None)
        if point is not None:
            attrs["location"] = point
        return attrs


class WorkspaceMediaUploadSerializer(serializers.Serializer):
    file = serializers.FileField()


class PendingUserInvitationSerializer(serializers.ModelSerializer):
    workspace_name = serializers.SerializerMethodField()
    workspace_type = serializers.CharField(read_only=True)
    inviter_name = serializers.SerializerMethodField()
    role_display = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = WorkspaceInvitation
        fields = [
            "id",
            "workspace_type",
            "workspace_name",
            "email",
            "role",
            "role_display",
            "inviter_name",
            "status",
            "expires_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_workspace_name(self, obj: WorkspaceInvitation) -> str:
        ws = obj.workspace
        return ws.name if ws else ""

    def get_inviter_name(self, obj: WorkspaceInvitation) -> str:
        return obj.invited_by.full_name or obj.invited_by.email

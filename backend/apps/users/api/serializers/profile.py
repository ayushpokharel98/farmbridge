"""Serializers for reading and updating account and profile information."""

from __future__ import annotations

import logging
from datetime import date
from zoneinfo import available_timezones

from phonenumber_field.serializerfields import PhoneNumberField
from rest_framework import serializers

from apps.common.storage import StorageError, generate_presigned_get_url
from apps.users.models import (
    CustomUser,
    Gender,
    NepalProvince,
    PreferredLanguage,
    Profile,
)

logger = logging.getLogger(__name__)
_VALID_TIMEZONES = available_timezones()


class ProfileSerializer(serializers.ModelSerializer):
    phone_number = PhoneNumberField(read_only=True)
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = Profile
        fields = [
            "display_name",
            "bio",
            "avatar_url",
            "phone_number",
            "date_of_birth",
            "gender",
            "country",
            "preferred_language",
            "timezone",
            "province",
            "district",
            "municipality",
            "updated_at",
        ]
        read_only_fields = fields

    def get_avatar_url(self, obj: Profile) -> str | None:
        if not obj.avatar_key:
            return None
        try:
            return generate_presigned_get_url(obj.avatar_key)
        except StorageError:
            logger.warning("Could not sign avatar URL for profile_id=%s", obj.pk)
            return None


class AccountSerializer(serializers.ModelSerializer):
    is_email_verified = serializers.BooleanField(read_only=True)
    full_name = serializers.CharField(read_only=True)
    profile = ProfileSerializer(read_only=True)

    class Meta:
        model = CustomUser
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "account_status",
            "is_email_verified",
            "date_joined",
            "last_login",
            "profile",
        ]
        read_only_fields = fields


class AccountProfileUpdateSerializer(serializers.Serializer):
    """Validates safe partial updates to account names and personal profile fields.

    Sensitive fields (email, account_status, staff flags, avatar_key) are
    intentionally excluded.
    """

    first_name = serializers.CharField(max_length=150, trim_whitespace=True, required=False)
    last_name = serializers.CharField(max_length=150, trim_whitespace=True, required=False)
    display_name = serializers.CharField(
        max_length=150, trim_whitespace=True, allow_blank=True, required=False
    )
    bio = serializers.CharField(
        max_length=1000, trim_whitespace=True, allow_blank=True, required=False
    )
    phone_number = PhoneNumberField(allow_blank=True, allow_null=True, required=False)
    date_of_birth = serializers.DateField(allow_null=True, required=False)
    gender = serializers.ChoiceField(
        choices=Gender.choices, allow_blank=True, required=False
    )
    country = serializers.CharField(max_length=2, min_length=2, trim_whitespace=True, required=False)
    preferred_language = serializers.ChoiceField(
        choices=PreferredLanguage.choices, required=False
    )
    timezone = serializers.CharField(max_length=64, trim_whitespace=True, required=False)
    province = serializers.ChoiceField(
        choices=NepalProvince.choices, allow_blank=True, required=False
    )
    district = serializers.CharField(
        max_length=100, trim_whitespace=True, allow_blank=True, required=False
    )
    municipality = serializers.CharField(
        max_length=150, trim_whitespace=True, allow_blank=True, required=False
    )

    def validate_first_name(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("First name cannot be empty.")
        return value

    def validate_last_name(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("Last name cannot be empty.")
        return value

    def validate_country(self, value: str) -> str:
        normalized = value.upper()
        if not normalized.isalpha():
            raise serializers.ValidationError("Country must be a 2-letter ISO code.")
        return normalized

    def validate_timezone(self, value: str) -> str:
        if value not in _VALID_TIMEZONES:
            raise serializers.ValidationError("Select a valid IANA timezone.")
        return value

    def validate_date_of_birth(self, value: date | None) -> date | None:
        if value is None:
            return None
        today = date.today()
        if value > today:
            raise serializers.ValidationError("Date of birth cannot be in the future.")
        age = today.year - value.year - ((today.month, today.day) < (value.month, value.day))
        if age < 13:
            raise serializers.ValidationError("You must be at least 13 years old.")
        return value

    def validate_phone_number(self, value):
        return value or ""

    def split_validated_data(self) -> tuple[dict, dict]:
        user_fields = {"first_name", "last_name"}
        user_data = {k: v for k, v in self.validated_data.items() if k in user_fields}
        profile_data = {k: v for k, v in self.validated_data.items() if k not in user_fields}
        return user_data, profile_data


class AvatarUploadSerializer(serializers.Serializer):
    avatar = serializers.FileField()

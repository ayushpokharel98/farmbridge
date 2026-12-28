"""Personal profile model separated from authentication identity."""

from __future__ import annotations

import re
import uuid
from datetime import date
from zoneinfo import available_timezones

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from phonenumber_field.modelfields import PhoneNumberField

from apps.common.models import TimestampedModel

_ISO_COUNTRY_RE = re.compile(r"^[A-Z]{2}$")
_VALID_TIMEZONES = available_timezones()
_MIN_AGE_YEARS = 13


class Gender(models.TextChoices):
    MALE = "male", "Male"
    FEMALE = "female", "Female"
    NON_BINARY = "non_binary", "Non-binary"
    PREFER_NOT_TO_SAY = "prefer_not_to_say", "Prefer not to say"


class PreferredLanguage(models.TextChoices):
    EN = "en", "English"
    NE = "ne", "Nepali"


class NepalProvince(models.TextChoices):
    KOSHI = "koshi", "Koshi Province"
    MADHESH = "madhesh", "Madhesh Province"
    BAGMATI = "bagmati", "Bagmati Province"
    GANDAKI = "gandaki", "Gandaki Province"
    LUMBINI = "lumbini", "Lumbini Province"
    KARNALI = "karnali", "Karnali Province"
    SUDURPASHCHIM = "sudurpashchim", "Sudurpashchim Province"


class Profile(TimestampedModel):
    """Generic personal profile expandable independently of marketplace roles."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile",
    )

    # Personal information
    display_name = models.CharField(max_length=150, blank=True)
    bio = models.TextField(max_length=1000, blank=True)
    avatar_key = models.CharField(max_length=512, blank=True)
    phone_number = PhoneNumberField(blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(
        max_length=24,
        choices=Gender.choices,
        blank=True,
        default="",
    )

    # Location & preferences
    country = models.CharField(max_length=2, default="NP")
    preferred_language = models.CharField(
        max_length=8,
        choices=PreferredLanguage.choices,
        default=PreferredLanguage.EN,
    )
    timezone = models.CharField(max_length=64, default="Asia/Kathmandu")
    province = models.CharField(
        max_length=32,
        choices=NepalProvince.choices,
        blank=True,
        default="",
    )
    district = models.CharField(max_length=100, blank=True)
    municipality = models.CharField(max_length=150, blank=True)

    class Meta:
        verbose_name = "profile"
        verbose_name_plural = "profiles"

    def clean(self) -> None:
        errors: dict[str, str] = {}

        if self.country:
            normalized_country = self.country.strip().upper()
            if not _ISO_COUNTRY_RE.fullmatch(normalized_country):
                errors["country"] = "Country must be a valid 2-letter ISO code (e.g. NP)."
            else:
                self.country = normalized_country

        if self.timezone and self.timezone not in _VALID_TIMEZONES:
            errors["timezone"] = "Select a valid IANA timezone."

        if self.date_of_birth:
            today = date.today()
            if self.date_of_birth > today:
                errors["date_of_birth"] = "Date of birth cannot be in the future."
            else:
                age = (
                    today.year
                    - self.date_of_birth.year
                    - (
                        (today.month, today.day)
                        < (self.date_of_birth.month, self.date_of_birth.day)
                    )
                )
                if age < _MIN_AGE_YEARS:
                    errors["date_of_birth"] = (
                        f"You must be at least {_MIN_AGE_YEARS} years old."
                    )

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs) -> None:
        if self.country:
            self.country = self.country.strip().upper()
        if self.display_name:
            self.display_name = self.display_name.strip()
        if self.district:
            self.district = self.district.strip()
        if self.municipality:
            self.municipality = self.municipality.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"Profile({self.user.email})"

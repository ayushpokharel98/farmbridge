"""Serializers for FarmBridge authentication helper endpoints."""

from __future__ import annotations

from rest_framework import serializers


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField(trim_whitespace=True, max_length=254)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

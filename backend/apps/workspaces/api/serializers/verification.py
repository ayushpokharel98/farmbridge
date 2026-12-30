"""Serializers for private image-only verification documents."""

from __future__ import annotations

from rest_framework import serializers

from apps.workspaces.api.serializers.location import sign_media_key
from apps.workspaces.models import VerificationDocument, VerificationDocumentType


class VerificationDocumentSerializer(serializers.ModelSerializer):
    document_type_display = serializers.CharField(
        source="get_document_type_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    preview_url = serializers.SerializerMethodField()

    class Meta:
        model = VerificationDocument
        fields = [
            "id",
            "document_type",
            "document_type_display",
            "caption",
            "preview_url",
            "status",
            "status_display",
            "rejection_reason",
            "reviewed_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_preview_url(self, obj: VerificationDocument) -> str | None:
        return sign_media_key(obj.document_key)


class VerificationDocumentUploadSerializer(serializers.Serializer):
    document_type = serializers.ChoiceField(choices=VerificationDocumentType.choices)
    file = serializers.FileField()
    caption = serializers.CharField(
        max_length=255, trim_whitespace=True, allow_blank=True, required=False, default=""
    )

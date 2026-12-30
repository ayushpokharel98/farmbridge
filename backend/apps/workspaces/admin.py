"""Django admin configuration with private document preview and verification actions."""

from __future__ import annotations

from django.contrib import admin, messages
from django.shortcuts import render
from django.utils.html import format_html

from apps.common.storage import StorageError, generate_presigned_get_url
from apps.workspaces.models import (
    BusinessBuyerWorkspace,
    BusinessMembership,
    FarmMembership,
    FarmWorkspace,
    IndividualBuyerProfile,
    VerificationDocument,
    WorkspaceInvitation,
)
from apps.workspaces.services.verification_service import (
    approve_workspace_verification,
    reject_workspace_verification,
)


def _render_doc_preview_link(obj: VerificationDocument) -> str:
    if not obj.document_key:
        return "—"
    try:
        url = generate_presigned_get_url(obj.document_key, expires_in=300)
    except StorageError:
        return "Storage unavailable"
    return format_html('<a href="{}" target="_blank" rel="noopener noreferrer">Open private image</a>', url)


class FarmMembershipInline(admin.TabularInline):
    model = FarmMembership
    extra = 0
    raw_id_fields = ("user", "invited_by")


class BusinessMembershipInline(admin.TabularInline):
    model = BusinessMembership
    extra = 0
    raw_id_fields = ("user", "invited_by")


class VerificationDocumentInline(admin.TabularInline):
    model = VerificationDocument
    extra = 0
    readonly_fields = (
        "document_type",
        "caption",
        "preview_link",
        "status",
        "uploaded_by",
        "reviewed_by",
        "reviewed_at",
        "rejection_reason",
    )
    fields = readonly_fields
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

    @admin.display(description="Private preview (5 min)")
    def preview_link(self, obj: VerificationDocument) -> str:
        return _render_doc_preview_link(obj)


class VerificationReviewMixin:
    @admin.action(description="Approve selected verifications and award badge")
    def approve_selected_verifications(self, request, queryset):
        count = 0
        for workspace in queryset:
            approve_workspace_verification(request.user, workspace)
            count += 1
        self.message_user(
            request,
            f"Approved verification for {count} workspace(s) and queued notification emails.",
            level=messages.SUCCESS,
        )

    @admin.action(description="Reject selected verifications with reason")
    def reject_selected_verifications(self, request, queryset):
        if "apply" in request.POST:
            reason = (request.POST.get("reason") or "").strip()
            if not reason:
                self.message_user(
                    request,
                    "Please enter a rejection reason before submitting.",
                    level=messages.ERROR,
                )
            else:
                count = 0
                for workspace in queryset:
                    reject_workspace_verification(request.user, workspace, reason=reason)
                    count += 1
                self.message_user(
                    request,
                    f"Rejected verification for {count} workspace(s) and queued notification emails.",
                    level=messages.WARNING,
                )
                return None

        return render(
            request,
            "admin/workspaces/reject_verification.html",
            {
                "queryset": queryset,
                "action_checkbox_name": admin.helpers.ACTION_CHECKBOX_NAME,
                "opts": self.model._meta,
                "title": "Reject Verification",
            },
        )


@admin.register(FarmWorkspace)
class FarmWorkspaceAdmin(VerificationReviewMixin, admin.ModelAdmin):
    inlines = (FarmMembershipInline, VerificationDocumentInline)
    list_display = (
        "name",
        "province",
        "district",
        "verification_status",
        "show_exact_location",
        "is_active",
        "created_at",
    )
    list_filter = ("verification_status", "province", "show_exact_location", "is_active")
    search_fields = ("name", "slug", "district", "municipality", "created_by__email")
    readonly_fields = ("id", "slug", "verified_at", "created_at", "updated_at")
    raw_id_fields = ("created_by",)
    actions = ("approve_selected_verifications", "reject_selected_verifications")


@admin.register(BusinessBuyerWorkspace)
class BusinessBuyerWorkspaceAdmin(VerificationReviewMixin, admin.ModelAdmin):
    inlines = (BusinessMembershipInline, VerificationDocumentInline)
    list_display = (
        "name",
        "business_type",
        "province",
        "district",
        "verification_status",
        "is_active",
        "created_at",
    )
    list_filter = ("verification_status", "business_type", "province", "is_active")
    search_fields = ("name", "slug", "district", "municipality", "created_by__email")
    readonly_fields = ("id", "slug", "verified_at", "created_at", "updated_at")
    raw_id_fields = ("created_by",)
    actions = ("approve_selected_verifications", "reject_selected_verifications")


@admin.register(IndividualBuyerProfile)
class IndividualBuyerProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "province", "district", "municipality", "contact_phone", "updated_at")
    list_filter = ("province",)
    search_fields = ("user__email", "district", "municipality")
    readonly_fields = ("id", "created_at", "updated_at")
    raw_id_fields = ("user",)


@admin.register(WorkspaceInvitation)
class WorkspaceInvitationAdmin(admin.ModelAdmin):
    list_display = ("email", "workspace_type", "role", "status", "expires_at", "created_at")
    list_filter = ("status", "role")
    search_fields = ("email",)
    readonly_fields = ("id", "token_hash", "responded_at", "created_at", "updated_at")


@admin.register(VerificationDocument)
class VerificationDocumentAdmin(admin.ModelAdmin):
    list_display = (
        "document_type",
        "status",
        "preview_link",
        "uploaded_by",
        "reviewed_by",
        "created_at",
    )
    list_filter = ("status", "document_type")
    search_fields = ("caption", "uploaded_by__email")
    readonly_fields = (
        "id",
        "document_key",
        "preview_link",
        "reviewed_at",
        "created_at",
        "updated_at",
    )

    @admin.display(description="Private preview (5 min)")
    def preview_link(self, obj: VerificationDocument) -> str:
        return _render_doc_preview_link(obj)

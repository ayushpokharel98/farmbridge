"""Django admin configuration for CustomUser and Profile."""

from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.utils.translation import gettext_lazy as _

from apps.users.models import CustomUser, Profile


class ProfileInline(admin.StackedInline):
    model = Profile
    can_delete = False
    extra = 0
    fields = (
        "display_name",
        "bio",
        "phone_number",
        "date_of_birth",
        "gender",
        "avatar_key",
        "country",
        "preferred_language",
        "timezone",
        "province",
        "district",
        "municipality",
    )


@admin.register(CustomUser)
class CustomUserAdmin(BaseUserAdmin):
    inlines = (ProfileInline,)
    ordering = ("-created_at",)
    list_display = (
        "email",
        "first_name",
        "last_name",
        "account_status",
        "is_email_verified_display",
        "is_staff",
        "created_at",
    )
    list_filter = ("account_status", "is_staff", "is_superuser", "is_active")
    search_fields = ("email", "first_name", "last_name")
    readonly_fields = ("id", "last_login", "date_joined", "created_at", "updated_at")

    fieldsets = (
        (None, {"fields": ("id", "email", "password")}),
        (_("Personal info"), {"fields": ("first_name", "last_name")}),
        (
            _("Status & permissions"),
            {
                "fields": (
                    "account_status",
                    "is_active",
                    "is_staff",
                    "is_superuser",
                    "groups",
                    "user_permissions",
                )
            },
        ),
        (
            _("Important dates"),
            {"fields": ("last_login", "date_joined", "created_at", "updated_at")},
        ),
    )

    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": (
                    "email",
                    "first_name",
                    "last_name",
                    "password1",
                    "password2",
                    "account_status",
                    "is_staff",
                ),
            },
        ),
    )

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .select_related("profile")
            .prefetch_related("emailaddress_set")
        )

    @admin.display(boolean=True, description="Email verified")
    def is_email_verified_display(self, obj: CustomUser) -> bool:
        return obj.is_email_verified


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "display_name",
        "phone_number",
        "country",
        "province",
        "preferred_language",
        "updated_at",
    )
    list_filter = ("country", "province", "preferred_language")
    search_fields = ("user__email", "display_name", "district", "municipality")
    readonly_fields = ("id", "created_at", "updated_at")

"""Producer / Farm workspace model."""

from __future__ import annotations

from django.db import models

from apps.workspaces.models.base import BaseWorkspace


class FarmWorkspace(BaseWorkspace):
    """A farm or producer workspace that showcases and sells ready agricultural produce."""

    workspace_kind = "farm"

    cover_key = models.CharField(max_length=512, blank=True)
    show_exact_location = models.BooleanField(
        default=True,
        help_text="When disabled, public storefronts round coordinates to roughly 1 km.",
    )
    farm_size_label = models.CharField(max_length=100, blank=True)
    primary_focus = models.CharField(max_length=255, blank=True)

    class Meta:
        verbose_name = "farm workspace"
        verbose_name_plural = "farm workspaces"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["is_active", "verification_status"], name="farm_active_verif_idx"),
            models.Index(fields=["province", "district"], name="farm_prov_dist_idx"),
        ]

    def save(self, *args, **kwargs) -> None:
        if self.farm_size_label:
            self.farm_size_label = self.farm_size_label.strip()
        if self.primary_focus:
            self.primary_focus = self.primary_focus.strip()
        super().save(*args, **kwargs)

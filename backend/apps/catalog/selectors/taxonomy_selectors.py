"""Selectors for the bilingual produce taxonomy."""

from __future__ import annotations

from django.db.models import Prefetch, Q, QuerySet

from apps.catalog.models import Category, Crop


def list_active_categories_with_crops() -> QuerySet[Category]:
    """Return active categories with active crops ordered for picker UIs."""
    active_crops = Crop.objects.filter(is_active=True).order_by("is_other", "sort_order", "name_en")
    return (
        Category.objects.filter(is_active=True)
        .prefetch_related(Prefetch("crops", queryset=active_crops))
        .order_by("sort_order", "name_en")
    )


def list_active_crops(
    *,
    query: str = "",
    category_slug: str = "",
) -> QuerySet[Crop]:
    """Return searchable active crops, optionally filtered by category slug."""
    qs = (
        Crop.objects.filter(is_active=True, category__is_active=True)
        .select_related("category")
        .order_by("category__sort_order", "is_other", "sort_order", "name_en")
    )
    cleaned_cat = (category_slug or "").strip().lower()
    if cleaned_cat:
        qs = qs.filter(category__slug=cleaned_cat)

    cleaned_query = (query or "").strip()
    if cleaned_query:
        qs = qs.filter(
            Q(name_en__icontains=cleaned_query)
            | Q(name_ne__icontains=cleaned_query)
            | Q(slug__icontains=cleaned_query)
            | Q(category__name_en__icontains=cleaned_query)
            | Q(category__name_ne__icontains=cleaned_query)
        )
    return qs

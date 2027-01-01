"""Shared enums for the FarmBridge produce catalog."""

from __future__ import annotations

from django.db import models


class ProduceUnit(models.TextChoices):
    KG = "kg", "kg"
    QUINTAL = "quintal", "Quintal (100 kg)"
    TON = "ton", "Metric Ton"
    CRATE = "crate", "Crate"
    BORA = "bora", "Bora / Sack"
    MUTHA = "mutha", "Mutha / Bundle"
    DOZEN = "dozen", "Dozen"
    LITER = "liter", "Liter"
    PIECE = "piece", "Piece"


DISCRETE_UNITS: frozenset[str] = frozenset(
    {
        ProduceUnit.CRATE,
        ProduceUnit.BORA,
        ProduceUnit.MUTHA,
        ProduceUnit.DOZEN,
        ProduceUnit.PIECE,
    }
)


class QualityGrade(models.TextChoices):
    GRADE_A = "grade_a", "Grade A / Premium"
    STANDARD = "standard", "Standard"
    ECONOMY = "economy", "Economy / Mixed"


class ListingStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    ACTIVE = "active", "Active"
    PAUSED = "paused", "Paused"
    SOLD_OUT = "sold_out", "Sold out"
    ARCHIVED = "archived", "Archived"

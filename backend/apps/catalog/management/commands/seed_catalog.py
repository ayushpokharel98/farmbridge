"""Idempotently seed Pokhara/Nepal bilingual produce categories and crops."""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.catalog.models import Category, Crop, ProduceUnit

# (slug, name_en, name_ne, icon_name, crops)
# Each crop tuple: (slug, name_en, name_ne, default_unit, is_other)
SEED_CATEGORIES: list[tuple[str, str, str, str, list[tuple[str, str, str, str, bool]]]] = [
    (
        "vegetables",
        "Vegetables",
        "तरकारी",
        "carrot",
        [
            ("tomato", "Tomato", "गोलभेडा", ProduceUnit.KG, False),
            ("potato", "Potato", "आलु", ProduceUnit.KG, False),
            ("red-onion", "Red Onion", "प्याज", ProduceUnit.KG, False),
            ("cauliflower", "Cauliflower", "काउली", ProduceUnit.KG, False),
            ("cabbage", "Cabbage", "बन्दा", ProduceUnit.KG, False),
            ("radish", "Radish", "मूला", ProduceUnit.KG, False),
            ("carrot", "Carrot", "गाँजर", ProduceUnit.KG, False),
            ("cucumber", "Cucumber", "काँक्रो", ProduceUnit.KG, False),
            ("bitter-gourd", "Bitter Gourd", "तीते करेला", ProduceUnit.KG, False),
            ("bottle-gourd", "Bottle Gourd", "लौका", ProduceUnit.KG, False),
            ("pumpkin", "Pumpkin", "फर्सी", ProduceUnit.KG, False),
            ("brinjal", "Brinjal / Eggplant", "भन्टा", ProduceUnit.KG, False),
            ("green-chili", "Green Chili", "हरियो खुर्सानी", ProduceUnit.KG, False),
            ("capsicum", "Capsicum", "भेडे खुर्सानी", ProduceUnit.KG, False),
            ("green-beans", "Green Beans", "सिमी", ProduceUnit.KG, False),
            ("green-peas", "Green Peas", "हरियो केराउ", ProduceUnit.KG, False),
            ("chayote-iskus", "Chayote (Iskus)", "इस्कुस", ProduceUnit.KG, False),
            ("okra", "Okra", "भिन्डी", ProduceUnit.KG, False),
            ("other-vegetable", "Other Vegetable", "अन्य तरकारी", ProduceUnit.KG, True),
        ],
    ),
    (
        "leafy-greens",
        "Leafy Greens",
        "सागपात",
        "leaf",
        [
            ("rayo-saag", "Rayo Saag (Broadleaf Mustard)", "रायोको साग", ProduceUnit.MUTHA, False),
            ("tori-saag", "Tori Saag (Mustard Greens)", "तोरीको साग", ProduceUnit.MUTHA, False),
            ("palungo", "Palungo (Spinach)", "पालुङ्गो", ProduceUnit.MUTHA, False),
            ("chamsur", "Chamsur (Garden Cress)", "चमसुर", ProduceUnit.MUTHA, False),
            ("methi-saag", "Methi Saag (Fenugreek Greens)", "मेथीको साग", ProduceUnit.MUTHA, False),
            ("coriander-leaves", "Coriander Leaves", "हरियो धनियाँ", ProduceUnit.MUTHA, False),
            ("neuro", "Neuro (Fiddlehead Fern)", "निउरो", ProduceUnit.MUTHA, False),
            ("other-leafy-green", "Other Leafy Green", "अन्य सागपात", ProduceUnit.MUTHA, True),
        ],
    ),
    (
        "fruits",
        "Fruits",
        "फलफूल",
        "apple",
        [
            ("orange-suntala", "Orange (Suntala)", "सुन्तला", ProduceUnit.KG, False),
            ("banana", "Banana", "केरा", ProduceUnit.DOZEN, False),
            ("papaya", "Papaya", "मेवा", ProduceUnit.KG, False),
            ("guava", "Guava", "अम्बा", ProduceUnit.KG, False),
            ("lemon-kagati", "Lemon (Kagati)", "कागती", ProduceUnit.KG, False),
            ("strawberry", "Strawberry", "स्ट्रबेरी", ProduceUnit.KG, False),
            ("kiwi", "Kiwi", "किवी", ProduceUnit.KG, False),
            ("avocado", "Avocado", "एभोकाडो", ProduceUnit.KG, False),
            ("apple", "Apple", "स्याउ", ProduceUnit.KG, False),
            ("litchi", "Litchi", "लिची", ProduceUnit.KG, False),
            ("other-fruit", "Other Fruit", "अन्य फलफूल", ProduceUnit.KG, True),
        ],
    ),
    (
        "grains-pulses",
        "Grains & Pulses",
        "अन्न र दाल",
        "wheat",
        [
            ("jethobudho-rice", "Jethobudho / Basmati Rice", "चामल (जेठोबुढो/बासमती)", ProduceUnit.KG, False),
            ("maize", "Maize (Makai)", "मकै", ProduceUnit.KG, False),
            ("millet-kodo", "Millet (Kodo)", "कोदो", ProduceUnit.KG, False),
            ("buckwheat-phapar", "Buckwheat (Phapar)", "फापर", ProduceUnit.KG, False),
            ("black-lentil", "Black Lentil (Maas)", "मासको दाल", ProduceUnit.KG, False),
            ("red-lentil", "Red Lentil (Musuro)", "मुसुरोको दाल", ProduceUnit.KG, False),
            ("soybean", "Soybean (Bhatmas)", "भटमास", ProduceUnit.KG, False),
            ("kidney-beans", "Kidney Beans (Rajma)", "राजमा", ProduceUnit.KG, False),
            ("other-grain-pulse", "Other Grain or Pulse", "अन्य अन्न वा दाल", ProduceUnit.KG, True),
        ],
    ),
    (
        "spices-herbs",
        "Spices & Herbs",
        "मसला र जडीबुटी",
        "sparkles",
        [
            ("ginger", "Ginger (Aduwa)", "अदुवा", ProduceUnit.KG, False),
            ("garlic", "Garlic (Lasun)", "लसुन", ProduceUnit.KG, False),
            ("turmeric", "Turmeric (Besar)", "बेसार", ProduceUnit.KG, False),
            ("timur", "Timur (Sichuan Pepper)", "टिमुर", ProduceUnit.KG, False),
            ("cardamom", "Large Cardamom (Alaichi)", "अलैंची", ProduceUnit.KG, False),
            ("akabare-chili", "Akabare (Dalle Khursani)", "अकबरे खुर्सानी", ProduceUnit.KG, False),
            ("other-spice-herb", "Other Spice or Herb", "अन्य मसला वा जडीबुटी", ProduceUnit.KG, True),
        ],
    ),
    (
        "dairy-poultry",
        "Dairy & Poultry",
        "दुग्ध र कुखुरा",
        "milk",
        [
            ("fresh-milk", "Fresh Cow / Buffalo Milk", "दूध", ProduceUnit.LITER, False),
            ("local-ghee", "Local Ghee", "घिउ", ProduceUnit.LITER, False),
            ("paneer", "Fresh Paneer", "पनीर", ProduceUnit.KG, False),
            ("local-eggs", "Local Eggs", "लोकल अण्डा", ProduceUnit.CRATE, False),
            ("other-dairy-poultry", "Other Dairy or Poultry", "अन्य दुग्ध वा कुखुराजन्य", ProduceUnit.KG, True),
        ],
    ),
    (
        "honey-processed",
        "Honey & Processed",
        "मह र प्रशोधित",
        "package",
        [
            ("local-honey", "Local Honey", "मह", ProduceUnit.KG, False),
            ("gundruk", "Gundruk", "गुन्द्रुक", ProduceUnit.KG, False),
            ("masyura", "Masyura", "मस्यौरा", ProduceUnit.KG, False),
            ("pokhara-coffee", "Pokhara Coffee Beans", "पोखरा कफी", ProduceUnit.KG, False),
            ("other-processed", "Other Processed Produce", "अन्य प्रशोधित सामग्री", ProduceUnit.KG, True),
        ],
    ),
    (
        "other",
        "Other",
        "अन्य",
        "sprout",
        [
            ("bamboo-shoot", "Bamboo Shoot (Tama)", "तामा", ProduceUnit.KG, False),
            ("oyster-mushroom", "Oyster Mushroom", "कन्ये च्याउ", ProduceUnit.KG, False),
            ("button-mushroom", "Button Mushroom", "गोब्रे च्याउ", ProduceUnit.KG, False),
            ("other-produce", "Other Agricultural Produce", "अन्य कृषि उपज", ProduceUnit.KG, True),
        ],
    ),
]


class Command(BaseCommand):
    help = "Idempotently seed Pokhara/Nepal bilingual produce categories and crops."

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        categories_created = 0
        categories_updated = 0
        crops_created = 0
        crops_updated = 0

        for cat_idx, (cat_slug, cat_en, cat_ne, icon_name, crops) in enumerate(SEED_CATEGORIES):
            category, created = Category.objects.update_or_create(
                slug=cat_slug,
                defaults={
                    "name_en": cat_en,
                    "name_ne": cat_ne,
                    "icon_name": icon_name,
                    "sort_order": cat_idx,
                    "is_active": True,
                },
            )
            if created:
                categories_created += 1
            else:
                categories_updated += 1

            for crop_idx, (crop_slug, crop_en, crop_ne, default_unit, is_other) in enumerate(crops):
                _, crop_created = Crop.objects.update_or_create(
                    slug=crop_slug,
                    defaults={
                        "category": category,
                        "name_en": crop_en,
                        "name_ne": crop_ne,
                        "default_unit": default_unit,
                        "is_other": is_other,
                        "sort_order": crop_idx,
                        "is_active": True,
                    },
                )
                if crop_created:
                    crops_created += 1
                else:
                    crops_updated += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded catalog: {categories_created} categories created, "
                f"{categories_updated} updated; {crops_created} crops created, "
                f"{crops_updated} updated."
            )
        )

"""Strict image validation and EXIF-stripping re-encoding helpers."""

from __future__ import annotations

import io
from dataclasses import dataclass

from django.core.exceptions import ValidationError
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_FORMAT_SPEC = {
    "JPEG": ("image/jpeg", ".jpg"),
    "PNG": ("image/png", ".png"),
    "WEBP": ("image/webp", ".webp"),
}

DEFAULT_MAX_BYTES = 5 * 1024 * 1024  # 5 MiB
DEFAULT_MIN_DIMENSION = 64
DEFAULT_MAX_DIMENSION = 4096

# Guard against decompression bombs before decoding pixel buffers.
Image.MAX_IMAGE_PIXELS = 4096 * 4096


@dataclass(frozen=True)
class SanitizedImage:
    data: bytes
    content_type: str
    extension: str
    width: int
    height: int


def validate_and_sanitize_image(
    uploaded_file,
    *,
    max_bytes: int = DEFAULT_MAX_BYTES,
    min_dimension: int = DEFAULT_MIN_DIMENSION,
    max_dimension: int = DEFAULT_MAX_DIMENSION,
) -> SanitizedImage:
    """Validate actual image bytes, dimensions, and size, then re-encode cleanly.

    Never trusts the client filename or Content-Type header. Re-encoding drops
    EXIF metadata (including GPS coordinates), comments, and trailing payloads.
    """
    file_size = getattr(uploaded_file, "size", None)
    if file_size is None or file_size <= 0:
        raise ValidationError("Uploaded image file is empty.")
    if file_size > max_bytes:
        max_mb = max_bytes / (1024 * 1024)
        raise ValidationError(f"Image must be {max_mb:g} MiB or smaller.")

    try:
        uploaded_file.seek(0)
        with Image.open(uploaded_file) as probe:
            actual_format = (probe.format or "").upper()
            if actual_format not in ALLOWED_FORMAT_SPEC:
                raise ValidationError("Only JPEG, PNG, and WebP images are allowed.")
            probe.verify()
    except ValidationError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        raise ValidationError("Uploaded file is not a valid image.") from exc

    content_type, extension = ALLOWED_FORMAT_SPEC[actual_format]

    try:
        uploaded_file.seek(0)
        with Image.open(uploaded_file) as img:
            width, height = img.size
            if width < min_dimension or height < min_dimension:
                raise ValidationError(
                    f"Image dimensions must be at least {min_dimension}x{min_dimension} pixels."
                )
            if width > max_dimension or height > max_dimension:
                raise ValidationError(
                    f"Image dimensions must not exceed {max_dimension}x{max_dimension} pixels."
                )

            transposed = ImageOps.exif_transpose(img)
            if actual_format == "JPEG":
                clean = transposed.convert("RGB")
                save_kwargs = {"format": "JPEG", "quality": 88, "optimize": True}
            elif actual_format == "PNG":
                if transposed.mode in ("RGBA", "LA") or (
                    transposed.mode == "P" and "transparency" in transposed.info
                ):
                    clean = transposed.convert("RGBA")
                else:
                    clean = transposed.convert("RGB")
                save_kwargs = {"format": "PNG", "optimize": True}
            else:
                if transposed.mode in ("RGBA", "LA") or (
                    transposed.mode == "P" and "transparency" in transposed.info
                ):
                    clean = transposed.convert("RGBA")
                else:
                    clean = transposed.convert("RGB")
                save_kwargs = {"format": "WEBP", "quality": 86, "method": 4}

            output = io.BytesIO()
            clean.save(output, **save_kwargs)
            sanitized_bytes = output.getvalue()
            out_width, out_height = clean.size
    except ValidationError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        raise ValidationError("Could not process the uploaded image.") from exc
    finally:
        uploaded_file.seek(0)

    return SanitizedImage(
        data=sanitized_bytes,
        content_type=content_type,
        extension=extension,
        width=out_width,
        height=out_height,
    )

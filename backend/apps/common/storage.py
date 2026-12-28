"""S3-compatible object storage helpers for RustFS."""

from __future__ import annotations

import logging
import re
from functools import lru_cache
from uuid import uuid4

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from django.conf import settings

logger = logging.getLogger(__name__)


class StorageError(Exception):
    """Raised when an object storage operation fails."""


def _client_cache_key(endpoint_url: str, region_name: str, access_key: str, secret_key: str) -> tuple[str, str, str, str]:
    return (endpoint_url, region_name, access_key, secret_key)


@lru_cache(maxsize=4)
def _build_s3_client(endpoint_url: str, region_name: str, access_key: str, secret_key: str):
    return boto3.client(
        "s3",
        endpoint_url=endpoint_url,
        region_name=region_name,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "path"},
            connect_timeout=5,
            read_timeout=15,
            retries={"max_attempts": 2, "mode": "standard"},
        ),
    )


def get_s3_client(*, public: bool = False):
    """Return a boto3 S3 client configured for internal or public RustFS access."""
    endpoint = settings.RUSTFS_PUBLIC_ENDPOINT if public else settings.RUSTFS_S3_ENDPOINT
    return _build_s3_client(
        endpoint,
        settings.RUSTFS_REGION,
        settings.RUSTFS_ACCESS_KEY,
        settings.RUSTFS_SECRET_KEY,
    )


def get_bucket_name() -> str:
    return settings.RUSTFS_BUCKET


def generate_object_key(*, prefix: str, extension: str) -> str:
    """Generate a collision-free object key under the given prefix."""
    cleaned_prefix = prefix.strip("/")
    if not cleaned_prefix:
        raise ValueError("Object key prefix cannot be empty.")

    normalized_ext = extension.lower()
    if not re.fullmatch(r"\.[a-z0-9]{1,10}", normalized_ext):
        raise ValueError("Invalid file extension.")

    return f"{cleaned_prefix}/{uuid4().hex}{normalized_ext}"


def ensure_bucket_exists() -> None:
    """Create the configured private bucket if it does not already exist."""
    client = get_s3_client(public=False)
    bucket = get_bucket_name()
    try:
        client.head_bucket(Bucket=bucket)
    except ClientError as exc:
        code = str(exc.response.get("Error", {}).get("Code", ""))
        if code in {"404", "NoSuchBucket", "NotFound"}:
            client.create_bucket(Bucket=bucket)
            logger.info("Created RustFS bucket=%s", bucket)
        else:
            raise StorageError("Unable to verify object storage bucket.") from exc
    except BotoCoreError as exc:
        raise StorageError("Unable to connect to object storage.") from exc


def upload_bytes(
    data: bytes,
    *,
    object_key: str,
    content_type: str,
    cache_control: str = "private, max-age=300",
) -> str:
    """Upload sanitized raw bytes to RustFS and return the object key."""
    if not object_key:
        raise ValueError("Object key cannot be empty.")
    client = get_s3_client(public=False)
    try:
        client.put_object(
            Bucket=get_bucket_name(),
            Key=object_key,
            Body=data,
            ContentType=content_type,
            CacheControl=cache_control,
        )
    except (ClientError, BotoCoreError) as exc:
        logger.exception("RustFS upload failed for key_prefix=%s", object_key.rsplit("/", 1)[0])
        raise StorageError("Failed to upload file to object storage.") from exc
    return object_key


def generate_presigned_get_url(object_key: str, *, expires_in: int | None = None) -> str:
    """Return a short-lived presigned GET URL reachable from the user's browser."""
    ttl = expires_in if expires_in is not None else settings.AVATAR_PRESIGNED_URL_EXPIRY
    client = get_s3_client(public=True)
    try:
        return client.generate_presigned_url(
            "get_object",
            Params={"Bucket": get_bucket_name(), "Key": object_key},
            ExpiresIn=ttl,
        )
    except (ClientError, BotoCoreError) as exc:
        logger.warning("Failed to generate presigned URL for key_prefix=%s", object_key.rsplit("/", 1)[0])
        raise StorageError("Failed to generate download URL.") from exc


def delete_object(object_key: str) -> None:
    """Delete an object from RustFS; idempotent when the key does not exist."""
    if not object_key:
        return
    client = get_s3_client(public=False)
    try:
        client.delete_object(Bucket=get_bucket_name(), Key=object_key)
    except ClientError as exc:
        code = str(exc.response.get("Error", {}).get("Code", ""))
        if code in {"404", "NoSuchKey", "NotFound"}:
            return
        raise StorageError("Failed to delete object from storage.") from exc
    except BotoCoreError as exc:
        raise StorageError("Failed to connect to object storage for deletion.") from exc

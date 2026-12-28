"""Shared background tasks for object storage cleanup."""

from __future__ import annotations

import logging

from celery import shared_task

from apps.common.storage import StorageError, delete_object

logger = logging.getLogger(__name__)


@shared_task(
    bind=True,
    autoretry_for=(StorageError,),
    retry_backoff=True,
    retry_backoff_max=600,
    retry_jitter=True,
    max_retries=5,
)
def delete_storage_object_task(self, object_key: str) -> None:
    """Delete a superseded or orphaned object from RustFS with retry/backoff."""
    if not object_key:
        return
    delete_object(object_key)
    logger.info("Deleted storage object key_prefix=%s", object_key.rsplit("/", 1)[0])

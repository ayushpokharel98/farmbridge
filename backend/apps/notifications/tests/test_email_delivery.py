"""Tests for Celery transactional email task idempotency, retries, and log redaction."""

from __future__ import annotations

from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.test import TestCase

from apps.notifications.tasks import send_transactional_email_task


class EmailDeliveryTaskTests(TestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()

    def test_idempotency_prevents_duplicate_email_delivery(self):
        kwargs = {
            "idempotency_key": "unique-email-key-123",
            "template_name": "email_confirmation_signup",
            "subject": "[FarmBridge] Verify your email",
            "text_body": "Verify link: http://testserver/verify-email/secret-token-xyz",
            "html_body": "<p>Verify</p>",
            "to_email": "farmer@example.com",
        }
        first = send_transactional_email_task(**kwargs)
        second = send_transactional_email_task(**kwargs)

        self.assertTrue(first)
        self.assertFalse(second)
        self.assertEqual(len(mail.outbox), 1)

    def test_logs_never_expose_raw_tokens_or_bodies(self):
        secret_token = "SUPER_SECRET_TOKEN_987654"
        with self.assertLogs("apps.notifications.tasks", level="INFO") as cm:
            send_transactional_email_task(
                idempotency_key="log-check-1",
                template_name="password_reset_key",
                subject="[FarmBridge] Reset password",
                text_body=f"http://testserver/reset-password/{secret_token}",
                html_body=f"<a href='http://testserver/reset-password/{secret_token}'>Reset</a>",
                to_email="aarav@example.com",
            )

        combined_logs = "\n".join(cm.output)
        self.assertNotIn(secret_token, combined_logs)
        self.assertNotIn("aarav@example.com", combined_logs)
        self.assertIn("a***@example.com", combined_logs)

    @patch("apps.notifications.tasks.send_rendered_email")
    def test_transient_failure_raises_for_celery_retry(self, mock_send):
        mock_send.side_effect = RuntimeError("SMTP temporarily unavailable")
        with self.assertRaises(RuntimeError):
            send_transactional_email_task(
                idempotency_key="retry-key-1",
                template_name="email_confirmation",
                subject="[FarmBridge] Confirm",
                text_body="body",
                html_body=None,
                to_email="retry@example.com",
            )
        self.assertIsNone(cache.get("email:sent:retry-key-1"))

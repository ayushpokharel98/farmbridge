"""Custom signup form fields integrated into django-allauth Headless signup."""

from __future__ import annotations

from django import forms


class FarmBridgeSignupForm(forms.Form):
    """Collects personal first and last names during email signup."""

    first_name = forms.CharField(
        max_length=150,
        strip=True,
        required=True,
        error_messages={"required": "First name is required."},
    )
    last_name = forms.CharField(
        max_length=150,
        strip=True,
        required=True,
        error_messages={"required": "Last name is required."},
    )

    def signup(self, request, user) -> None:
        # Names are already populated atomically in FarmBridgeAccountAdapter.save_user;
        # keep this hook as a safe no-op so allauth's form contract is satisfied.
        pass

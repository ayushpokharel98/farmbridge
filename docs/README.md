# FarmBridge Documentation

This directory holds architecture and operational documentation for FarmBridge.

## Available Guides

- [Root README](../README.md) — Project overview, stack, setup, and Docker Compose commands
- [Authentication Architecture](AUTHENTICATION.md) — `django-allauth` Headless (App + RS256 JWT), `CustomUser` & `Profile`, async emails, Redis rate limits, RustFS avatars, and production checklist
- [Authentication & Profile API Reference](API_AUTH.md) — Endpoints, contracts, headers, error shapes, and rate limits
- [RustFS Object Storage](../infrastructure/rustfs/README.md) — S3 endpoints, credentials, volumes, and initial bucket setup

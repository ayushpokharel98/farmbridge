#!/usr/bin/env python3
"""Generate an RS256 private key for django-allauth Headless JWT signing.

Usage:
    python backend/generate_key.py [--force] [--output secrets/private_key.pem]
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa


def generate_private_key(output_path: Path, *, force: bool = False) -> Path:
    if output_path.exists() and not force:
        raise FileExistsError(
            f"Refusing to overwrite existing key at {output_path}. "
            "Pass --force to regenerate."
        )

    output_path.parent.mkdir(parents=True, exist_ok=True)

    private_key = rsa.generate_private_key(
        public_exponent=65537,
        key_size=2048,
    )
    pem_bytes = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )

    output_path.write_bytes(pem_bytes)
    try:
        os.chmod(output_path, 0o600)
    except OSError:
        # Windows filesystems may ignore POSIX chmod semantics.
        pass

    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parent / "secrets" / "private_key.pem",
        help="Destination path for the PEM-encoded RSA private key.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Overwrite the destination file if it already exists.",
    )
    args = parser.parse_args()

    path = generate_private_key(args.output, force=args.force)
    print(f"Generated RS256 private key: {path}")


if __name__ == "__main__":
    main()

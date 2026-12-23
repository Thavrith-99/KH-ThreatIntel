"""Create server/.env with new random secrets for this computer. It never replaces a file."""

import os
import secrets
from pathlib import Path

NAMES = ["POSTGRES_PASSWORD", "PUBLIC_DB_PASSWORD", "REVIEWER_DB_PASSWORD", "KHTI_REVIEWER_TOKEN"]
path = Path(__file__).with_name(".env")
try:
    handle = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
except FileExistsError:
    raise SystemExit(f"{path} already exists. Nothing was changed.") from None
with os.fdopen(handle, "w", encoding="utf-8", newline="\n") as file:
    file.writelines(f"{name}={secrets.token_urlsafe(32)}\n" for name in NAMES)
print(f"Wrote {path}. Do not share it or add it to git.")

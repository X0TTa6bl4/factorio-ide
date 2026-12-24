"""SHA-256 digest для нормализованных конфигурационных снимков."""

from __future__ import annotations

import hashlib
import json
from typing import Any


def digest_for_config(config: dict[str, Any]) -> str:
    payload = json.dumps(config, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
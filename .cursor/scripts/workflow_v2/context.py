"""Независимая копия снимка конфигурации в памяти (WF-01, 0013)."""

from __future__ import annotations

import copy
from typing import Any

from .digest import digest_for_config


def create_context_from_snapshot(snapshot: dict[str, Any], digest: str) -> dict[str, Any]:
    if not isinstance(snapshot, dict):
        raise TypeError("snapshot must be a mapping")
    if not isinstance(digest, str) or len(digest) != 64:
        raise ValueError("digest must be a 64-char SHA-256 hex string")
    isolated = copy.deepcopy(snapshot)
    if digest_for_config(isolated) != digest:
        raise ValueError("digest does not match snapshot")
    return isolated
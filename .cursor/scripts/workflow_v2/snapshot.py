"""Утилиты снимка (персистентность — этапы 0003+; в 0013 config не пишет на диск)."""

from __future__ import annotations

from typing import Any

from .digest import digest_for_config


def snapshot_digest(snapshot: dict[str, Any]) -> str:
    return digest_for_config(snapshot)
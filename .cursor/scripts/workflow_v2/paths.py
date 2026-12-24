"""Безопасные пути относительно корня репозитория."""

from __future__ import annotations

from pathlib import Path


def resolve_inside_root(root: Path, rel: str) -> Path | None:
    if not rel or rel.startswith("/") or rel.startswith("\\"):
        return None
    parts = Path(rel).parts
    if ".." in parts:
        return None
    root_abs = root.resolve()
    current = root_abs
    for part in parts:
        candidate = current / part
        if candidate.is_symlink():
            return None
        current = candidate
    try:
        current.resolve().relative_to(root_abs)
    except ValueError:
        return None
    return current
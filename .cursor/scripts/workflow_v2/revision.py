"""Содержательная версия Markdown-постановки (WF-03)."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

from .paths import resolve_inside_root

_CONTENT_NORM_VERSION_DEFAULT = "w03-tests-v1"
_STEP_MAP_LINE = re.compile(
    r"^(\s*-\s*)\[[ xX]\](\s+\[.+?\]\(.+?\)\s*)$",
    re.MULTILINE,
)


def normalize_content_revision(markdown: str) -> str:
    text = markdown.replace("\r\n", "\n")
    if not text.startswith("---"):
        return text
    parts = text.split("---", 2)
    if len(parts) < 3:
        return text
    front, body = parts[1], parts[2]
    front_lines: list[str] = []
    for line in front.splitlines():
        if line.strip().startswith("status:"):
            front_lines.append("status: __NORMALIZED__")
        elif line.strip().startswith("updated:"):
            front_lines.append("updated: __NORMALIZED__")
        else:
            front_lines.append(line)
    body = _STEP_MAP_LINE.sub(r"\1[ ]\2", body)
    return "---\n" + "\n".join(front_lines) + "\n---" + body


def content_revision_digest_from_text(
    markdown: str,
    *,
    norm_version: str = _CONTENT_NORM_VERSION_DEFAULT,
) -> str:
    normalized = normalize_content_revision(markdown)
    payload = json.dumps(
        {
            "normVersion": norm_version,
            "kind": "content-revision",
            "text": normalized,
        },
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def content_revision_digest_for_path(
    root: Path,
    rel: str,
    *,
    norm_version: str | None = None,
) -> str | None:
    resolved = resolve_inside_root(root, rel)
    if resolved is None or not resolved.is_file():
        return None
    try:
        text = resolved.read_text(encoding="utf-8")
    except OSError:
        return None
    version = norm_version if norm_version is not None else _CONTENT_NORM_VERSION_DEFAULT
    return content_revision_digest_from_text(text, norm_version=version)
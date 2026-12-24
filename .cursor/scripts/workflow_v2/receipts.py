"""Идемпотентность requestId для операций без журнала (WF-02)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from .json_strict import JsonStrictError, load_strict_object_bytes
from .paths import resolve_inside_root

RECEIPTS_REL = ".cursor/workflow-v2-receipts.json"


def _canonical_digest(op: str, payload: dict[str, Any]) -> str:
    body = json.dumps({"op": op, "payload": payload}, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(body.encode("utf-8")).hexdigest()


def _receipts_path(root: Path) -> Path | None:
    resolved = resolve_inside_root(root, RECEIPTS_REL)
    return resolved


def load_receipts(root: Path) -> dict[str, Any]:
    path = _receipts_path(root)
    if path is None or not path.is_file():
        return {"schema": 1, "byRequestId": {}}
    try:
        data = load_strict_object_bytes(path.read_bytes())
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return {"schema": 1, "byRequestId": {}}
    if not isinstance(data.get("byRequestId"), dict):
        return {"schema": 1, "byRequestId": {}}
    return data


def save_receipts(root: Path, store: dict[str, Any]) -> None:
    path = _receipts_path(root)
    if path is None:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(store, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def lookup_replay(
    root: Path,
    *,
    request_id: str,
    op: str,
    payload: dict[str, Any],
) -> dict[str, Any] | None:
    store = load_receipts(root)
    entry = store.get("byRequestId", {}).get(request_id)
    if not isinstance(entry, dict):
        return None
    if entry.get("op") != op:
        return None
    digest = _canonical_digest(op, payload)
    if entry.get("digest") != digest:
        return None
    response = entry.get("response")
    if not isinstance(response, dict):
        return None
    replay = json.loads(json.dumps(response, ensure_ascii=False))
    data = replay.get("data")
    if not isinstance(data, dict):
        data = {}
        replay["data"] = data
    data["replay"] = True
    return replay


def store_receipt(
    root: Path,
    *,
    request_id: str,
    op: str,
    payload: dict[str, Any],
    response: dict[str, Any],
) -> None:
    store = load_receipts(root)
    by_id = store.setdefault("byRequestId", {})
    if not isinstance(by_id, dict):
        by_id = {}
        store["byRequestId"] = by_id
    digest = _canonical_digest(op, payload)
    saved = json.loads(json.dumps(response, ensure_ascii=False))
    data = saved.get("data")
    if isinstance(data, dict):
        data["replay"] = False
    by_id[request_id] = {"op": op, "digest": digest, "response": saved}
    save_receipts(root, store)
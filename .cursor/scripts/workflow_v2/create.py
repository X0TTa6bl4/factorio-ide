"""Операция create (WF-02) с резервом номера через журнал эпика (WF-03)."""

from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Any

from .envelope import response_envelope
from .journal import (
    allocate_task_number,
    clear_counter_intent,
    queue_dir_for_epic,
    queue_lock,
    read_counter_intent,
    write_counter_intent,
    write_files_atomic,
)
from .paths import resolve_inside_root
from .receipts import lookup_replay, store_receipt
from .templates import render_create, validate_slug

_SLUG_NUMBER = re.compile(r"^(\d{4})-(task|bug)-")


def _parent_valid(root: Path, parent_rel: str | None, kind: str) -> tuple[Path | None, str | None]:
    if kind == "epic":
        if parent_rel is not None:
            return None, "parent_epic"
        return None, None
    if not parent_rel or not isinstance(parent_rel, str):
        return None, "parent_required"
    resolved = resolve_inside_root(root, parent_rel)
    if resolved is None or not resolved.is_file():
        return None, "parent_path"
    return resolved, None


def _epic_dir_from_parent(root: Path, parent_rel: str) -> Path | None:
    resolved = resolve_inside_root(root, parent_rel)
    if resolved is None:
        return None
    return resolved.parent


def _renumber_slug(slug: str, number: str) -> str:
    if _SLUG_NUMBER.match(slug):
        return f"{number}{slug[4:]}"
    return slug


def _primary_paths(kind: str, rel_paths: list[str]) -> list[str]:
    if kind == "epic":
        return [p for p in rel_paths if p.endswith(".md")][:1] or rel_paths[:1]
    if kind in ("task", "bug"):
        roots = [p for p in rel_paths if "/0000-" in p and p.endswith(".md")]
        plans = [p for p in rel_paths if p.endswith("plan.json")]
        return (roots[:1] + plans[:1]) or rel_paths[:1]
    return rel_paths[:1]


def _target_exists(root: Path, rel_paths: list[str]) -> bool:
    for rel in rel_paths:
        path = resolve_inside_root(root, rel)
        if path is not None and path.exists():
            return True
    return False


def handle_create(
    root: Path,
    *,
    actor: str,
    request_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if actor != "author":
        return response_envelope(status="DENIED", reason="create_denied", next_ops=[])

    replay = lookup_replay(root, request_id=request_id, op="create", payload=payload)
    if replay is not None:
        return replay

    kind = payload.get("kind")
    slug = payload.get("slug")
    parent = payload.get("parent")
    fields = payload.get("fields") or {}
    if not isinstance(kind, str) or not isinstance(slug, str):
        return response_envelope(status="INVALID", reason="create_payload", next_ops=["create"])
    if not isinstance(fields, dict):
        return response_envelope(status="INVALID", reason="create_payload", next_ops=["create"])

    slug_err = validate_slug(kind, slug)
    if slug_err:
        return response_envelope(
            status="INVALID",
            reason=slug_err,
            data={"kind": kind, "slug": slug},
            next_ops=["create"],
        )

    parent_path, parent_err = _parent_valid(root, parent if isinstance(parent, (str, type(None))) else "bad", kind)
    if parent_err:
        return response_envelope(
            status="INVALID",
            reason=parent_err,
            data={"parent": parent},
            next_ops=["create"],
        )

    parent_rel = parent if isinstance(parent, str) else None
    epic_dir = _epic_dir_from_parent(root, parent_rel) if parent_rel else None
    queue_dir = queue_dir_for_epic(epic_dir) if epic_dir is not None else None

    if queue_dir is not None:
        with queue_lock(queue_dir):
            replay_locked = lookup_replay(root, request_id=request_id, op="create", payload=payload)
            if replay_locked is not None:
                return replay_locked

    if queue_dir is not None:
        return _create_under_lock(
            root,
            request_id=request_id,
            payload=payload,
            kind=kind,
            slug=slug,
            parent_rel=parent_rel,
            fields=fields,
            epic_dir=epic_dir,
            queue_dir=queue_dir,
        )

    return _create_under_lock(
        root,
        request_id=request_id,
        payload=payload,
        kind=kind,
        slug=slug,
        parent_rel=parent_rel,
        fields=fields,
        epic_dir=None,
        queue_dir=None,
    )


def _create_under_lock(
    root: Path,
    *,
    request_id: str,
    payload: dict[str, Any],
    kind: str,
    slug: str,
    parent_rel: str | None,
    fields: dict[str, Any],
    epic_dir: Path | None,
    queue_dir: Path | None,
) -> dict[str, Any]:
    reserved_number: str | None = None
    intent_written = False
    if queue_dir is not None and epic_dir is not None and kind in ("task", "bug"):
        with queue_lock(queue_dir):
            reserved_number = allocate_task_number(epic_dir)
            slug = _renumber_slug(slug, reserved_number)
            write_counter_intent(
                queue_dir,
                {
                    "schema": 1,
                    "requestId": request_id,
                    "number": reserved_number,
                    "slug": slug,
                },
            )
            intent_written = True

    if intent_written:
        time.sleep(0.05)

    try:
        files = render_create(kind, slug=slug, parent_rel=parent_rel, fields=fields)
    except ValueError as exc:
        if queue_dir is not None and intent_written:
            with queue_lock(queue_dir):
                clear_counter_intent(queue_dir)
        return response_envelope(
            status="INVALID",
            reason=str(exc),
            data={"kind": kind},
            next_ops=["create"],
        )

    rel_paths = [rel for rel, _ in files]
    if _target_exists(root, rel_paths):
        if queue_dir is not None and intent_written:
            with queue_lock(queue_dir):
                clear_counter_intent(queue_dir)
        return response_envelope(
            status="INVALID",
            reason="already_exists",
            data={"paths": rel_paths},
            next_ops=["create"],
        )

    updates: dict[Path, str] = {}
    try:
        for rel, body in files:
            target = resolve_inside_root(root, rel)
            if target is None:
                raise ValueError("path_escape")
            if target.exists():
                raise ValueError("already_exists")
            target.parent.mkdir(parents=True, exist_ok=True)
            updates[target] = body
        write_files_atomic(updates)
    except ValueError as exc:
        if queue_dir is not None and intent_written:
            with queue_lock(queue_dir):
                clear_counter_intent(queue_dir)
        reason = str(exc)
        if reason == "path_escape":
            return response_envelope(status="INVALID", reason="path_escape", next_ops=["create"])
        return response_envelope(
            status="INVALID",
            reason="already_exists",
            next_ops=["create"],
        )
    except OSError:
        blocked = response_envelope(
            status="BLOCKED",
            reason="create_publish_blocked",
            next_ops=["resume"],
        )
        if reserved_number:
            data = blocked.setdefault("data", {})
            if isinstance(data, dict):
                data["number"] = reserved_number
                data["replay"] = False
        store_receipt(root, request_id=request_id, op="create", payload=payload, response=blocked)
        return blocked

    if queue_dir is not None and intent_written:
        with queue_lock(queue_dir):
            clear_counter_intent(queue_dir)

    primary_paths = _primary_paths(kind, rel_paths)
    data: dict[str, Any] = {"paths": primary_paths, "replay": False}
    if reserved_number:
        data["number"] = reserved_number
    response = response_envelope(
        status="OK",
        reason="created",
        data=data,
        next_ops=[],
    )
    store_receipt(root, request_id=request_id, op="create", payload=payload, response=response)
    data = response.get("data")
    if isinstance(data, dict):
        data["replay"] = False
    return response
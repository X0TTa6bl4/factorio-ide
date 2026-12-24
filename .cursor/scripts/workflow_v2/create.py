"""Операция create (WF-02)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from .envelope import response_envelope
from .paths import resolve_inside_root
from .receipts import lookup_replay, store_receipt
from .templates import render_create, validate_slug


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
    try:
        files = render_create(kind, slug=slug, parent_rel=parent_rel, fields=fields)
    except ValueError as exc:
        return response_envelope(
            status="INVALID",
            reason=str(exc),
            data={"kind": kind},
            next_ops=["create"],
        )

    rel_paths = [rel for rel, _ in files]
    if _target_exists(root, rel_paths):
        return response_envelope(
            status="INVALID",
            reason="already_exists",
            data={"paths": rel_paths},
            next_ops=["create"],
        )

    for rel, body in files:
        target = resolve_inside_root(root, rel)
        if target is None:
            return response_envelope(status="INVALID", reason="path_escape", data={"path": rel}, next_ops=["create"])
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            return response_envelope(
                status="INVALID",
                reason="already_exists",
                data={"path": rel},
                next_ops=["create"],
            )
        target.write_text(body, encoding="utf-8")

    primary_paths = _primary_paths(kind, rel_paths)
    response = response_envelope(
        status="OK",
        reason="created",
        data={"paths": primary_paths, "replay": False},
        next_ops=[],
    )
    store_receipt(root, request_id=request_id, op="create", payload=payload, response=response)
    return response
"""Разбор JSON с отказом при дублях ключей на любом уровне объектов."""

from __future__ import annotations

import json
from typing import Any


class JsonStrictError(ValueError):
    pass


def _object_pairs_hook(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    seen: set[str] = set()
    out: dict[str, Any] = {}
    for key, value in pairs:
        if not isinstance(key, str):
            raise JsonStrictError("key_not_string")
        if key in seen:
            raise JsonStrictError("duplicate_key")
        seen.add(key)
        out[key] = value
    return out


def _reject_non_numeric(value: str) -> Any:
    raise JsonStrictError("non_numeric")


def decode_utf8_strict(data: bytes) -> str:
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise JsonStrictError("utf8") from exc


def loads_strict(text: str) -> Any:
    try:
        return json.loads(
            text,
            object_pairs_hook=_object_pairs_hook,
            parse_constant=_reject_non_numeric,
        )
    except JsonStrictError:
        raise
    except json.JSONDecodeError as exc:
        raise JsonStrictError("json_decode") from exc


def loads_strict_bytes(data: bytes) -> Any:
    return loads_strict(decode_utf8_strict(data))


def load_strict_object(text: str) -> dict[str, Any]:
    value = loads_strict(text)
    if not isinstance(value, dict):
        raise JsonStrictError("not_object")
    return value


def load_strict_object_bytes(data: bytes) -> dict[str, Any]:
    value = loads_strict_bytes(data)
    if not isinstance(value, dict):
        raise JsonStrictError("not_object")
    return value
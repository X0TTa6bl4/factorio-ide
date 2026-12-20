#!/usr/bin/env python3
"""Фиксация версии проверок после TESTS PASS и сверка перед IMPLEMENTATION."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import tempfile

from lib.tasks import find_repo_root


def relative(value: str) -> Path:
    path = Path(value)
    if path.is_absolute() or not path.parts or ".." in path.parts:
        raise ValueError(f"Нужен относительный путь внутри проекта: {value}")
    if any(p in {".git", "node_modules", "__pycache__", ".env"} or p.startswith(".env.")
           for p in path.parts):
        raise ValueError(f"Служебный путь в составе проверок: {value}")
    return path


def local(root: Path, path: Path) -> Path:
    target = root / path
    if target.resolve() != target:
        raise ValueError(f"Символическая ссылка в пути: {path}")
    return target


def file_hash(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def collect(root: Path, inputs: list[str], *, require_all=False) -> dict[str, str]:
    files = {}

    def visit(path: Path):
        key = path.relative_to(root).as_posix()
        if path.is_symlink():
            raise ValueError(f"Ссылка вместо проверяемого файла: {key}")
        if path.is_dir():
            for child in path.iterdir():
                if child.name not in {".git", "__pycache__", "node_modules"}:
                    visit(child)
        elif path.is_file():
            relative(key)
            if key not in files:
                files[key] = file_hash(path)
        else:
            raise ValueError(f"Ожидался обычный файл: {key}")

    for value in inputs:
        path = local(root, relative(value))
        if not path.exists() and not require_all:
            continue
        visit(path)
    if require_all and not files:
        raise ValueError("Нет файлов для фиксации")
    return files


def changes(before, after):
    return {
        "changed": sorted(k for k in before.keys() & after.keys() if before[k] != after[k]),
        "added": sorted(after.keys() - before.keys()),
        "removed": sorted(before.keys() - after.keys()),
    }


def require_pass(media: Path, step: str, review: int, digest: str):
    report = media / f"grok-{step}-tests-{review:02d}.md"
    reports = sorted(media.glob(f"grok-{step}-tests-[0-9][0-9].md"))
    if not reports or reports[-1] != report or report.is_symlink():
        raise ValueError(f"Нет актуальной сводки TESTS для {report.name}")
    text = report.read_text(encoding="utf-8")
    markers = re.findall(r"^TESTS PASS SHA256=([0-9a-f]{64})$", text, re.M)
    if "CHANGES_REQUIRED" in text or markers != [digest]:
        raise ValueError(f"Нет TESTS PASS для этой версии в {report.name}")


def execute(args):
    root = find_repo_root()
    task = relative(args.task)
    if (task.parts[:2] != (".cursor", "tasks") or "media" in task.parts
            or not re.fullmatch(r"[0-9]{4}-.+\.md", task.name)
            or not local(root, task).is_file()):
        raise ValueError("Укажите файл задания .cursor/tasks/.../NNNN-имя.md")
    step = task.name[:4]
    media = local(root, task.parent / "media")
    manifest = local(root, task.parent / "media" / f"{step}-tests-manifest.json")
    checking = args.action == "check"
    if checking:
        raw = manifest.read_bytes()
        data = json.loads(raw)
        if not isinstance(data, dict) or data.get("schema") != 1 or data.get("task") != task.as_posix():
            raise ValueError("Неверная схема или задание в манифесте")
    else:
        inputs = sorted({relative(p).as_posix() for p in args.include})
        for value in inputs:
            path = local(root, Path(value))
            if path == media or path in media.parents or path == manifest or (
                    path.parent == media and path.name.startswith("grok-")):
                raise ValueError(f"Укажите входы проверки отдельно от отчётов: {value}")
        data = {
            "schema": 1,
            "task": task.as_posix(),
            "review": args.review,
            "inputs": inputs,
            "copy_root": relative(args.copy_root).as_posix() if args.copy_root is not None else None,
            "files": collect(root, inputs, require_all=True),
        }
        raw = (json.dumps(data, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode()

    digest = hashlib.sha256(raw).hexdigest()
    if args.action != "preview":
        require_pass(media, step, data["review"], digest)
    expected = data["files"]
    result = {
        "action": args.action, "review": data["review"], "sha256": digest,
        "manifest": manifest.relative_to(root).as_posix(), "count": len(expected),
    }
    if args.action == "preview":
        result["files"] = sorted(expected)
    mismatch = False
    if checking:
        diff = changes(expected, collect(root, data["inputs"]))
        result.update(diff)
        mismatch = any(diff.values())
    if data["copy_root"]:
        copy = local(root, relative(data["copy_root"]))
        diff = changes(expected, collect(copy, data["inputs"]))
        result["copy"] = diff
        mismatch = mismatch or any(diff.values())

    if args.action == "save" and not mismatch:
        # Замена возможна только для версии, отмеченной в последнем TESTS PASS.
        with tempfile.TemporaryDirectory(dir=media) as tmp:
            pending = Path(tmp) / manifest.name
            pending.write_bytes(raw)
            pending.replace(manifest)
    result["status"] = "mismatch" if mismatch else "ok"
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    return int(mismatch)


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    commands = parser.add_subparsers(dest="action", required=True)
    for action in ("preview", "save", "check"):
        sub = commands.add_parser(action, allow_abbrev=False)
        sub.add_argument("--task", required=True, help="Путь к файлу задания от корня проекта")
        if action != "check":
            sub.add_argument("--review", required=True, type=int, choices=range(1, 11))
            sub.add_argument("--include", required=True, action="append", help="Файл или каталог, можно повторять")
            sub.add_argument("--copy-root", help="Корень изолированной копии внутри проекта")
    args = parser.parse_args()
    try:
        return execute(args)
    except (OSError, ValueError, KeyError, TypeError, RuntimeError) as exc:
        print(f"Ошибка манифеста: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Фиксация версии проверок после TESTS PASS и сверка перед IMPLEMENTATION."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from lib.tasks import find_repo_root, read_task_doc
from lib.workflow import history, launches, read_state, validate_manifest_action
from lib.reviews import reports, stage_dir, verdict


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


def plan_hash(path: Path, legacy: str | None) -> str:
    """Only flat TESTS step metadata can change after acceptance."""
    raw = path.read_bytes()
    header = re.match(rb"---\r?\n(.*?)^---\r?$", raw, re.M | re.S)
    if not header or not re.search(rb"^type: subtask\r?$", header[1], re.M):
        return hashlib.sha256(raw).hexdigest()
    fields = header[1]
    for key in (b"status", b"updated"):
        if len(re.findall(rb"^" + key + rb":", fields, re.M)) > 1:
            return hashlib.sha256(raw).hexdigest()
    if legacy is not None:
        # Old manifests signed the exact in-progress bytes. Never rewrite them.
        previous = re.sub(rb"^status: done(?=\r?$)", b"status: in-progress", fields, flags=re.M)
        if hashlib.sha256(raw[:header.start(1)] + previous + raw[header.end(1):]).hexdigest() == legacy:
            return legacy
        return hashlib.sha256(raw).hexdigest()
    fields = re.sub(rb"^status: (?:draft|planned|in-progress|blocked|done|cancelled)(?=\r?$)",
                    b"status: <status>", fields, flags=re.M)
    fields = re.sub(rb"^updated: [0-9]{4}-[0-9]{2}-[0-9]{2}(?=\r?$)",
                    b"updated: <updated>", fields, flags=re.M)
    return hashlib.sha256(raw[:header.start(1)] + fields + raw[header.end(1):]).hexdigest()


def collect(root: Path, inputs: list[str], *, task: Path, require_all=False, legacy=None) -> dict[str, str]:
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
                if (path.parent == root / task.parent
                        and re.fullmatch(r"[0-9]{2}00-tests(?:-[^/]+)?\.md", path.name)):
                    files[key] = plan_hash(path, legacy.get(key) if legacy is not None else None)
                else:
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


def current_files(root, data):
    mode = data.get("plan_hash", "raw")
    if mode not in ("raw", "metadata-v1"):
        raise ValueError("Неизвестное правило хеширования плана TESTS")
    return collect(root, data["inputs"], task=relative(data["task"]),
                   legacy=data["files"] if mode == "raw" else None)


def changes(before, after):
    return {
        "changed": sorted(k for k in before.keys() & after.keys() if before[k] != after[k]),
        "added": sorted(after.keys() - before.keys()),
        "removed": sorted(before.keys() - after.keys()),
    }


def require_pass(media: Path, step: str, review: int, digest: str):
    history = reports(media, step, "tests")
    if not history or len(history) != review:
        raise ValueError(f"Нет актуальной сводки TESTS для {step}, ревью {review}")
    report = history[-1]
    text = report.read_text(encoding="utf-8")
    markers = re.findall(r"^TESTS PASS SHA256=([0-9a-f]{64})$", text, re.M)
    if "CHANGES_REQUIRED" in text or markers != [digest] or verdict(report) != "PASS":
        raise ValueError(f"Нет TESTS PASS для этой версии в {report.name}")


def manifest_paths(root, task, state, *, existing=False):
    """Новый бюджет TESTS не перезаписывает манифест предыдущего запуска."""
    step = task.name[:4]
    media = task.parent / "media"
    launch = 1 + len(launches(task, "TESTS", state))
    filename = "manifest.json" if launch == 1 else f"manifest-launch-{launch:02d}.json"
    current = local(root, (stage_dir(media, step, "tests") / filename).relative_to(root))
    legacy = media / f"{step}-tests-manifest.json"
    if existing and launch == 1 and not current.exists() and legacy.exists():
        current = local(root, legacy.relative_to(root))
    return current, legacy


def check_manifest(root, task, state):
    """Сверка для допуска к реализации и приёмки без вывода CLI."""
    step = task.name[:4]
    media = task.parent / "media"
    path, _ = manifest_paths(root, task, state, existing=True)
    raw = path.read_bytes()
    data = json.loads(raw)
    if data["schema"] != 1 or data["task"] != task.relative_to(root).as_posix():
        raise ValueError("Неверный манифест")
    digest = hashlib.sha256(raw).hexdigest()
    require_pass(media, step, data["review"], digest)
    roots = [root]
    if data["copy_root"]:
        roots.append(local(root, relative(data["copy_root"])))
    for base in roots:
        if not data["files"] or current_files(base, data) != data["files"]:
            raise ValueError("Изменились входы TESTS")
    return digest


def check_commit(root, task, revision):
    """Отдельная историческая сверка. Никогда не выдаёт допуск рабочему дереву."""
    if not re.fullmatch(r"[0-9a-fA-F]{7,64}", revision):
        raise ValueError("Укажите SHA коммита закрытия")

    def git(*args):
        proc = subprocess.run(["git", "--literal-pathspecs", *args], cwd=root,
                              capture_output=True, timeout=30)
        if proc.returncode:
            raise ValueError(proc.stderr.decode(errors="replace").strip() or "Ошибка чтения Git")
        return proc.stdout

    commit = git("rev-parse", "--verify", revision + "^{commit}").decode().strip()
    with tempfile.TemporaryDirectory() as directory:
        snapshot = Path(directory).resolve()

        def extract(paths):
            # Только обычные файлы из дерева коммита. Без checkout и выполнения кода из Git.
            names = [relative(str(p)).as_posix() for p in paths]
            if not names:
                raise ValueError("Нет исторических входов")
            for row in git("ls-tree", "-rz", commit, "--", *names).split(b"\0"):
                if not row:
                    continue
                header, name = row.split(b"\t", 1)
                mode, kind, oid = header.split()
                dest = local(snapshot, relative(name.decode()))
                if kind != b"blob" or mode not in (b"100644", b"100755"):
                    raise ValueError(f"Недопустимый объект Git: {name!r}")
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(git("cat-file", "blob", oid.decode()))

        media = task.parent / "media"
        base = media / task.name[:4]
        extract([task, media / "queue/state.json", *(
            base / stage / subdir for stage in ("tests", "implementation")
            for subdir in ("reviews", "calls"))])
        target = snapshot / task
        state = read_state(target)
        if read_task_doc(target).status != "done" or task.name not in state["closed"]:
            raise ValueError("Задание не закрыто в указанном коммите")
        validate_manifest_action(target, "check", None, state)
        implementations, _ = history(target, "IMPLEMENTATION", state)
        if (not implementations or implementations[-1]["verdict"] != "PASS"
                or implementations[-1]["sha256"] != state["closed"][task.name]):
            raise ValueError("Нет подтверждённого закрытия IMPLEMENTATION")
        manifest, _ = manifest_paths(snapshot, target, state)
        extract([manifest.relative_to(snapshot)])
        data = json.loads(manifest.read_bytes())
        if data["task"] != task.as_posix() or file_hash(manifest) != implementations[-1]["manifest"]:
            raise ValueError("Приёмка IMPLEMENTATION относится к другому манифесту")
        extract(data["inputs"])
        if data.get("copy_root"):
            extract([relative(data["copy_root"]) / relative(p) for p in data["inputs"]])
        version = check_manifest(snapshot, target, state)
        print(json.dumps(dict(action="check-commit", status="historical_ok", commit=commit,
                              task=task.as_posix(), review=data["review"], sha256=version,
                              count=len(data["files"]))))
        return 0


def execute(args):
    root = find_repo_root()
    task = relative(args.task)
    if args.action == "check-commit":
        if task.parts[:2] != (".cursor", "tasks") or "media" in task.parts or not re.fullmatch(r"0000-.+\.md", task.name):
            raise ValueError("Укажите корень закрытой задачи")
        return check_commit(root, task, args.commit)
    if (task.parts[:2] != (".cursor", "tasks") or "media" in task.parts
            or not re.fullmatch(r"[0-9]{4}-.+\.md", task.name)
            or not local(root, task).is_file()):
        raise ValueError("Укажите файл задания .cursor/tasks/.../NNNN-имя.md")
    step = task.name[:4]
    media = local(root, task.parent / "media")
    state = read_state(root / task)
    validate_manifest_action(root / task, args.action, getattr(args, "review", None), state)
    checking = args.action == "check"
    manifest, legacy = manifest_paths(root, root / task, state, existing=checking)
    if checking:
        raw = manifest.read_bytes()
        data = json.loads(raw)
        if not isinstance(data, dict) or data.get("schema") != 1 or data.get("task") != task.as_posix():
            raise ValueError("Неверная схема или задание в манифесте")
    else:
        if args.action == "preview":
            expected_review = len(reports(media, step, "tests")) + 1
            if args.review != expected_review:
                raise ValueError(f"Следующий индекс TESTS для {step} — {expected_review}")
        inputs = sorted({relative(p).as_posix() for p in args.include})
        for value in inputs:
            path = local(root, Path(value))
            if (path in manifest.parents or path == manifest or path == legacy
                    or (path.parent == manifest.parent and re.fullmatch(r"manifest(?:-launch-[0-9]+)?\.json", path.name))
                    or (path.parent == media and path.name.startswith("grok-"))
                    or (media in path.parents and "reviews" in path.relative_to(media).parts)
                    or path == stage_dir(media, step, "implementation")):
                raise ValueError(f"Укажите входы проверки отдельно от отчётов: {value}")
        data = {
            "schema": 1,
            "task": task.as_posix(),
            "review": args.review,
            "inputs": inputs,
            "copy_root": relative(args.copy_root).as_posix() if args.copy_root is not None else None,
            "plan_hash": "metadata-v1",
            "files": collect(root, inputs, task=task, require_all=True),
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
        diff = changes(expected, current_files(root, data))
        result.update(diff)
        mismatch = any(diff.values())
    if data["copy_root"]:
        copy = local(root, relative(data["copy_root"]))
        diff = changes(expected, current_files(copy, data))
        result["copy"] = diff
        mismatch = mismatch or any(diff.values())

    if args.action == "save" and not mismatch:
        # Замена возможна только для версии, отмеченной в последнем TESTS PASS.
        manifest.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=manifest.parent) as tmp:
            pending = Path(tmp) / manifest.name
            pending.write_bytes(raw)
            pending.replace(manifest)
    result["status"] = "mismatch" if mismatch else "ok"
    print(json.dumps(result, ensure_ascii=False, sort_keys=True))
    return int(mismatch)


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    commands = parser.add_subparsers(dest="action", required=True)
    for action in ("preview", "save", "check", "check-commit"):
        sub = commands.add_parser(action, allow_abbrev=False)
        sub.add_argument("--task", required=True, help="Путь к файлу задания от корня проекта")
        if action == "check-commit":
            sub.add_argument("--commit", required=True)
        elif action != "check":
            sub.add_argument("--review", required=True, type=int)
            sub.add_argument("--include", required=True, action="append", help="Файл или каталог, можно повторять")
            sub.add_argument("--copy-root", help="Корень изолированной копии внутри проекта")
    args = parser.parse_args()
    try:
        return execute(args)
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, subprocess.TimeoutExpired) as exc:
        print(f"Ошибка манифеста: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())

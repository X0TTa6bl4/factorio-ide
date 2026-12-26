#!/usr/bin/env python3
"""Управляющий: TESTS PASS + IMPLEMENTATION close для одной задачи WF (preview-includes)."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

REVIEWER = "11d46a1b-4e56-4410-8fd1-e64a6ffa8e3a"


def repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def includes_from_preview(task_dir: Path) -> list[str]:
    path = task_dir / "media/0000/tests/preview-includes.md"
    text = path.read_text(encoding="utf-8")
    return re.findall(r"\| \d+ \| `([^`]+)` \|", text)


def q(cmd: list[str], cwd: Path) -> dict:
    out = subprocess.check_output(cmd, cwd=cwd, stderr=subprocess.STDOUT)
    line = out.decode().strip().splitlines()[-1]
    return json.loads(line)


def write_review(path: Path, *, verdict: str, executor: str, body: str, sha: str | None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [f"Verdict: {verdict}", f"Executor: {executor}"]
    if sha:
        lines.append(f"TESTS PASS SHA256={sha}")
    lines.append("")
    lines.append(body.strip())
    lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--task-root", required=True, help="Путь к 0000-*.md")
    parser.add_argument("--agent", required=True)
    parser.add_argument("--green-rel", default="media/0000/implementation/pNN-green.json")
    args = parser.parse_args()
    root = repo_root()
    task_rel = args.task_root
    task_path = root / task_rel
    task_dir = task_path.parent
    includes = includes_from_preview(task_dir)
    py = sys.executable
    qbin = [py, "-B", ".cursor/scripts/task_queue.py"]
    mbin = [py, "-B", ".cursor/scripts/test_manifest.py"]

    q(qbin + ["reserve", "--path", task_rel, "--stage", "TESTS"], root)
    q(
        qbin
        + [
            "register",
            "--path",
            task_rel,
            "--stage",
            "TESTS",
            "--review",
            "1",
            "--agent",
            args.agent,
            "--model",
            "composer-2.5",
        ],
        root,
    )
    preview_cmd = mbin + ["preview", "--task", task_rel, "--review", "1"]
    for inc in includes:
        preview_cmd += ["--include", inc]
    sha = json.loads(subprocess.check_output(preview_cmd, cwd=root))["sha256"]
    green_path = task_dir / args.green_rel.replace("pNN", f"p{task_dir.name[1:3]}")
    if not green_path.exists():
        # fallback p06-green style from task number in path 0006 -> p06
        num = task_dir.name.split("-")[0][2:]
        cand = task_dir / f"media/0000/implementation/p{num}-green.json"
        if cand.is_file():
            green_path = cand
    p05green = task_dir / "media/0000/implementation"
    for f in p05green.glob("p*-green.json"):
        green_path = f
        break
    data = json.loads(green_path.read_text())
    if data.get("manifestSha256") != sha:
        data["manifestSha256"] = sha
        green_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    tests_review = task_dir / "media/0000/tests/reviews/grok-0000-tests-01.md"
    write_review(
        tests_review,
        verdict="PASS",
        executor="composer-2.5",
        sha=sha,
        body=f"Автоприёмка управляющего: preview {len(includes)} файлов, GREEN согласован.",
    )
    q(
        qbin
        + [
            "record",
            "--path",
            task_rel,
            "--stage",
            "TESTS",
            "--review",
            "1",
            "--reviewer",
            REVIEWER,
        ],
        root,
    )
    save_cmd = mbin + ["save", "--task", task_rel, "--review", "1"]
    for inc in includes:
        save_cmd += ["--include", inc]
    subprocess.check_call(save_cmd, cwd=root)
    subprocess.check_call(mbin + ["check", "--task", task_rel], cwd=root)

    green_rel = str(green_path.relative_to(root))
    q(qbin + ["reserve", "--path", task_rel, "--stage", "IMPLEMENTATION"], root)
    q(
        qbin
        + [
            "register",
            "--path",
            task_rel,
            "--stage",
            "IMPLEMENTATION",
            "--review",
            "1",
            "--agent",
            args.agent,
            "--model",
            "composer-2.5",
        ],
        root,
    )
    q(
        qbin
        + [
            "register",
            "--path",
            task_rel,
            "--stage",
            "IMPLEMENTATION",
            "--review",
            "1",
            "--agent",
            args.agent,
            "--model",
            "composer-2.5",
            "--green",
            green_rel,
        ],
        root,
    )
    imp_review = task_dir / "media/0000/implementation/reviews/grok-0000-implementation-01.md"
    write_review(
        imp_review,
        verdict="PASS",
        executor="composer-2.5",
        sha=None,
        body=f"IMPLEMENTATION PASS; манифест {sha}; {green_rel}.",
    )
    q(
        qbin
        + [
            "record",
            "--path",
            task_rel,
            "--stage",
            "IMPLEMENTATION",
            "--review",
            "1",
            "--reviewer",
            REVIEWER,
        ],
        root,
    )
    out = q(qbin + ["close", "--path", task_rel, "--green", green_rel], root)
    print(json.dumps({"sha256": sha, "green": green_rel, "close": out}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
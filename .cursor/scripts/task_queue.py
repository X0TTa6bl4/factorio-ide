#!/usr/bin/env python3
"""Очередь задач по JSON-плану (list | next | prompt)."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

# lib рядом со скриптом
_SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(_SCRIPT_DIR))

from lib import tasks as T  # noqa: E402

DEFAULT_PLAN = (
    _SCRIPT_DIR.parent
    / "skills"
    / "sequential-task-launch"
    / "plans"
    / "user-queue.json"
)

RUNNABLE = {"planned", "in-progress"}
DONE = {"done", "cancelled"}


def epic_order(epic_dir: Path) -> list[str] | None:
    roots = list(epic_dir.glob("0000-*.md"))
    if len(roots) != 1:
        return None
    text = roots[0].read_text(encoding="utf-8")
    m = re.search(
        r"Рекомендуемый порядок[^\n]*\n[^\n]*?(\d{4}(?:\s*→\s*\d{4})+)",
        text,
    )
    if not m:
        return None
    return re.split(r"\s*→\s*", m.group(1).strip())


def sort_tasks(
    items: list[T.TaskMeta],
    order: str,
    explicit: list[str] | None,
    only_explicit: bool,
) -> list[T.TaskMeta]:
    if explicit:
        want_order = [str(n).zfill(4) for n in explicit]
        by_num = {t.number: t for t in items}
        out: list[T.TaskMeta] = []
        for n in want_order:
            if n in by_num:
                out.append(by_num[n])
        if not only_explicit:
            for t in items:
                if t not in out:
                    out.append(t)
        return out
    if order == "epic" and items:
        seq = epic_order(items[0].dir.parent)
        if seq:
            by_num = {t.number: t for t in items}
            out = [by_num[n] for n in seq if n in by_num]
            for t in items:
                if t not in out:
                    out.append(t)
            return out
    return sorted(items, key=lambda t: t.number)


def expand_phase(phase: dict, root: Path) -> list[T.TaskMeta]:
    if phase.get("top"):
        td = T.resolve_top_task_dir(phase["top"], root)
        meta = T.meta_from_dir(td, None, root)
        if meta:
            meta.scope = "top"
            meta.epic_id = None
            return [meta]
        return []

    epic_dir = T.resolve_epic_dir(phase["epic"], root)
    epic_name = epic_dir.name
    children = [
        m
        for d in T.child_task_dirs(epic_dir)
        if (m := T.meta_from_dir(d, epic_name, root))
    ]
    explicit = phase.get("tasks")
    explicit_nums = [str(n).zfill(4) for n in explicit] if explicit else None
    only_explicit = phase.get("mode") == "explicit" or (
        explicit and phase.get("mode") != "remaining"
    )

    filtered = children
    if phase.get("mode") == "remaining":
        filtered = [t for t in children if t.status not in DONE]
        if explicit_nums:
            filtered = [t for t in filtered if t.number in explicit_nums]
    elif explicit_nums:
        filtered = [t for t in children if t.number in explicit_nums]

    eid = str(phase["epic"]).zfill(4)
    order = phase.get("order") or ("explicit" if explicit else "numeric")
    sorted_items = sort_tasks(
        filtered,
        "numeric" if order == "explicit" else order,
        explicit,
        bool(only_explicit),
    )
    for t in sorted_items:
        t.scope = "epic"
        t.epic_id = eid
    return sorted_items


def flatten_plan(plan: dict, root: Path) -> list[T.TaskMeta]:
    out: list[T.TaskMeta] = []
    for phase in plan.get("phases", []):
        out.extend(expand_phase(phase, root))
    return out


def git_branch(root: Path) -> str:
    try:
        return (
            subprocess.check_output(
                ["git", "branch", "--show-current"],
                cwd=root,
                text=True,
            )
            .strip()
        )
    except (subprocess.CalledProcessError, FileNotFoundError):
        return ""


def build_prompt(task: T.TaskMeta, branch: str, repo: Path) -> str:
    if task.epic:
        epic_path = f".cursor/tasks/{task.epic}/"
        area = f"эпик {task.epic_id}"
    else:
        epic_path = str(task.dir.relative_to(repo)) + "/"
        area = "самостоятельная задача"
    handoff = f"""

--- контекст передачи ---
Область: {area} `{epic_path}`.
Корневой файл: `{task.rel_root}`.
Репозиторий: {repo}. Ветка: {branch or "(не задана)"}. Коммит не делать без явного запроса.
Выполнить одно задание, указанное управляющим агентом, по work-orchestrator-ru и AGENTS.md.
Вернуть изменённые пути, фактические проверки и ограничения для ревью Grok. Статус done и галочки приёмки оставь управляющему агенту."""
    return f"начинай делать {task.number}{handoff}"


def main() -> None:
    parser = argparse.ArgumentParser(description="Очередь задач по плану")
    parser.add_argument("command", choices=["list", "next", "prompt", "help"])
    parser.add_argument("--plan", type=Path, default=DEFAULT_PLAN)
    parser.add_argument("--epic")
    parser.add_argument("--task")
    parser.add_argument("--repo", type=Path)
    parser.add_argument("--branch")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    if args.command == "help":
        parser.print_help()
        return

    root = T.find_repo_root()
    repo = args.repo.resolve() if args.repo else root
    plan_path = args.plan if args.plan.is_absolute() else root / args.plan
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    queue = flatten_plan(plan, root)
    branch = args.branch or git_branch(root)

    if args.command == "list":
        if args.json:
            print(
                json.dumps(
                    {
                        "plan": str(plan_path),
                        "tasks": [
                            {
                                "number": t.number,
                                "epic_id": t.epic_id,
                                "status": t.status,
                                "path": t.rel_root,
                            }
                            for t in queue
                        ],
                    },
                    ensure_ascii=False,
                    indent=2,
                )
            )
            return
        print(f"План: {plan_path}")
        if desc := plan.get("description"):
            print(desc)
        print()
        for t in queue:
            epic = f" [эпик {t.epic_id}]" if t.epic_id else ""
            print(f"{t.number}{epic}\t{t.status}\t{t.rel_root}")
        return

    target: T.TaskMeta | None = None
    if args.command == "prompt" and args.task:
        want = str(args.task).zfill(4)
        for t in queue:
            if t.number != want:
                continue
            if args.epic and t.epic_id != str(args.epic).zfill(4):
                continue
            target = t
            break
        if not target:
            raise SystemExit("Задача не найдена в плане")
    else:
        target = next((t for t in queue if t.status in RUNNABLE), None)

    if not target:
        if args.json:
            print(json.dumps({"next": None}))
        else:
            print("Очередь пуста: все задачи done/cancelled или нет runnable.")
        return

    if args.command == "next":
        if args.json:
            print(
                json.dumps(
                    {
                        "next": {
                            "number": target.number,
                            "epic_id": target.epic_id,
                            "status": target.status,
                            "path": target.rel_root,
                        },
                        "branch": branch,
                    },
                    ensure_ascii=False,
                    indent=2,
                )
            )
        else:
            epic = f" (эпик {target.epic_id})" if target.epic_id else ""
            print(f"{target.number}{epic}\t{target.status}\t{target.rel_root}")
        return

    if args.command == "prompt":
        sys.stdout.write(build_prompt(target, branch, repo))


if __name__ == "__main__":
    main()

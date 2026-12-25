#!/usr/bin/env python3
"""Очередь задач, регистрация назначений и проверяемая приёмка."""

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
from lib import workflow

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


def build_prompt(task: T.TaskMeta, branch: str, repo: Path, stage: str, assignment: str) -> str:
    action = {
        "TESTS": "Только проверки и RED или контроль. Передай входы манифеста и остановись до правки продукта.",
        "IMPLEMENTATION": "Только после TESTS PASS и check. Доведи выборку до GREEN. При изменении проверок остановись.",
    }[stage]
    path = Path(assignment)
    output = path.parent / "media" / path.name[:4] / stage.lower()
    parent = f"\nКонтракт {task.rel_root}" if task.rel_root != assignment else ""
    return f"""начинай делать {task.number}
Исполнитель · {stage} · {assignment}{parent}
Проект {repo} · ветка {branch or "(не задана)"} · без коммита.
AGENTS.md и .cursor/skills/work-orchestrator-ru/SKILL.md, раздел «Задание из очереди».
{action}
Материалы этапа сохраняй в {output}/ по подпапкам назначения. Создай нужные папки и укажи ссылки.
Веди статусы и галочки по work-orchestrator-ru. Итоговый close выполняет управляющий через CLI.
Верни изменённые пути, проверки по ID, ограничения и статусы."""


def assignment_path(root: Path, path: Path) -> Path:
    if (path.parts[:2] != (".cursor", "tasks") or ".." in path.parts or "media" in path.parts
            or not re.fullmatch(r"[0-9]{4}-.+\.md", path.name)
            or not re.fullmatch(r"[0-9]{4}-(task|bug)-.+", path.parent.name)
            or (root / path).resolve() != root / path or not (root / path).is_file()
            or (root / path.parent / "media").is_symlink()
            or not T.task_root_file(root / path.parent)):
        raise ValueError("Нужен путь к файлу задания от корня проекта")
    return root / path


def main() -> None:
    parser = argparse.ArgumentParser(description="Очередь задач по плану")
    operations = ("state", "new-launch", "reserve", "register", "record", "return-tests", "close", "replace-reviewer")
    parser.add_argument("command", choices=["list", "next", "prompt", "route", "help", *operations])
    parser.add_argument("--adopt-history", action="store_true", help="Подтвердить проверенную историю до введения регистрации")
    parser.add_argument("--agent", help="Фактический Agent ID исполнителя")
    parser.add_argument("--model", choices=["composer-2.5", "grok"])
    parser.add_argument("--reviewer", help="Agent ID независимого Grok")
    parser.add_argument("--manager", help="Фактический ID управляющего для record")
    parser.add_argument("--reviewer-model", choices=["grok"], help="Подтверждённая модель ревьюера")
    parser.add_argument("--review", type=int)
    parser.add_argument("--after-review", type=int, help="Глобальный индекс отказа перед явно порученным новым запуском")
    parser.add_argument("--return-from-implementation", type=int, metavar="N",
                        help="Индекс отказа IMPLEMENTATION для возврата к исчерпанному TESTS PASS")
    parser.add_argument("--owner-approved", action="store_true",
                        help="Владелец явно разрешил новый запуск TESTS после PASS")
    parser.add_argument("--green", help="JSON результата в media задания")
    parser.add_argument("--issue", action="append", default=[])
    parser.add_argument("--reason")
    parser.add_argument("--plan", type=Path)
    parser.add_argument("--path", type=Path, help="Файл задания вместо выбора из плана")
    parser.add_argument("--stage", type=str.upper, choices=["TESTS", "IMPLEMENTATION"])
    parser.add_argument("--stalled", action="store_true", help="Дважды подтверждена одна причина без прогресса")
    parser.add_argument("--reopen", action="store_true", help="Прежний PASS утратил силу")
    parser.add_argument("--epic")
    parser.add_argument("--task")
    parser.add_argument("--repo", type=Path)
    parser.add_argument("--branch")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    if args.command != "record" and (args.manager is not None or args.reviewer_model is not None):
        parser.error("--manager и --reviewer-model применимы только к record")
    if args.green and (args.command != "register" or args.stage != "IMPLEMENTATION"):
        parser.error("--green допустим только для register на IMPLEMENTATION")

    if args.adopt_history and args.command not in ("reserve", "new-launch"):
        parser.error("--adopt-history применим только к reserve и new-launch")
    if args.after_review is not None and args.command != "new-launch":
        parser.error("--after-review применим только к new-launch")
    if args.return_from_implementation is not None or args.owner_approved:
        if not (args.command == "new-launch" and args.stage == "TESTS"
                and args.owner_approved and (args.return_from_implementation or 0) > 0
                and len(args.issue) == 1 and args.issue[0].strip() and not args.adopt_history):
            parser.error("Возврат требует new-launch TESTS, --return-from-implementation N, "
                         "--issue ID и --owner-approved без --adopt-history")
    if args.command == "help":
        parser.print_help()
        return

    root = T.find_repo_root()
    repo = args.repo.resolve() if args.repo else root
    if args.command in ("prompt", "route", "new-launch", "reserve", "register", "record", "return-tests") and not args.stage:
        parser.error("Укажите --stage TESTS или IMPLEMENTATION")
    if args.command not in ("route", "reserve") and (args.stalled or args.reopen):
        parser.error("--stalled и --reopen применимы только к route и reserve")
    if args.command in ("route", *operations) and not args.path:
        parser.error("Укажите --path")
    if args.path:
        if args.command not in ("route", "prompt", *operations) or args.epic or args.task or args.plan:
            parser.error("--path задаёт одно задание без --plan, --epic и --task")
        try:
            path = assignment_path(root, args.path)
            if args.command in operations:
                print(json.dumps(workflow.run(root, path, args), ensure_ascii=False))
                return
            if args.command == "route":
                result = workflow.relative_route(root, path, args.stage, workflow.read_state(path),
                                                 stalled=args.stalled, reopen=args.reopen)
                print(json.dumps(result, ensure_ascii=False))
                return
            target = T.meta_from_dir(path.parent, None, root)
            print(build_prompt(target, args.branch or git_branch(root), repo, args.stage, str(args.path)))
            return
        except (ValueError, OSError, KeyError, TypeError) as exc:
            parser.error(str(exc))
    plan_path = root / (args.plan or DEFAULT_PLAN)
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
        print(build_prompt(target, branch, repo, args.stage, target.rel_root))


if __name__ == "__main__":
    main()

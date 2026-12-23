#!/usr/bin/env python3
"""Смена статуса задачи, шага или fix-up."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

_SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(_SCRIPT_DIR))

from lib import workflow
from lib import tasks as T  # noqa: E402

VALID_STATUS = {
    "draft",
    "planned",
    "in-progress",
    "blocked",
    "done",
    "cancelled",
}


def status_paths(root: Path, args: argparse.Namespace) -> list[Path]:
    if args.path:
        path = (root / args.path).resolve()
        if not path.is_relative_to(T.tasks_dir(root).resolve()):
            raise SystemExit("Путь должен вести внутрь .cursor/tasks")
        if path.is_file() and re.fullmatch(r"(?!0000)\d{4}-.+\.md", path.name):
            parent = T.task_root_file(path.parent)
            meta = T.read_task_doc(path).frontmatter
            if (not parent or parent.is_symlink()
                    or meta.get("type") not in {"subtask", "fix-up"}
                    or (path.parent / meta.get("parent", "")).resolve() != parent
                    or T.read_task_doc(parent).frontmatter.get("type") not in {"task", "bug"}):
                raise SystemExit("Укажите шаг с однозначным parent на 0000 задачи или бага")
            if args.with_parent:
                if args.status not in {"in-progress", "blocked"}:
                    raise SystemExit("С родителем допустимы только in-progress и blocked")
                return [parent, path]
            return [path]
    if args.with_parent:
        raise SystemExit("--with-parent требует --path к файлу шага или fix-up")
    return T.resolve_task_roots(
        root=root, epic=args.epic, task=args.task, path=args.path,
        all_in_epic=args.all_in_epic,
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Обновить status у задач в .cursor/tasks",
    )
    parser.add_argument(
        "status",
        choices=sorted(VALID_STATUS),
        help="Новый статус",
    )
    parser.add_argument("--epic", help="Номер эпика, напр. 0005")
    parser.add_argument("--task", help="Номер задачи в эпике или top-level")
    parser.add_argument("--path", type=Path, help="Путь к задаче, файлу шага или fix-up")
    parser.add_argument("--with-parent", action="store_true",
                        help="Сменить статус шага и его задачи вместе (in-progress, blocked)")
    parser.add_argument(
        "--all-in-epic",
        action="store_true",
        help="Все дочерние задачи эпика (--epic обязателен)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Только показать, что изменится",
    )
    parser.add_argument(
        "--no-touch-updated",
        action="store_true",
        help="Не обновлять поле updated",
    )
    parser.add_argument("--stage", type=str.upper, choices=["TESTS", "IMPLEMENTATION"])
    parser.add_argument("--green", help="Подтверждение локального GREEN шага")
    args = parser.parse_args()

    root = T.find_repo_root()
    paths = status_paths(root, args)
    if not paths:
        raise SystemExit("Задачи не найдены")

    selected = paths[-1]
    if workflow.state_path(selected).exists() or any(workflow.state_path(p).exists() for p in paths):
        if len(paths) != 1 and not args.with_parent:
            parser.error("Управляемые задания обновляются отдельно")
        try:
            workflow.step_status(root, selected, args, args.dry_run)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            parser.error(str(exc))
        print(f"{selected.relative_to(root)} -> {args.status}" + (" (dry-run)" if args.dry_run else ""))
        return
    if args.status == "done":
        for path in paths:
            media = path.parent / "media"
            if any(media.glob("grok-*.md")) or any(media.glob("*/**/reviews/grok-*.md")):
                parser.error("Для задачи с ревью нужна проверяемая приёмка через очередь")
    if selected.name[:4] != "0000" and T.task_root_file(selected.parent):
        try:
            updates = workflow.change_status(selected, args.status, touch=not args.no_touch_updated,
                                             parent_status=args.status if args.with_parent else None)
            if not args.dry_run:
                workflow.write_files(updates)
            print(f"{selected.relative_to(root)} -> {args.status}" + (" (dry-run)" if args.dry_run else ""))
            return
        except (ValueError, OSError) as exc:
            parser.error(str(exc))
    for p in paths:
        doc = T.read_task_doc(p)
        old = doc.status
        if args.dry_run:
            print(f"{p.relative_to(root)}: {old} -> {args.status}")
            continue
        T.patch_frontmatter(
            p,
            {"status": args.status},
            touch_updated=not args.no_touch_updated,
        )
        print(f"{p.relative_to(root)}: {old} -> {args.status}")


if __name__ == "__main__":
    main()

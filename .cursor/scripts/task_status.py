#!/usr/bin/env python3
"""Смена поля status (и опционально type) в корневых 0000-*.md задач."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

_SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(_SCRIPT_DIR))

from lib import tasks as T  # noqa: E402

VALID_STATUS = {
    "draft",
    "planned",
    "in-progress",
    "blocked",
    "done",
    "cancelled",
}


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
    parser.add_argument("--path", type=Path, help="Путь к 0000-*.md или каталогу задачи")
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
    args = parser.parse_args()

    root = T.find_repo_root()
    paths = T.resolve_task_roots(
        root=root,
        epic=args.epic,
        task=args.task,
        path=args.path,
        all_in_epic=args.all_in_epic,
    )
    if not paths:
        raise SystemExit("Задачи не найдены")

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
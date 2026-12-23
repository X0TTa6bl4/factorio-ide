#!/usr/bin/env python3
"""Произвольные поля frontmatter (флаги) в задачах: set | get | list-keys."""

from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

_SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(_SCRIPT_DIR))

from lib import tasks as T  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Чтение и запись полей frontmatter задач",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)

    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--epic")
    common.add_argument("--task")
    common.add_argument("--path", type=Path)
    common.add_argument("--all-in-epic", action="store_true")

    p_set = sub.add_parser("set", parents=[common], help="Записать поле")
    p_set.add_argument("key", help="Имя поля, напр. priority")
    p_set.add_argument("value", help="Значение")
    p_set.add_argument("--dry-run", action="store_true")
    p_set.add_argument("--no-touch-updated", action="store_true")

    p_get = sub.add_parser("get", parents=[common], help="Прочитать поле")
    p_get.add_argument("key")

    p_unset = sub.add_parser("unset", parents=[common], help="Удалить поле")
    p_unset.add_argument("key")
    p_unset.add_argument("--dry-run", action="store_true")
    p_unset.add_argument("--no-touch-updated", action="store_true")

    p_show = sub.add_parser("show", parents=[common], help="Весь frontmatter")

    args = parser.parse_args()
    if args.cmd in ("set", "unset") and args.key == "status":
        parser.error("Для status используйте task_status.py или task_queue.py close")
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
        rel = p.relative_to(root)
        doc = T.read_task_doc(p)

        if args.cmd == "show":
            for k, v in sorted(doc.frontmatter.items()):
                print(f"{rel}\t{k}: {v}")
            continue

        if args.cmd == "get":
            val = doc.frontmatter.get(args.key, "")
            print(f"{rel}\t{args.key}={val}")
            continue

        if args.cmd == "set":
            old = doc.frontmatter.get(args.key)
            if args.dry_run:
                print(f"{rel}\t{args.key}: {old!r} -> {args.value!r}")
                continue
            T.patch_frontmatter(
                p,
                {args.key: args.value},
                touch_updated=not args.no_touch_updated,
            )
            print(f"{rel}\t{args.key}: {old!r} -> {args.value!r}")
            continue

        if args.cmd == "unset":
            if args.key not in doc.frontmatter:
                print(f"{rel}\t{args.key}: (нет)")
                continue
            if args.dry_run:
                print(f"{rel}\tудалить {args.key}")
                continue
            fm = dict(doc.frontmatter)
            del fm[args.key]
            if not args.no_touch_updated:
                fm["updated"] = date.today().isoformat()
            T.write_task_doc(p, fm, doc.body, list(doc.frontmatter.keys()))
            print(f"{rel}\tудалено {args.key}")


if __name__ == "__main__":
    main()

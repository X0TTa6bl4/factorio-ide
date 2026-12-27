#!/usr/bin/env python3
"""Локальные операции над задачами текущего проекта."""
import argparse
import fcntl
import json
import os
import sys

sys.dont_write_bytecode = True

from lib.brief import brief
from lib.check import check
from lib.context import context
from lib.plan import plan
from lib.status import change
from lib.tasks import ROOT, STATES, load, safe


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("brief", "context", "plan", "check", "status"):
        command = commands.add_parser(name, allow_abbrev=False)
        command.add_argument("id", help="NNNN[/NNNN[/NNNN]]")
        if name == "brief":
            command.add_argument("--stage", choices=("tests", "implementation"))
            prior = command.add_mutually_exclusive_group()
            prior.add_argument("--known", action="append", default=[], metavar="SHA256")
            prior.add_argument("--since-stdin", action="store_true",
                               help="Предыдущий пакет того же этапа и чата из stdin")
    command.add_argument("state", choices=STATES)
    command.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    previous = None
    if args.command == "brief" and args.since_stdin:
        previous = json.load(sys.stdin)
        if not isinstance(previous, dict):
            raise ValueError("Нужен JSON предыдущего пакета")
    fd = os.open(safe(ROOT), os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX if args.command == "status" else fcntl.LOCK_SH)
        item = load(args.id)
        if args.command == "status":
            result = change(item, args.state, args.dry_run)
        elif args.command == "brief":
            result = brief(item, args.stage, args.known, previous)
        elif args.command == "plan":
            result = plan(item)
        else:
            result = (context if args.command == "context" else check)(item)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    finally:
        os.close(fd)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError) as error:
        sys.exit(f"Ошибка — {error}")

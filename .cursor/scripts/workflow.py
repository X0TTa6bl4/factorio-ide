#!/usr/bin/env python3
"""Три локальные операции над задачами текущего проекта."""
import argparse
import fcntl
import json
import os
import sys

sys.dont_write_bytecode = True

from lib.check import check
from lib.context import context
from lib.status import change
from lib.tasks import ROOT, STATES, load, safe


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("context", "check", "status"):
        command = commands.add_parser(name, allow_abbrev=False)
        command.add_argument("id", help="NNNN[/NNNN[/NNNN]]")
    command.add_argument("state", choices=STATES)
    command.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    fd = os.open(safe(ROOT), os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX if args.command == "status" else fcntl.LOCK_SH)
        item = load(args.id)
        if args.command == "status":
            result = change(item, args.state, args.dry_run)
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

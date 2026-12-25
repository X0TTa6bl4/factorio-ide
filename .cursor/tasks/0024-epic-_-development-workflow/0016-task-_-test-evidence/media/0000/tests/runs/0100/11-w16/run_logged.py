#!/usr/bin/env python3
"""Запуск команды с лимитом и записью полного журнала."""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path


def main() -> int:
    if len(sys.argv) < 5:
        print("usage: run_logged.py LOG SUMMARY LIMIT_SEC -- CMD...", file=sys.stderr)
        return 2
    log_path = Path(sys.argv[1])
    summary_path = Path(sys.argv[2])
    limit = int(sys.argv[3])
    if sys.argv[4] != "--":
        print("ожидался разделитель --", file=sys.stderr)
        return 2
    cmd = sys.argv[5:]
    log_path.parent.mkdir(parents=True, exist_ok=True)
    started = time.time()
    header = "COMMAND: " + " ".join(cmd) + f"\nLIMIT_SEC: {limit}\n"
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=limit,
        )
        elapsed = time.time() - started
        body = (proc.stdout or "") + (proc.stderr or "")
        log_path.write_text(header + body, encoding="utf-8")
        ran = None
        for line in body.splitlines():
            if line.startswith("Ran "):
                ran = line
        summary = {
            "command": cmd,
            "limitSec": limit,
            "elapsedSec": round(elapsed, 3),
            "exitCode": proc.returncode,
            "ranLine": ran,
            "timedOut": False,
        }
        summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        sys.stdout.write(body)
        print(f"\nELAPSED_SEC={elapsed:.3f} EXIT={proc.returncode} {ran or 'NO_RAN_LINE'}")
        return proc.returncode
    except subprocess.TimeoutExpired as exc:
        elapsed = time.time() - started
        body = ((exc.stdout or "") if isinstance(exc.stdout, str) else "") + (
            (exc.stderr or "") if isinstance(exc.stderr, str) else ""
        )
        log_path.write_text(header + body + "\nTIMEOUT\n", encoding="utf-8")
        summary = {
            "command": cmd,
            "limitSec": limit,
            "elapsedSec": round(elapsed, 3),
            "exitCode": 124,
            "ranLine": None,
            "timedOut": True,
        }
        summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(body)
        print(f"\nTIMEOUT ELAPSED_SEC={elapsed:.3f}")
        return 124


if __name__ == "__main__":
    raise SystemExit(main())

"""Run one acceptance command with a process group, an outer deadline and raw logs."""
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time


def main():
    target = Path(sys.argv[1])
    limit = int(sys.argv[2])
    command = sys.argv[3:]
    target.parent.mkdir(parents=True, exist_ok=True)
    started = time.monotonic()
    expired = False
    with target.with_suffix(".log").open("xb") as log:
        proc = subprocess.Popen(command, start_new_session=True, stdout=log, stderr=subprocess.STDOUT)
        try:
            proc.wait(timeout=limit)
        except subprocess.TimeoutExpired:
            expired = True
            os.killpg(proc.pid, signal.SIGTERM)
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)
                proc.wait()
    record = dict(command=command, limitSec=limit, elapsedSec=round(time.monotonic() - started, 3),
                  timedOut=expired, exitCode=proc.returncode)
    with target.with_suffix(".json").open("x", encoding="utf-8") as summary:
        json.dump(record, summary, indent=2, ensure_ascii=False)
        summary.write("\n")
    print(target.name, record, flush=True)
    return 124 if expired else proc.returncode


if __name__ == "__main__":
    sys.exit(main())

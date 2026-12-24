"""Корень репозитория для workflow CLI (только Git)."""

from __future__ import annotations

import subprocess
from pathlib import Path


class WorkflowRootError(RuntimeError):
    pass


def find_workflow_root(start: Path | None = None) -> Path:
    cur = (start or Path.cwd()).resolve()
    try:
        out = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=cur,
            capture_output=True,
            text=True,
            check=True,
        )
        root = Path(out.stdout.strip()).resolve()
        if root.is_dir():
            return root
    except (subprocess.CalledProcessError, OSError) as exc:
        raise WorkflowRootError("git_root_unavailable") from exc
    raise WorkflowRootError("git_root_unavailable")
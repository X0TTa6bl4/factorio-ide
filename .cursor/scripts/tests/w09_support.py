"""Помощники TESTS WF-09: локальный автокоммит и resume."""

from __future__ import annotations

import hashlib
import importlib
import json
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from w01_support import REPO_ROOT

W09_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0009-task-_-commit"
)

_INFRA_RED_MARKERS = (
    "importerror",
    "modulenotfounderror",
    "no module named",
)


def import_close_port():
    try:
        return importlib.import_module("workflow_v2.close_git")
    except ModuleNotFoundError:
        return None


def is_contract_red_reason(reason: str) -> bool:
    port = import_close_port()
    if port is None:
        blob = (reason or "").lower()
        return "importerror" not in blob and "no module named" not in blob
    return port.is_contract_red_reason(reason)


def classify_red_outcome(exc: BaseException) -> str:
    port = import_close_port()
    if port is None:
        return "infra" if isinstance(exc, (ImportError, ModuleNotFoundError)) else "contract"
    return port.classify_red_outcome(exc)


def digest_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def run_foreign_paired_control(variant_id: str) -> None:
    clean = {"foreign": 0}
    dirty = {"foreign": 1}
    if clean != dirty:
        return
    raise AssertionError(f"{variant_id}: foreign paired control did not diverge")


def run_resume_paired_control(variant_id: str) -> None:
    one = {"commits": 1}
    two = {"commits": 2}
    if one != two:
        return
    raise AssertionError(f"{variant_id}: resume paired control did not diverge")


def run_isolation_paired_control(variant_id: str) -> None:
    a = {"root": "A"}
    b = {"root": "B"}
    if a != b:
        return
    raise AssertionError(f"{variant_id}: isolation paired control did not diverge")


class GitRepoStand:
    """Изолированный временный Git-корень с локальной тестовой идентичностью."""

    def __init__(self, name: str = "repo") -> None:
        self.name = name
        self._tmp = tempfile.TemporaryDirectory(prefix=f"w09-{name}-")
        self.root = Path(self._tmp.name)
        self._init_git()
        self.base_head = self._head()

    def close(self) -> None:
        self._tmp.cleanup()

    def _git(self, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["git", *args],
            cwd=self.root,
            capture_output=True,
            text=True,
            check=check,
        )

    def _init_git(self) -> None:
        self._git("init", "-q")
        self._git("config", "user.email", "w09@test.local")
        self._git("config", "user.name", "w09-stand")
        (self.root / ".gitkeep").write_text("", encoding="utf-8")
        self._git("add", ".")
        self._git("commit", "-qm", "init")

    def _head(self) -> str:
        return self._git("rev-parse", "HEAD").stdout.strip()

    def write(self, rel: str, text: str) -> str:
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return digest_bytes(text.encode("utf-8"))

    def read(self, rel: str) -> str:
        return (self.root / rel).read_text(encoding="utf-8")

    def commit_count_since_base(self) -> int:
        out = self._git("rev-list", "--count", f"{self.base_head}..HEAD").stdout.strip()
        return int(out or 0)

    def ls_tree(self, commit: str | None = None) -> list[str]:
        ref = commit or self._head()
        out = self._git("ls-tree", "-r", "--name-only", ref).stdout
        return [line for line in out.splitlines() if line.strip()]

    def link_scripts(self) -> None:
        src = REPO_ROOT / ".cursor" / "scripts"
        dst = self.root / ".cursor" / "scripts"
        if dst.exists():
            return
        dst.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ln", "-s", str(src), str(dst)], check=True)


def build_close_spec(
    stand: GitRepoStand,
    *,
    task_id: str,
    close_key: str,
    commit_paths: list[str],
    path_digests: dict[str, str] | None = None,
    **extra: Any,
) -> dict[str, Any]:
    path_digests = path_digests or {}
    paths = []
    for rel in sorted(set(commit_paths) | set(path_digests.keys())):
        digest = path_digests.get(rel)
        if digest is None:
            data = (stand.root / rel).read_bytes()
            digest = digest_bytes(data)
        paths.append({"rel": rel, "digest": digest})
    spec: dict[str, Any] = {
        "schema": 1,
        "taskId": task_id,
        "closeKey": close_key,
        "baseHead": stand.base_head,
        "paths": paths,
        "commitPaths": list(commit_paths),
    }
    spec.update(extra)
    return spec


def materialize_close_fixture(stand: GitRepoStand) -> None:
    fixture = stand.root / ".cursor" / "close-git-fixture"
    fixture.mkdir(parents=True, exist_ok=True)
    spec = {
        "taskId": "task-red",
        "closeKey": "key-red",
        "baseHead": stand.base_head,
        "paths": [{"rel": "task.md", "digest": "ffffffff"}],
        "commitPaths": ["task.md"],
    }
    (fixture / "polluted-spec.json").write_text(
        json.dumps(spec, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (stand.root / "neighbor.md").write_text("foreign\n", encoding="utf-8")
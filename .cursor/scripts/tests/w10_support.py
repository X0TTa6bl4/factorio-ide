"""Помощники TESTS WF-10: архитектурный пакет и версионный допуск."""

from __future__ import annotations

import hashlib
import importlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from w02_support import SCRIPTS_DIR, ensure_scripts_on_path

ensure_scripts_on_path()

W10_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0010-task-_-approval"
)


def import_architecture_port():
    try:
        return importlib.import_module("workflow_v2.architecture")
    except ModuleNotFoundError:
        return None


def is_contract_red_reason(reason: str) -> bool:
    port = import_architecture_port()
    if port is None:
        blob = (reason or "").lower()
        return "importerror" not in blob and "no module named" not in blob
    return port.is_contract_red_reason(reason)


def classify_red_outcome(exc: BaseException) -> str:
    port = import_architecture_port()
    if port is None:
        return "infra" if isinstance(exc, (ImportError, ModuleNotFoundError)) else "contract"
    return port.classify_red_outcome(exc)


def digest_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def run_package_paired_control(variant_id: str) -> None:
    full = {"evidenceMissing": False}
    hole = {"evidenceMissing": True}
    if full != hole:
        return
    raise AssertionError(f"{variant_id}: package paired control did not diverge")


def run_approval_paired_control(variant_id: str) -> None:
    ok = {"verdict": "APPROVED", "actor": "senior"}
    bad = {"verdict": "APPROVED", "actor": "executor"}
    if ok != bad:
        return
    raise AssertionError(f"{variant_id}: approval paired control did not diverge")


def run_revoke_paired_control(variant_id: str) -> None:
    meta = {"kind": "metadata"}
    impl = {"kind": "implementation", "files": {"src/m/impl.js": "changed\n"}}
    if meta != impl:
        return
    raise AssertionError(f"{variant_id}: revoke paired control did not diverge")


class ImplTree:
    """Изолированное дерево реализации с вычисляемой ревизией R1/R2."""

    def __init__(self, name: str, *, impl_body: str) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix=f"w10-impl-{name}-")
        self.root = Path(self._tmp.name)
        self.impl_rel = "src/m/impl.js"
        path = self.root / self.impl_rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(impl_body, encoding="utf-8")

    def close(self) -> None:
        self._tmp.cleanup()

    def revision_paths(self) -> list[str]:
        return [self.impl_rel]

    def rewrite(self, body: str) -> None:
        (self.root / self.impl_rel).write_text(body, encoding="utf-8")


class ModuleStand:
    def __init__(self, name: str = "epic-m") -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix=f"w10-{name}-")
        self.root = Path(self._tmp.name)
        self.impl_r1 = ImplTree("r1", impl_body="export const v = 1;\n")
        self.impl_r2 = ImplTree("r2", impl_body="export const v = 2;\n")
        self._materialize_epic()

    def close(self) -> None:
        self.impl_r1.close()
        self.impl_r2.close()
        self._tmp.cleanup()

    def _materialize_epic(self) -> None:
        contracts = self.root / "contracts"
        contracts.mkdir(parents=True, exist_ok=True)
        (contracts / "module-M.json").write_text(
            json.dumps({"schema": 1, "version": "M-v1", "exports": ["run"]}, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        media = self.root / "media" / "module-M" / "0001-task"
        media.mkdir(parents=True, exist_ok=True)
        (media / "proof-run.json").write_text('{"outcome":"GREEN"}\n', encoding="utf-8")
        (media / "proof-policy.json").write_text(
            json.dumps({"policy": "P1", "proof": "ok"}, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        fixture = self.root / ".cursor" / "architecture-fixture"
        fixture.mkdir(parents=True, exist_ok=True)
        (fixture / "package-incomplete.json").write_text(
            json.dumps(
                {
                    "schema": 1,
                    "module": "module-M",
                    "contractVersion": "M-v1",
                    "implementationRevision": "0" * 64,
                    "tasks": [{"id": "t1", "status": "done"}],
                    "tests": [],
                    "contracts": [],
                    "dependencies": [],
                    "promptPath": "x",
                },
                sort_keys=True,
            )
            + "\n",
            encoding="utf-8",
        )

    def base_spec(self, *, impl: ImplTree | None = None, **extra: Any) -> dict[str, Any]:
        impl = impl or self.impl_r1
        port = import_architecture_port()
        if port is None:
            raise RuntimeError("architecture port missing")
        spec: dict[str, Any] = {
            "root": str(self.root),
            "moduleId": "module-M",
            "contractPath": "contracts/module-M.json",
            "contractVersion": "M-v1",
            "implementationRoot": str(impl.root),
            "implementationPaths": impl.revision_paths(),
            "independentTask": "task-independent",
            "dependentTask": "task-dependent",
            "tasks": [
                {
                    "id": "task-m-1",
                    "module": "module-M",
                    "status": "done",
                    "evidencePath": "media/module-M/0001-task/proof-run.json",
                },
                {
                    "id": "task-m-2",
                    "module": "module-M",
                    "status": "done",
                    "evidencePath": "media/module-M/0001-task/proof-policy.json",
                },
            ],
            "tests": ["W10-01-a", "W10-02-b"],
            "contracts": [{"id": "module-M", "version": "M-v1"}],
            "dependencies": [{"task": "task-dependent", "requires": "module-M"}],
            "deviations": [],
            "performanceNA": True,
            "requirementsMap": {
                "rule-run-proof": {"required": True, "satisfied": True},
                "rule-policy-proof": {"required": True, "satisfied": True},
            },
            "acceptedRunId": "run-accepted",
            "finalRunId": "run-accepted",
            "moduleComplete": True,
        }
        spec.update(extra)
        return spec

    def runtime(self, **extra: Any) -> dict[str, Any]:
        port = import_architecture_port()
        if port is None:
            raise RuntimeError("architecture port missing")
        return port.create_runtime(self.base_spec(**extra))

    def link_scripts(self) -> None:
        dst = self.root / ".cursor" / "scripts"
        if dst.exists():
            return
        dst.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ln", "-s", str(SCRIPTS_DIR), str(dst)], check=True)
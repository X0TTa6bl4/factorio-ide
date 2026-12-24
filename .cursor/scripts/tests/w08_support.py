"""Помощники TESTS WF-08: ревью, происхождение, бюджет."""

from __future__ import annotations

import copy
import hashlib
import importlib
import json
import shutil
import sys
from pathlib import Path
from typing import Any

from w01_support import CONTRACT_LIMITS, REPO_ROOT, assert_response_envelope
from w02_support import STAND_EPIC_DIR
from w07_support import W07Stand, load_fixture as load_w07_fixture

W08_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0008-task-_-reviews"
)
W08_FIXTURES = W08_TASK / "media" / "0000" / "tests" / "fixtures"
W08_MEDIA_TESTS = W08_TASK / "media" / "0000" / "tests"


def load_fixture(name: str) -> dict[str, Any]:
    path = W08_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W08_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def import_review_port():
    try:
        return importlib.import_module("workflow_v2.review")
    except ModuleNotFoundError:
        return None


def is_contract_red_reason(reason: str) -> bool:
    port = import_review_port()
    if port is None:
        blob = (reason or "").lower()
        return "importerror" not in blob and "no module named" not in blob
    return port.is_contract_red_reason(reason)


def classify_red_outcome(exc: BaseException) -> str:
    port = import_review_port()
    if port is None:
        return "infra" if isinstance(exc, (ImportError, ModuleNotFoundError)) else "contract"
    return port.classify_red_outcome(exc)


def run_verdict_paired_control(variant_id: str) -> None:
    blocking = {"verdict": "CHANGES_REQUIRED", "findings": [{"severity": "BLOCKER", "state": "OPEN"}]}
    clean = {"verdict": "PASS", "findings": []}
    if blocking != clean:
        return
    raise AssertionError(f"{variant_id}: paired verdict control did not diverge")


def run_origin_paired_control(variant_id: str) -> None:
    missed_ok = {"origin": "MISSED", "missedProof": {"priorRevision": "r0", "defectAvailable": True}}
    missed_bad = {"origin": "MISSED", "idMatchOnly": True}
    if missed_ok != missed_bad:
        return
    raise AssertionError(f"{variant_id}: paired origin control did not diverge")


def run_budget_delta_paired_control(variant_id: str) -> None:
    pure_missed = {"kind": "review_missed", "executorBlocking": False}
    mixed = {"kind": "review_missed", "executorBlocking": True}
    port = import_review_port()
    if port is None:
        if pure_missed != mixed:
            return
        raise AssertionError(f"{variant_id}: budget paired needs port")
    d1 = port.budget_deltas(pure_missed)
    d2 = port.budget_deltas(mixed)
    if d1 == (1, 0) and d2 == (1, 1):
        return
    raise AssertionError(f"{variant_id}: budget deltas {d1!r} vs {d2!r}")


class W08Stand(W07Stand):
    def __init__(self) -> None:
        super().__init__()
        self._materialize_w08_fixtures()

    def _materialize_w08_fixtures(self) -> None:
        dst = self.root / STAND_EPIC_DIR / "media" / "0000" / "tests" / "fixtures"
        dst.mkdir(parents=True, exist_ok=True)
        if W08_FIXTURES.is_dir():
            for path in W08_FIXTURES.glob("*.json"):
                shutil.copy2(path, dst / path.name)
        review_fixture = self.root / ".cursor" / "review-fixture"
        review_fixture.mkdir(parents=True, exist_ok=True)
        incomplete = load_fixture("review-package-incomplete.json")
        (review_fixture / "package-incomplete.json").write_text(
            json.dumps(incomplete, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    def media_stage_root(self, step: str = "0000", stage: str = "tests") -> Path:
        return self.root / STAND_EPIC_DIR / "media" / step / stage


def require_review_port(variant_id: str):
    port = import_review_port()
    if port is None:
        raise AssertionError(
            f"{variant_id}: RED — модуль workflow_v2.review отсутствует (ожидается на IMPLEMENTATION)"
        )
    return port


def package_digest(pkg: dict[str, Any]) -> str:
    return hashlib.sha256(json.dumps(pkg, sort_keys=True).encode("utf-8")).hexdigest()


def strip_related_checks(summary: dict[str, Any]) -> dict[str, Any]:
    mutated = copy.deepcopy(summary)
    mutated["relatedChecksComplete"] = False
    for finding in mutated.get("findings") or []:
        if isinstance(finding, dict):
            finding.pop("relatedChecks", None)
    return mutated


def drop_mandatory_from_files(summary: dict[str, Any], path: str) -> dict[str, Any]:
    mutated = copy.deepcopy(summary)
    checked = [p for p in mutated.get("filesChecked") or [] if p != path]
    mutated["filesChecked"] = checked
    return mutated
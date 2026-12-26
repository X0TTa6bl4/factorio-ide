"""W18-02. Контроли назначения на отдельном эпике без подготовленного state.json."""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path
from typing import Any

from w01_support import (
    DEFAULT_CAPABILITIES,
    WORKFLOW_PY,
    LaunchContext,
    assert_exit_matches_status,
    assert_response_envelope,
)
from w02_support import parse_yaml_front_matter
from w03_support import helper_content_revision_digest
from w15_support import load_fixture


EPIC = "9017"
NEXT = {"launch": None, "configPath": ".cursor/workflow.json", "capabilities": DEFAULT_CAPABILITIES}


class WorkflowLifecycleControls(unittest.TestCase):
    def case(self, suffix: str):
        variant = f"W18-02-lifecycle-{suffix}"
        print(f"SUBTEST {variant}", flush=True)
        return self.subTest(variant)

    def cli(
        self, op: str, request: str, payload: dict[str, Any], *, actor: str = "orchestrator",
        seq: int | None = None, status: str = "OK", **scope: str,
    ) -> dict[str, Any]:
        standalone = op in ("create", "validate")
        body = {
            "schema": 1, "epic": None if standalone else EPIC, "actor": actor, "requestId": request,
            "expectedSeq": 0 if standalone else (self.seq if seq is None else seq),
            "payload": payload, **scope,
        }
        req = ".cursor/request.json"
        (self.root / req).write_text(json.dumps(body), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), op, "--request", req],
            cwd=self.root, text=True, capture_output=True, timeout=30,
        )
        result = json.loads(proc.stdout)
        assert_response_envelope(result)
        assert_exit_matches_status(result, proc.returncode)
        self.assertEqual(result["status"], status, msg=f"{request}: {result}")
        return result

    @property
    def state(self) -> dict[str, Any]:
        return json.loads((self.queue / "state.json").read_bytes())

    @property
    def seq(self) -> int:
        return self.state["seq"] if (self.queue / "state.json").is_file() else 0

    def snapshot(self) -> dict[str, bytes]:
        tasks = self.root / ".cursor/tasks"
        return {str(p.relative_to(tasks)): p.read_bytes() for p in tasks.rglob("*") if p.is_file()}

    def create(self, kind: str, slug: str, parent: Path | None = None) -> Path:
        created = self.cli("create", slug, {
            "kind": kind, "author": "author", "template": kind, "slug": slug,
            "parent": str(parent) if parent else None, "fields": {"workflow": "STRICT"} if parent else {},
        }, actor="author")
        roots = [Path(p) for p in created["data"]["paths"] if Path(p).name.startswith("0000-")]
        self.assertEqual(len(roots), 1, msg=created)
        return roots[0]

    def reserve(self, *, other_task: bool = False) -> None:
        stand = LaunchContext()
        self.addCleanup(stand.close)
        self.root = stand.root
        stand.write_workflow_json(load_fixture("workflow-base.json"))
        epic_root = self.create("epic", f"{EPIC}-epic-_-signal-routing")
        self.queue = self.root / epic_root.parent / "media/queue"
        self.task_path = self.create("task", "0001-task-_-custom-route", epic_root)
        self.task = self.task_path.parent.name[:4]
        self.step = self.task_path.with_name("0100-tests.md")
        tasks = [self.task_path]
        if other_task:
            other = self.create("task", "0002-task-_-other-route", epic_root)
            self.other_step = other.with_name(self.step.name)
            tasks.append(other)

        # Автор заполняет созданные черновики, не затрагивая состояние и журнал.
        epic = self.root / epic_root
        links = "".join(f"- [ ] [{t.parent.name}](./{t.relative_to(epic_root.parent)})\n" for t in tasks)
        epic.write_text(epic.read_text(encoding="utf-8").split("\n# ", 1)[0] + "\n# Маршруты\n" + links,
                        encoding="utf-8")
        task = self.root / self.task_path
        draft = task.read_text(encoding="utf-8").replace("# Task STRICT", "# Сохранение маршрута")
        draft += "\n## Смысловые данные\n\n- [ ] AC-03 Сохранить параметры.\n\n    status: example\n"
        task.write_text(draft, encoding="utf-8")
        requirements = epic_root.parent / "requirements.json"
        rules = load_fixture("requirements-stand.json")
        stand.write_workflow_at(str(requirements), rules)
        decision_path = epic_root.parent / "media/decisions/approve.json"
        # Совместимость с прежним поиском эталона рядом с решением.
        stand.write_workflow_at(str(decision_path.with_name("requirements-stand.json")), rules)
        revision = helper_content_revision_digest(draft)
        decision = dict(load_fixture("admission-decision.json"), revision=revision)
        stand.write_workflow_at(str(decision_path), decision)
        self.cli("validate", "validate", {"path": str(self.task_path), "requirementsPath": str(requirements)},
                 actor="author")
        approved = self.cli("approve", "approve", {
            "path": str(self.task_path), "decisionPath": str(decision_path), "revision": revision,
        }, actor="senior", task=self.task)
        self.before_seq = approved["seq"]
        self.assertEqual(self.seq, self.before_seq)
        self.before = task.read_bytes()
        self.assertEqual(parse_yaml_front_matter(self.before.decode())["status"], "planned")
        self.first = self.cli("next", "first", NEXT)
        self.package = self.first["data"]
        self.assertEqual(self.first["seq"], self.before_seq + 1)
        self.assertEqual(self.seq, self.first["seq"])
        self.assertEqual(self.package["task"], self.task)
        self.assertEqual(self.package["role"], "executor")
        self.assertEqual(self.package["step"], "0100")
        self.assertTrue(self.package["assignment"])
        self.assertEqual(self.state["assignment"], self.package["assignment"])
        self.assertEqual(self.events("next"), ["first"])

    def events(self, kind: str) -> list[str]:
        entries = (json.loads(p.read_bytes()) for p in sorted((self.queue / "events").glob("*.json")))
        return [e["requestId"] for e in entries if e["kind"] == kind]

    def register(self) -> None:
        response = self.cli("register", "agent", {
            **{k: self.package[k] for k in ("role", "modelId", "assignment", "launch", "revision")},
            "agentId": "routing-executor", "chatId": self.package.get("chatId") or "routing-chat",
        }, task=self.task)
        self.assertEqual(response["data"]["assignment"], self.package["assignment"])
        self.assertEqual(self.events("register"), ["agent"])

    def resume(self, request: str) -> None:
        self.cli("resume", request, {"launch": self.package["launch"], "action": "recover"})

    def test_W18_02_lifecycle_body(self) -> None:
        with self.case("body"):
            self.reserve()
            task = self.root / self.task_path
            started = task.read_bytes()
            self.resume("recover")
            self.assertEqual(parse_yaml_front_matter(started.decode())["status"], "in-progress")
            self.assertEqual(started.split(b"\n---\n", 1)[1], self.before.split(b"\n---\n", 1)[1])
            self.assertEqual(task.read_bytes(), started)
            self.assertEqual(self.state["assignment"], self.package["assignment"])

    def test_W18_02_lifecycle_paths(self) -> None:
        with self.case("paths"):
            self.reserve()
            scope = self.package["writeScope"]
            paths = scope if isinstance(scope, list) else [scope]
            self.assertTrue(paths)
            for rel in [*paths, self.package["promptPath"], self.package["resultPath"]]:
                self.assertTrue(Path(rel).is_relative_to(self.task_path.parent), msg=rel)
                self.assertNotIn("..", Path(rel).parts)
            self.assertTrue((self.root / self.package["promptPath"]).is_file())
            self.assertFalse(list((self.root / ".cursor/tasks").glob("9001-*")))

    def test_W18_02_lifecycle_next(self) -> None:
        for repeat in (False, True):
            with self.case("replay" if repeat else "stale"):
                self.reserve()
                before = self.snapshot()
                if repeat:
                    retry = self.cli("next", "first", NEXT, seq=self.before_seq)
                    self.assertIs(retry["data"]["replay"], True)
                    self.assertEqual(retry["data"]["assignment"], self.package["assignment"])
                    self.assertEqual(retry["action"], "WAIT")
                    self.assertEqual(retry["reason"], self.first["reason"])
                else:
                    retry = self.cli("next", "late", NEXT, seq=self.before_seq, status="DENIED")
                    self.assertEqual(retry["reason"], "seq_mismatch")
                self.assertEqual(retry["seq"], self.first["seq"])
                self.assertEqual(self.snapshot(), before)
                wait = self.cli("next", "current", {"launch": self.package["launch"]}, status="WAIT")
                self.assertEqual((wait["action"], wait["reason"]), ("WAIT", "active"))
                self.assertEqual(wait["data"]["assignment"], self.package["assignment"])
                self.assertEqual(self.snapshot(), before)

    def test_W18_02_lifecycle_step(self) -> None:
        for foreign in (False, True):
            with self.case("foreign-step" if foreign else "unregistered"):
                self.reserve(other_task=foreign)
                if foreign:
                    self.register()
                before = self.snapshot()
                target = self.other_step if foreign else self.step
                rejected = self.cli("step-start", "bad-step", {"step": "0100", "path": str(target)},
                                    actor="executor", task=self.task, step="0100", status="DENIED")
                self.assertEqual(rejected["reason"], "step_path_mismatch" if foreign else "executor_not_registered")
                self.assertEqual(rejected["seq"], self.seq)
                self.assertEqual(self.snapshot(), before)
                if not foreign:
                    self.register()
                self.cli("step-start", "own-step", {"step": "0100", "path": str(self.step)},
                         actor="executor", task=self.task, step="0100")
                self.assertEqual(self.events("step-start"), ["own-step"])
                text = (self.root / self.step).read_text(encoding="utf-8")
                self.assertEqual(parse_yaml_front_matter(text)["status"], "in-progress")

    def test_W18_02_lifecycle_budget(self) -> None:
        with self.case("budget"):
            self.reserve()
            self.cli("block", "infra", {
                "reason": "infra", "affected": [self.task],
                "evidence": {"component": "agent", "code": "unavailable", "attempt": 1},
            })
            before = self.state
            self.assertEqual(len(before["infraFailures"]), 1)
            self.assertFalse(before.get("stopped"))
            for request in ("restart", "restart-again"):
                self.resume(request)
                now = self.state
                self.assertEqual(self.events("block"), ["infra"])
                self.assertEqual(now["infraFailures"], before["infraFailures"])
                self.assertFalse(now.get("stopped"), msg=now.get("stopReason"))
                for key in ("reviewsConducted", "attemptsConsumed", "reviewIndex"):
                    self.assertEqual(now.get(key, 0), before.get(key, 0), msg=key)

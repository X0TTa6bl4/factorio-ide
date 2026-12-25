"""Последовательная очередь. Состояние общее для всех заданий одного корня."""

import fcntl
import hashlib
import json
import os
import re
import tempfile
from contextlib import contextmanager
from datetime import date
from pathlib import Path

from . import tasks as T
from .reviews import plan_route, reports, verdict


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def state_path(task):
    path = task.parent / "media/queue/state.json"
    require(path.resolve() == path, "Ссылка в пути состояния очереди")
    return path


def read_state(task):
    path = state_path(task)
    if not path.exists():
        return {"schema": 1, "reviewer": None, "active": None, "history": {}, "closed": {}}
    data = json.loads(path.read_text(encoding="utf-8"))
    require(data["schema"] == 1, "Неизвестная версия состояния")
    active = data["active"]
    if active and "launch" not in active:
        # Уже выданное назначение старой версии — тот же первый запуск, не новый.
        active.update(launch=1, attempt=active["review"], last_review=active["review"] - 1)
    return data


def write_files(updates):
    """Подготовить все замены до записи, восстановить исходники при ошибке."""
    old = {}
    pending = {}
    changed = []
    try:
        for path, contents in updates.items():
            require(path.resolve() == path, f"Ссылка в пути {path}")
            old[path] = path.read_bytes() if path.exists() else None
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
                pending[path] = Path(stream.name)
                stream.write(contents.encode())
            if old[path] is not None:
                pending[path].chmod(path.stat().st_mode & 0o777)
        for path, tmp in pending.items():
            tmp.replace(path)
            changed.append(path)
    except BaseException:
        for path in reversed(changed):
            if old[path] is None:
                path.unlink()
            else:
                path.write_bytes(old[path])
        raise
    finally:
        for tmp in pending.values():
            tmp.unlink(missing_ok=True)


@contextmanager
def transaction(task):
    path = state_path(task)
    path.parent.mkdir(parents=True, exist_ok=True)
    # Сериализуем операции по директории даже при атомарной замене state.json.
    fd = os.open(path.parent, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        data = read_state(task)
        updates = {}
        yield data, updates
        updates[path] = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
        write_files(updates)
    finally:
        os.close(fd)


def key(task, stage):
    return task.name + ":" + stage


def launches(task, stage, data):
    # Первый запуск не требует миграции; записи фиксируют только явные переходы.
    return data.get("launches", {}).get(key(task, stage), [])


def verify_entries(paths, entries):
    for path, item in zip(paths, entries):
        require(path.name == item["report"] and digest(path) == item["sha256"],
                f"Изменилась принятая сводка {path.name}")
        # Старые записи не дополняем задним числом.
        if "call" in item:
            receipt = call_path(path)
            require(receipt.is_file() and digest(receipt) == item["call"]["sha256"],
                    f"Утрачена или изменена квитанция {receipt.name}")


def route(task, stage, data, **kwargs):
    paths = reports(task.parent / "media", task.name[:4], stage)
    starts = launches(task, stage, data)
    after = 0
    if starts:
        entries = data["history"][key(task, stage)]
        for start in starts:
            n = start["after_review"]
            require(type(n) is int and after < n <= min(len(paths), len(entries)),
                    "Граница запуска не соответствует истории")
            after = n
        verify_entries(paths[:after], entries[:after])
    return plan_route(task, stage, paths, after_review=after, launch=1 + len(starts), **kwargs)


def relative_route(root, task, stage, data, **kwargs):
    result = route(task, stage, data, **kwargs)
    if "report" in result:
        result["report"] = str(Path(result["report"]).relative_to(root))
    return result


def checked_route(task, stage, data, **kwargs):
    result = route(task, stage, data, **kwargs)
    require(result["action"] != "escalate", str(result))
    return result


def history(task, stage, data, *, adopt=False, incoming=False, migrate=False):
    paths = reports(task.parent / "media", task.name[:4], stage)
    name = key(task, stage)
    if name not in data["history"] and adopt:
        # До начала регистрации разрешено принять только идентифицируемую историю.
        require(not paths or migrate, "Незарегистрированная история. Проверьте сводки до --adopt-history")
        legacy = []
        for path in paths:
            model = re.findall(r"^Executor: (.+)$", path.read_text(), re.M)
            require(len(model) == 1 and model[0] in {"composer-2.5", "grok"},
                    f"Не подтверждён исполнитель {path.name}")
            legacy.append(dict(report=path.name, sha256=digest(path), executor=model[0],
                               verdict=verdict(path), legacy=True))
        data["history"][name] = legacy
    entries = data["history"].get(name, [])
    require(len(paths) == len(entries) + int(incoming), "Сводка без назначения, пропуск или незавершённый record")
    verify_entries(paths, entries)
    return entries, paths


def manifest(task, data):
    from test_manifest import check_manifest
    return check_manifest(T.find_repo_root(), task, data)


def check_tests(task, data):
    require(task.name not in data.get("invalidated", {}), "Требуется повторная приёмка TESTS")
    history(task, "TESTS", data)
    require(checked_route(task, "TESTS", data)["action"] == "verify_pass", "Нет TESTS PASS")
    return manifest(task, data)


def validate_manifest_action(task, action, review, data):
    """Индекс версии сквозной; PASS и лимит относятся к текущему запуску TESTS."""
    result = checked_route(task, "TESTS", data, reopen=action == "preview")
    if action == "preview":
        require(result.get("review") == review, "Неверный индекс TESTS")
    else:
        require(result["action"] == "verify_pass", "Нет актуального TESTS PASS")
    if state_path(task).exists():
        if action != "preview":
            require(task.name not in data.get("invalidated", {}), "Прежний TESTS PASS отозван")
        history(task, "TESTS", data)
        active = data["active"]
        if action == "preview":
            require(active and active["task"] == task.name and active["stage"] == "TESTS"
                    and active.get("agent") and active["review"] == review, "Нет регистрации TESTS")
        elif active and active["task"] == task.name and active["stage"] == "TESTS":
            raise ValueError("Сначала завершите TESTS через record")


def green(task, value, assignment):
    require(value, "Укажите --green с подтверждением GREEN")
    root = T.find_repo_root()
    base = task.parent / "media" / task.name[:4] / "implementation"

    def evidence(name):
        p = root / name
        require(".." not in p.parts and p.is_relative_to(base) and p.resolve() == p
                and p.is_file() and p.stat().st_size > 0, f"Нет доказательства {name}")
        return p

    path = evidence(value)
    info = json.loads(path.read_text())
    require(isinstance(info, dict), "Нужен объект GREEN")
    fields = {"stage", "attempt", "manifestSha256"}
    if (not assignment.get("legacyEvidence") or "pending_report_sha256" in assignment
            or fields.intersection(info)):
        require(info.get("stage") == assignment["stage"] == "IMPLEMENTATION"
                and type(info.get("attempt")) is int and info["attempt"] == assignment["attempt"]
                and info.get("manifestSha256") == assignment["manifest"],
                "GREEN не соответствует stage, attempt или manifestSha256 назначения")
    require(info["status"] == "GREEN" and type(info["tests"]) is int and info["tests"] > 0
            and type(info["passed"]) is int and info["passed"] == info["tests"]
            and all(type(info[k]) is int and info[k] == 0 for k in
            ("failed", "skipped", "cancelled")), "Неполный GREEN")
    log = evidence(info["log"])
    require(log != path, "Нужен отдельный журнал")
    return {"path": str(path.relative_to(root)), "sha256": digest(path), "log_sha256": digest(log)}


ROW = re.compile(r"^- \[([ xX])\] \[[^\]\n]+\]\((?:\./)?(\d{4}-[^/#)\n]+\.md)(?:#[^)]*)?\)", re.M)


def gates(root, before=None):
    """Остановки в карте действуют до следующего шага и на итоговой приёмке."""
    body = T.read_task_doc(root).body
    if before:
        matches = [m for m in ROW.finditer(body) if m[2] == before.name]
        require(len(matches) == 1, "В карте нужна одна строка шага")
        body = body[:matches[0].start()]
    decisions = {}
    for line in body.splitlines():
        if re.match(r"^- \[.\] \*\*Остановка", line):
            require(line.startswith("- [x]") and "допуск" in line.lower(),
                    f"Нет допуска архитектора: {line}")
            link = re.search(r"\]\(\./(\d{4}-[^/#)]+\.md)#", line)
            require(link, "Укажите ссылку на решение в шаге остановки")
            decision = root.parent / link[1]
            require(decision.resolve() == decision and decision.is_file(), "Нет файла решения")
            marks = re.findall(r"^Architecture: (.+)$", decision.read_text(), re.M)
            require(marks and re.fullmatch(r"APPROVED \S+ .+", marks[-1]),
                "В шаге остановки нужна строка Architecture: APPROVED <версия> <основание>")
            decisions[decision.name] = marks[-1]
    return decisions


def require_steps(root):
    decisions = gates(root)
    for row in ROW.finditer(T.read_task_doc(root).body):
        child = root.parent / row[2]
        require(child.resolve() == child and row[1].lower() == "x"
                and T.read_task_doc(child).status == "done", f"Не закрыт шаг {row[2]}")
    return decisions


def change_status(task, status, *, touch=True, parent_status=None, links=None):
    root = T.task_root_file(task.parent)
    require(root and root.resolve() == root, "Нет однозначного корня")
    updates = {}
    for p in dict.fromkeys([task, root]):
        text = p.read_text(encoding="utf-8")
        match = T.FRONTMATTER_RE.match(text)
        require(match, f"Нет YAML {p.name}")
        header, body = match[1], text[match.end():]
        target = status if p == task else parent_status
        for field, value in (("status", target), ("updated", date.today().isoformat() if touch else None)):
            if value:
                header, count = re.subn(rf"^{field}:.*$", f"{field}: {value}", header, flags=re.M)
                require(count <= 1, f"Повтор {field}")
                if not count:
                    header += f"\n{field}: {value}"
        if p != task:
            rows = [m for m in ROW.finditer(body) if m[2] == task.name]
            require(len(rows) == 1, f"Нет единственной строки карты для {task.name}")
            pos = rows[0].start(1)
            body = body[:pos] + ("x" if status == "done" else " ") + body[pos+1:]
        if links:
            label = f"Приёмка {task.name[:4]} — "
            line = label + " · ".join(f"[{name}](./{path.relative_to(task.parent)})"
                                        for name, path in links.items())
            body, n = re.subn("^" + re.escape(label) + ".*$", lambda _: line, body, flags=re.M)
            if not n:
                body = body.rstrip() + "\n\n" + line + "\n"
        updates[p] = f"---\n{header}\n---\n{body}"
    return updates


def reservation(root, task, args, data):
    stage = args.stage
    proposal = checked_route(task, stage, data, stalled=args.stalled, reopen=args.reopen)
    require(proposal["action"] == "assign", "Уже есть PASS. Для возврата используйте --reopen")
    history(task, stage, data, adopt=True, migrate=args.adopt_history)
    proposal["report"] = str(Path(proposal["report"]).relative_to(root))
    proposal["task"] = task.name
    if stage == "IMPLEMENTATION":
        history(task, "TESTS", data, adopt=True, migrate=args.adopt_history)
        proposal["manifest"] = check_tests(task, data)
        if task != T.task_root_file(task.parent):
            gates(T.task_root_file(task.parent), task)
    if data["active"]:
        active = data["active"]
        require(all(active.get(k) == v for k, v in proposal.items()), "Другое активное назначение")
        return active
    require(T.read_task_doc(task).status in {"planned", "in-progress"}, "Задание не открыто")
    # Старые одиночные задания без workflow использовали короткий формат.
    # Эпики всегда используют полные реквизиты. Переход на них необратим.
    parent_doc = T.read_task_doc(T.task_root_file(task.parent))
    if task.parent.parent == root / ".cursor/tasks" and "workflow" not in parent_doc.frontmatter:
        if not data.get("boundEvidence") and "workflow" not in T.read_task_doc(task).frontmatter:
            proposal["legacyEvidence"] = True
    if not proposal.get("legacyEvidence"):
        data["boundEvidence"] = True
    data["closed"].pop(task.name, None)
    data["active"] = proposal
    return proposal


def call_path(report):
    path = report.parent.parent / "calls" / report.with_suffix(".json").name
    require(path.resolve() == path and not path.is_symlink(), "Ссылка в пути квитанции вызова")
    return path


def record(root, task, args, data, active, updates):
    require(active.get("agent") and args.reviewer and args.reviewer.strip(),
            "Нет регистрации исполнителя или ID ревьюера")
    ids = (active["agent"], args.reviewer)
    if not active.get("legacyEvidence") or args.manager is not None or args.reviewer_model is not None:
        require(args.manager and args.reviewer_model == "grok",
                "Для record нужны --manager и --reviewer-model по фактическому вызову")
        ids += (args.manager,)
        data["boundEvidence"] = True
    require(all(value and value.strip() == value and not re.search(r"\s", value) for value in ids)
            and len(set(ids)) == len(ids), "Управляющий, исполнитель и ревьюер должны иметь разные ID")
    require(args.reviewer not in data.get("agents", []), "Ревьюер был исполнителем")
    require(data["reviewer"] in (None, args.reviewer), "Изменился Agent ID ревьюера")
    require(all(args.reviewer != item["reviewer"] for item in data.get("previous_reviewers", [])),
            "Этот чат ревьюера уже завершён. Для нового запуска нужен новый Agent ID")
    entries, paths = history(task, args.stage, data, incoming=True)
    report = paths[-1]
    if "pending_report_sha256" in active:
        require(digest(report) == active["pending_report_sha256"], "Сводка изменилась после восстановления GREEN")
    lines = report.read_text().splitlines()
    decision = verdict(report)
    require(report == root / active["report"] and lines[:2] == [
        "Verdict: " + decision, "Executor: " + active["executor"]], "Назначение не совпадает со сводкой")
    # Последний отказ обязательно регистрируем, даже когда лимит исчерпан.
    result = route(task, args.stage, data)
    require(not result.get("issues"), str(result))
    item = dict(active, report=report.name, reviewer=args.reviewer,
                sha256=digest(report), verdict=decision, issues=args.issue)
    if decision == "CHANGES_REQUIRED":
        require(args.issue and all(i.strip() for i in args.issue), "Укажите открытые замечания через --issue")
    else:
        require(not args.issue, "PASS с открытыми замечаниями")
        if args.stage == "IMPLEMENTATION":
            require(green(task, active.get("green", {}).get("path"), active) == active["green"],
                    "Изменилось подтверждение GREEN")
            require(check_tests(task, data) == active["manifest"], "Сменилась версия TESTS")
            if task == T.task_root_file(task.parent):
                require(require_steps(task) == active["approvals"], "Изменились допуски")
        else:
            require(re.search(r"^TESTS PASS SHA256=[0-9a-f]{64}$", report.read_text(), re.M),
                    "Нет подтверждения версии TESTS")
    if args.stage == "TESTS" and decision == "PASS":
        data.get("invalidated", {}).pop(task.name, None)
    # Данные вызова сверяет управляющий. Сохраняем их вместе с record, без истории чата.
    receipt = call_path(report)
    body = {k: active[k] for k in ("stage", "launch", "attempt", "review", "agent", "executor", "report")}
    body.update(schema=1, task=str(task.relative_to(root)), manager=args.manager,
                reviewer=args.reviewer, reviewerModel=args.reviewer_model,
                reportSha256=item["sha256"], verdict=decision)
    raw = json.dumps(body, ensure_ascii=False, sort_keys=True, indent=2) + "\n"
    if receipt.exists():
        require(receipt.read_bytes() == raw.encode(), "Уже есть другая квитанция этого ревью")
    else:
        receipt.parent.mkdir(parents=True, exist_ok=True)
        updates[receipt] = raw
    item["call"] = {"path": str(receipt.relative_to(root)), "sha256": hashlib.sha256(raw.encode()).hexdigest()}
    entries.append(item)
    data["active"] = None
    data["reviewer"] = args.reviewer
    return dict(result, verdict=decision, issues=args.issue, call=item["call"])


def close(root, task, data, updates):
    require(not data["active"], "Есть незавершённое назначение")
    version = check_tests(task, data)
    _, tests = history(task, "TESTS", data)
    entries, implementations = history(task, "IMPLEMENTATION", data)
    require(checked_route(task, "IMPLEMENTATION", data)["action"] == "verify_pass", "Нет IMPLEMENTATION PASS")
    last = entries[-1]
    require(last.get("manifest") == version, "Реализация не принята для текущего манифеста")
    require(green(task, last["green"]["path"], last) == last["green"], "Изменился GREEN")
    parent = T.task_root_file(task.parent)
    if task == parent:
        require(require_steps(task) == last["approvals"], "Изменились допуски")
    else:
        require(gates(parent, task) == last["approvals"], "Изменились допуски")
    links = {"TESTS": tests[-1], "IMPLEMENTATION": implementations[-1],
             "GREEN": root / last["green"]["path"]}
    updates.update(change_status(task, "done", parent_status="in-progress", links=links))
    data["closed"][task.name] = last["sha256"]
    return {"status": "done", "files": [str(p.relative_to(root)) for p in updates]}


def tests_return(root, task, args, data, prior):
    """Bind the owner's exception to one reviewed implementation of this TESTS version."""
    require(prior["previous"] == "PASS" and prior["completed"] == prior["limit"]
            and not prior.get("issues"), "Нужен TESTS PASS на последней доступной попытке")
    version = check_tests(task, data)
    entries, paths = history(task, "IMPLEMENTATION", data)
    route_info = checked_route(task, "IMPLEMENTATION", data)
    require(entries and route_info["previous"] == "CHANGES_REQUIRED"
            and route_info["last_review"] == args.return_from_implementation,
            "Нужен актуальный отказ IMPLEMENTATION")
    last = entries[-1]
    require(last.get("verdict") == "CHANGES_REQUIRED" and last.get("manifest") == version
            and last.get("review") == args.return_from_implementation,
            "Отказ относится к другой версии TESTS")
    issue = args.issue[0].strip()
    require(any(s.split()[0].rstrip(":") == issue for s in last.get("issues", []) if s.strip()),
            "Укажите ID замечания из последнего отказа IMPLEMENTATION")
    return dict(review=last["review"], issue=issue, manifest=version,
                report=str(paths[-1].relative_to(root)), sha256=last["sha256"],
                issues=last["issues"], owner_approved=True)


def new_launch(root, task, args, data):
    stage = args.stage
    reason = (args.reason or "").strip()
    require(reason and args.after_review is not None and args.after_review > 0,
            "Укажите --after-review с индексом последней сводки и --reason с поручением пользователя")
    starts = launches(task, stage, data)
    if starts and starts[-1]["after_review"] == args.after_review:
        # Повтор доставки того же поручения, даже после ещё шести отказов.
        boundary = starts[-1]
        require(reason == boundary["reason"], "Эта граница запуска уже зарегистрирована")
        source = boundary.get("implementation_return", {})
        require(source.get("review") == args.return_from_implementation
                and (not source or source["issue"] == args.issue[0].strip()),
                "Изменилось основание возврата")
    else:
        require(not data["active"], "Есть незавершённое назначение: продолжите его и зарегистрируйте результат")
        require(T.read_task_doc(task).status in {"planned", "in-progress"}, "Задание не открыто")
        entries, paths = history(task, stage, data, adopt=True, migrate=args.adopt_history)
        prior = route(task, stage, data)
        require(prior["last_review"] == args.after_review, "Устаревший --after-review: сверьте state")
        source = None
        if args.return_from_implementation is not None:
            source = tests_return(root, task, args, data, prior)
        else:
            require(prior["previous"] == "CHANGES_REQUIRED", "Новый запуск возможен после зарегистрированного отказа")
        issues = prior.get("issues", [])
        if issues:
            # Подтверждённые исторические ошибки сохраняются как факты отказа, не как допуск.
            batch = entries[-prior["completed"]:]
            require(args.adopt_history and prior["completed"] == prior["limit"]
                    and all(e.get("legacy") and e["verdict"] == "CHANGES_REQUIRED" for e in batch),
                    f"Несогласованная история назначений: {issues}")
        boundary = dict(after_review=args.after_review, reason=reason,
                        previous_report=str(paths[-1].relative_to(root)),
                        previous_open_issues=entries[-1].get("issues"),
                        previous_route_issues=issues)
        if source:
            boundary["implementation_return"] = source
            boundary["previous_open_issues"] = source["issues"]
            data.setdefault("invalidated", {})[task.name] = reason
        data.setdefault("launches", {}).setdefault(key(task, stage), []).append(boundary)
        if data["reviewer"]:
            data.setdefault("previous_reviewers", []).append({
                "reviewer": data["reviewer"],
                "reason": "new-launch",
                "task": task.name,
                "stage": stage,
                "after_review": args.after_review,
            })
            data["reviewer"] = None
    return dict(boundary, route=relative_route(root, task, stage, data))


def run(root, task, args):
    if args.command == "state":
        data = read_state(task)
        data["routes"] = {}
        data["open_issues"] = {k: entries[-1].get("issues", []) for k, entries in data["history"].items()
                               if entries and entries[-1]["verdict"] == "CHANGES_REQUIRED"}
        for stage in ("TESTS", "IMPLEMENTATION"):
            data["routes"][stage] = relative_route(root, task, stage, data)
        return data
    with transaction(task) as (data, updates):
        if args.command == "new-launch":
            return new_launch(root, task, args, data)
        if args.command == "replace-reviewer":
            require(data["reviewer"] and args.reason and args.reason.strip()
                    and args.reviewer and args.reviewer.strip() and args.reviewer != data["reviewer"]
                    and args.reviewer not in data.get("agents", []), "Нужны другой ID и причина восстановления")
            require(all(args.reviewer != item["reviewer"] for item in data.get("previous_reviewers", [])),
                    "Этот чат ревьюера уже завершён")
            data.setdefault("previous_reviewers", []).append(
                {"reviewer": data["reviewer"], "reason": args.reason})
            data["reviewer"] = args.reviewer
            return {"reviewer": args.reviewer}
        if args.command == "reserve":
            return reservation(root, task, args, data)
        if args.command == "close":
            return close(root, task, data, updates)
        active = data["active"]
        require(active and active["task"] == task.name and active["stage"] == args.stage
                and active["review"] == args.review, "Нет такого активного назначения")
        if args.command == "record":
            result = record(root, task, args, data, active, updates)
            if "report" in result:
                result["report"] = str(Path(result["report"]).relative_to(root))
            return result
        # Resume only the already registered executor's outstanding PASS.
        pending = (args.command == "register" and args.stage == "IMPLEMENTATION"
                   and args.green and (root / active["report"]).is_file())
        _, paths = history(task, args.stage, data, incoming=bool(pending))
        if pending:
            report = paths[-1]
            require(active.get("agent") == args.agent and not active.get("green")
                    and report == root / active["report"] and verdict(report) == "PASS"
                    and report.read_text().splitlines()[:2] == [
                        "Verdict: PASS", "Executor: " + active["executor"]],
                    "Нельзя привязать GREEN к этой сводке")
            active["pending_report_sha256"] = digest(report)
        if args.command == "return-tests":
            require(args.stage == "IMPLEMENTATION" and args.reason, "Укажите причину возврата на TESTS")
            data.setdefault("returns", []).append(dict(active, reason=args.reason))
            data.setdefault("invalidated", {})[task.name] = args.reason
            data["active"] = None
            return {"action": "reopen_tests"}
        require(args.model == active["executor"] and args.agent and args.agent.strip(),
                "Фактическая модель или Agent ID не соответствует назначению")
        require(args.agent != data["reviewer"] and all(args.agent != item["reviewer"] for item in
                data.get("previous_reviewers", [])), "Исполнитель не может быть ревьюером")
        require(active.get("agent", args.agent) == args.agent, "Другой исполнитель в текущей попытке")
        models = data.setdefault("agent_models", {})
        require(models.get(args.agent, args.model) == args.model, "Модель Agent ID изменилась")
        models[args.agent] = args.model
        active["agent"] = args.agent
        agents = data.setdefault("agents", [])
        if args.agent not in agents:
            agents.append(args.agent)
        if args.stage == "IMPLEMENTATION":
            require(check_tests(task, data) == active["manifest"], "Изменился манифест")
            if args.green:
                parent = T.task_root_file(task.parent)
                active["approvals"] = require_steps(task) if task == parent else gates(parent, task)
                active["green"] = green(task, args.green, active)
        return active


def step_status(root, step, args, dry_run):
    parent = T.task_root_file(step.parent)
    if step == parent:
        if args.status == "done":
            raise ValueError("Для приёмки задания используйте task_queue.py close")
        if not dry_run:
            with transaction(step) as (_, updates):
                updates.update(change_status(step, args.status, touch=not args.no_touch_updated))
        return

    def prepare(data):
        if args.status == "done":
            require(key(step, "TESTS") not in data["history"],
                    "Самостоятельная приёмка требует task_queue.py close")
            check_tests(parent, data)
            if args.stage == "TESTS":
                require(not data["active"] and re.search(r"-tests(?:-|$)", step.stem),
                        "Завершить TESTS можно только для файла плана после PASS")
            else:
                active = data["active"]
                require(active and active["task"] == parent.name
                        and active["stage"] == "IMPLEMENTATION", "Нет активной реализации")
                green(parent, args.green, active)
        if args.status in {"done", "in-progress"}:
            gates(parent, step)
        if args.status == "in-progress":
            active = data["active"]
            require(active and active["task"] in (step.name, parent.name), "Нет назначения для шага")
            if active["stage"] == "IMPLEMENTATION":
                check_tests(step if active["task"] == step.name else parent, data)
        return change_status(step, args.status, parent_status=args.status if args.with_parent else None,
                             touch=not args.no_touch_updated)
    if dry_run:
        prepare(read_state(step))
    else:
        with transaction(step) as (data, updates):
            updates.update(prepare(data))

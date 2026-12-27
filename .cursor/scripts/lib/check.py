"""Проверка предъявленных фактов. Не запускает команды и не принимает решений за ревьюера."""
import re

from .context import check_revisions, context, read, sha
from .tasks import require, safe, section


def nonempty(value):
    return isinstance(value, str) and value.strip()


def review(facts, stage, revision):
    records = facts["reviews"][stage]
    require(revision and records, f"Нет допуска {stage}")
    pending = set()
    for report in records:
        require(report.get("id") == facts["id"] and report.get("stage") == stage
                and report.get("verdict") in ("PASS", "FAIL")
                and nonempty(report.get("summary")) and nonempty(report.get("revision")),
                f"Неверное ревью {report['path']}")
        author, reviewer = report.get("executor"), report.get("reviewer")
        require(nonempty(author) and nonempty(reviewer) and author.strip() != reviewer.strip(),
                f"Нужно независимое ревью {stage}")
        for field in ("open", "resolved"):
            ids = report.get(field)
            require(isinstance(ids, list) and all(map(nonempty, ids)), f"Ошибки в {field}")
        require(set(report["resolved"]) <= pending, f"Неизвестное замечание {stage}")
        pending.difference_update(report["resolved"])
        pending.update(report["open"])
    require(not pending and report["verdict"] == "PASS" and report["revision"] == revision,
            f"Нет актуального PASS {stage}, открыто {sorted(pending)}")
    if stage == "implementation":
        require(report.get("greenSha256") == facts["greenSha256"], "Ревью относится к другому GREEN")


def green(item, facts):
    base = item.media / "implementation"
    data = read(base / "green.json")
    require(data.get("id") == item.key and data.get("revision") == facts["revision"], "Чужой GREEN")
    results = data.get("results")
    checks = facts["checks"]
    require(checks and isinstance(results, list) and len(results) == len(checks),
            "Состав GREEN расходится с checks")
    remaining = set(checks)
    for r in results:
        require(isinstance(r, dict) and r.get("id") in remaining, "Повтор или незнакомый результат")
        remaining.remove(r["id"])
        for key in ("exit", "failed", "skipped", "cancelled"):
            require(type(r.get(key)) is int and r[key] == 0, f"{r['id']} — {key}")
        require(type(r.get("tests")) is int and type(r.get("passed")) is int
                and r["passed"] == r["tests"], "Счётчики не совпадают")
        require(r["tests"] > 0 and nonempty(r.get("log")), "Пустой прогон")
        path = safe(base / safe(r["log"]))
        require(path.is_file() and path.stat().st_size and sha(path) == r.get("sha256"),
                f"Не подтверждён журнал {path}")
    return data


def check(item):
    require(item.fields["status"] in ("in-progress", "done"), f"{item.key} не в работе")
    criteria = section(item.body, "Критерии приёмки")
    flags = re.findall(r"^[ \t]*(?:[-*+]|\|)[ \t]+\[([ xX])\]", criteria[1], re.M) if criteria else []
    require(flags and " " not in flags, f"Нужны выполненные критерии {item.key}")
    facts = context(item)
    require(facts["revision"], f"Нет обязательных файлов {item.key}")
    rows = item.rows()
    for child in item.children():
        require(child.fields["status"] == "done" and rows[child.key[-4:]][1] in ("x", "X"),
                f"Не завершено {child.key}")
        check(child)
    if item.fields["type"] == "epic":
        require(rows, "Пустой эпик")
        approval = read(facts["decision"])
        require(approval.get("id") == item.key and approval.get("revision") == facts["revision"]
                and approval.get("verdict") == "APPROVED" and nonempty(approval.get("approver"))
                and nonempty(approval.get("summary")), "Нужен допуск архитектора к этой версии")
    else:
        require(facts["workflow"] in ("STRICT", "STANDARD", "LIGHT"), "Не задан режим")
        if facts["workflow"] == "STRICT":
            review(facts, "tests", facts["testsRevision"])
        data = green(item, facts)
        if "checkRevisions" in data:
            require(data["checkRevisions"] == check_revisions(item, facts), "Изменились входы проверок")
        review(facts, "implementation", facts["revision"])
    return dict(id=item.key, revision=facts["revision"], ok=True)

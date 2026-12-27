"""Снимок явных входов. Отсутствующие файлы допустимы до начала реализации."""
import hashlib
import json
from pathlib import Path
import re

from .tasks import require, safe


def sha(path):
    return hashlib.sha256(safe(path).read_bytes()).hexdigest()


def revision(item, tests=False, *, independent=()):
    if item.fields["type"] != "epic" and not item.values("tests" if tests else "files"):
        return None
    text = re.sub(r"^(status|updated):[^\n]*", "", item.text[:len(item.text)-len(item.body)], flags=re.M)
    text += re.sub(r"^(- |\| )\[[xX ]\]", r"\1[ ]", item.body, flags=re.M)
    inputs = {str(item.path): text, "id": item.key}
    paths = item.values("tests") + ([] if tests else item.values("files"))
    for raw in paths:
        safe(raw)
    for raw in paths:
        path = Path(raw)
        files = [path] if path.is_file() else [
            p for p in path.rglob("*") if "__pycache__" not in p.parts and p.suffix != ".pyc"
            and safe(p).is_file()]
        if not files:
            return None
        for file in files:
            # Только для плана отдельной проверки. Не исключаем каталоги, тесты
            # и файлы, также покрытые другим входом (например, общим src).
            if raw in independent and raw not in item.values("tests") and file == path:
                inputs.setdefault(str(file), None)
            else:
                inputs[str(file)] = sha(file)
    if not tests:
        for child in item.children():
            value = revision(child, independent=independent)
            if not value:
                return None
            inputs[child.key] = value
    return hashlib.sha256(json.dumps(inputs, sort_keys=True).encode()).hexdigest()


def read(path):
    def unique(pairs):
        require(len(pairs) == len(dict(pairs)), f"Дубли полей {path}")
        return dict(pairs)
    data = json.loads(safe(path).read_bytes(), object_pairs_hook=unique)
    require(isinstance(data, dict), path)
    return data


def check_revisions(item, facts):
    """Полный вход по умолчанию. Отличия разрешены только для явно названных файлов."""
    versions = dict.fromkeys(facts["checks"], facts["revision"])
    path = safe(item.media / "brief/checks.json")
    if not path.exists() or not facts["revision"]:
        return versions
    rules = read(path)
    allowed = {p for p in facts["files"] if safe(p).parts[0] != "test"} - set(facts["tests"])
    snapshots = {}
    for name, files in rules.items():
        require(name in versions and isinstance(files, list) and files
                and all(isinstance(p, str) and p in allowed and safe(p).is_file() for p in files)
                and len(set(files)) == len(files), f"Проверь входы {name} в {path}")
        excluded = frozenset(files)
        if excluded not in snapshots:
            snapshots[excluded] = revision(item, independent=excluded)
            require(snapshots[excluded], f"Входы изменились во время планирования {item.key}")
        versions[name] = snapshots[excluded]
    return versions


def reviews(item, stage):
    folder = safe(item.media / stage / "reviews")
    records = []
    for index, path in enumerate(sorted(folder.glob("*.json")), 1):
        require(path.name == f"{index:02}.json", f"Пропуск номера {folder}/{index:02}.json")
        records.append(dict(read(path), attempt=index, path=str(path)))
    return records


def context(item):
    predecessor = item.sibling(-1)
    if "predecessor" in item.fields:
        link = item.fields["predecessor"]
        target = (item.path.parent / link).resolve()
        require(not Path(link).is_absolute() and target.is_relative_to(Path.cwd()/".cursor/tasks"),
                f"Путь predecessor {link}")
        matches = [p for p in item.parent.children() if p.path.absolute() == target] if item.parent else []
        require(len(matches) == 1 and matches[0].key != item.key, f"Неизвестный predecessor {link}")
        predecessor = matches[0].key
    data = dict(id=item.key, path=str(item.path), status=item.fields["status"],
                parent=item.parent.key if item.parent else None,
                predecessor=predecessor, next=item.sibling(1),
                children=[dict(id=c.key, path=str(c.path), status=c.fields["status"])
                          for c in item.children()],
                revision=revision(item))
    if item.fields["type"] == "epic":
        data["decision"] = str(safe(item.path.parent / "media/architecture/decision.json"))
    else:
        green = safe(item.media / "implementation/green.json")
        data.update(workflow=item.fields.get("workflow"), media=str(item.media),
                    files=item.values("files"), tests=item.values("tests"), checks=item.values("checks"),
                    testsRevision=revision(item, True) if item.fields.get("workflow") == "STRICT" else None,
                    greenSha256=sha(green) if green.is_file() else None,
                    reviews={stage: reviews(item, stage) for stage in ("tests", "implementation")})
    return data

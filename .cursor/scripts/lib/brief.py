"""Читаем только выбранные разделы Markdown. Допуски и решения остаются у управляющего."""
import hashlib
import json
import os
from pathlib import Path
import re

from .context import context
from .tasks import ROOT, require, safe


def headings(lines):
    """Заголовки и явные якоря вне примеров кода. Индексы с нуля."""
    fence = None
    for n, line in enumerate(lines):
        if fence:
            if re.fullmatch(r" {0,3}" + fence[0] + "{" + str(len(fence)) + r",}\s*", line):
                fence = None
            continue
        mark = re.match(r" {0,3}(`{3,}|~{3,})", line)
        if mark:
            fence = mark[1]
            continue
        heading = re.fullmatch(r"(#{1,6})\s+(.+?)\s*", line)
        anchor = re.fullmatch(r'<a id="([^"]+)"></a>\s*', line)
        if heading:
            slug = re.sub(r"[^\w -]", "", heading[2].lower()).replace(" ", "-")
            yield n, len(heading[1]), slug
        elif anchor:
            yield n, 0, anchor[1]


def declarations(item):
    """Ссылки из постановки или из media для уже начатой работы."""
    name = "Контекст шага" if item.fields["type"] in ("subtask", "fix-up") else "Наследуемый контекст"
    legacy = safe(item.media / "brief/links.md")
    source = item.path
    lines = item.body.splitlines()
    offset = len(item.text.splitlines()) - len(lines)
    if legacy.exists():
        require(not any(line.strip() == "## " + name for line in lines),
                f"Два источника контекста {source} и {legacy}")
        source, offset = legacy, 0
        lines = source.read_text(encoding="utf-8").splitlines()
    titles = [n for n, level, _ in headings(lines) if level in (1, 2)]
    starts = [n for n in titles if lines[n].strip() == "## " + name]
    if not starts and source == item.path:
        return item.body, []
    require(len(starts) == 1, f"Ожидался один раздел «{name}» в {source}")
    start = starts[0]
    end = next((n for n in titles if n > start), len(lines))
    if source == legacy:
        require(len(titles) == 1 and not any(s.strip() for s in lines[:start]), legacy)
    links = []
    for n in range(start + 1, end):
        line = lines[n].strip()
        if not line or re.fullmatch(r"<!--.*-->", line):
            continue
        link = re.fullmatch(r"- \[[^\]]+\]\(([^#()\s]*)#([^#()\s]+)\)", line)
        location = f"{source}:{offset + n + 1}"
        require(link, f"{location} — нужна ссылка на раздел Markdown")
        links.append((location, source, *link.groups()))
    require(links, f"Нет ссылок в разделе «{name}» в {source}")
    body = item.body if source == legacy else "\n".join(lines[:start] + lines[end:])
    return body, links


def fragment(source, target, slug):
    require(not Path(target).is_absolute() and not re.search(r"[:?\\]", target), target)
    path = safe(os.path.normpath(source.parent / target)) if target else source
    require(path.suffix == ".md" and "media" not in path.parts and
            (ROOT in path.parents or Path(".cursor/docs") in path.parents), path)
    lines = path.read_text(encoding="utf-8").splitlines()
    entries = list(headings(lines))
    titles = {n for n, level, _ in entries if level}
    matches = {n + 1 if not level and n + 1 in titles else n
               for n, level, key in entries if key == slug}
    require(len(matches) == 1, f"{path}#{slug} — найдено разделов {len(matches)}")
    start = matches.pop()
    end = next((n for n, _, _ in entries if n > start), len(lines))
    if start not in titles:
        end = next((n for n in range(start + 2, end)
                    if not lines[n].strip() or re.match(r"^[-*+] ", lines[n])), end)
    require(any(s.strip() for s in lines[start + 1:end]), f"Пустой раздел {path}#{slug}")
    return path, start + 1, "\n".join(lines[start:end]).strip()


def members(item, stage):
    if not stage:
        return [item]
    require(item.fields["type"] in ("task", "bug"), "--stage требует ID задачи или бага")
    strict = item.fields.get("workflow") == "STRICT"
    require(strict or stage == "implementation", "Отдельный TESTS только для STRICT")
    return [item] + [c for c in item.children()
                     if (strict and c.key.endswith("/0100")) == (stage == "tests")]


def facts(item):
    data = context(item)
    result = {key: data[key] for key in ("id", "path", "status", "predecessor", "workflow",
              "checks", "revision", "testsRevision", "greenSha256", "media") if key in data}
    for stage, reports in data.get("reviews", {}).items():
        if reports:
            pending = set()
            for report in reports:
                require(all(isinstance(report.get(field), list) for field in ("resolved", "open"))
                        and report.get("verdict") in ("PASS", "FAIL") and report.get("revision"),
                        f"Неполная сводка {report['path']}")
                pending.difference_update(report["resolved"])
                pending.update(report["open"])
            last = reports[-1]
            result.setdefault("reviews", {})[stage] = dict(
                path=last["path"], verdict=last["verdict"], revision=last["revision"],
                open=sorted(pending))
    return result


def manifest(parts):
    return [(p["path"], p["anchor"], p["sha256"]) for p in parts]


def digest(parts):
    return hashlib.sha256(json.dumps(manifest(parts)).encode()).hexdigest()


def brief(item, stage, known, previous=None):
    require(all(re.fullmatch("[0-9a-f]{64}", value) for value in known), "Нужен SHA-256 фрагмента")
    prior = []
    if previous is not None:
        require(isinstance(previous, dict) and previous.get("id") == item.key
                and previous.get("stage") == stage, "Пакет другой задачи или этапа")
        prior = previous.get("parts")
        require(isinstance(prior, list) and all(isinstance(p, dict)
                and isinstance(p.get("path"), str) and "anchor" in p
                and isinstance(p.get("anchor"), (str, type(None))) and isinstance(p.get("sha256"), str)
                for p in prior) and digest(prior) == previous.get("briefSha256"), "Повреждён список разделов")
    received = set(manifest(prior))
    active = members(item, stage)
    chain = list(active)
    while chain[0].parent:
        chain.insert(0, chain[0].parent)
    full = {i.path for i in active}
    parts, seen, unconfigured = [], set(), []

    def add(owner, path, line, anchor, text):
        if (path, line) in seen:
            return
        seen.add((path, line))
        checksum = hashlib.sha256(text.encode()).hexdigest()
        part = dict(owner=owner.key, path=str(path), line=line, anchor=anchor, sha256=checksum)
        if checksum not in known and (str(path), anchor, checksum) not in received:
            part["text"] = text
        parts.append(part)

    for node in chain:
        body, links = declarations(node)
        if not links and node.fields["type"] in ("epic", "task", "bug"):
            unconfigured.append(node.key)
        for location, source, target, slug in links:
            try:
                path, line, text = fragment(source, target, slug)
            except (ValueError, OSError) as exc:
                raise ValueError(f"{location} — {exc}") from exc
            if path not in full:
                add(node, path, line, slug, text)
        if node.path in full:
            add(node, node.path, len(node.text.splitlines()) - len(node.body.splitlines()) + 1,
                None, body.strip())
    result = dict(id=item.key, stage=stage, items=[facts(i) for i in active],
                  unconfigured=unconfigured, parts=parts, briefSha256=digest(parts))
    if previous is not None:
        present = {(p["path"], p["anchor"]) for p in parts}
        result["removed"] = [dict(path=path, anchor=anchor) for path, anchor, _ in manifest(prior)
                             if (path, anchor) not in present]
    return result

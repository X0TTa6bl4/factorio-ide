"""Индексы сводок независимого ревью, общие для очереди и манифеста."""

import re
from pathlib import Path


def stage_dir(media: Path, step: str, stage: str) -> Path:
    return media / step / stage.lower()


def reports(media: Path, step: str, stage: str) -> list[Path]:
    prefix = f"grok-{step}-{stage.lower()}-"
    numbered = {}
    reviews = stage_dir(media, step, stage) / "reviews"
    if reviews.resolve() != reviews.absolute():
        raise ValueError(f"Ссылка в пути сводок {reviews}")
    # Старые сводки остаются на месте. Новые продолжают тот же счётчик.
    for directory in (media, reviews.parent.parent, reviews.parent, reviews):
        if directory.exists() and not directory.is_dir():
            raise ValueError(f"Ожидался каталог {directory}")
    for path in (*media.glob(f"{prefix}*.md"), *reviews.glob(f"{prefix}*.md")):
        suffix = path.stem[len(prefix):]
        if not re.fullmatch("[0-9]+", suffix):
            continue
        index = int(suffix)
        if (index < 1 or suffix != f"{index:02d}" or path.is_symlink()
                or not path.is_file() or not path.stat().st_size):
            raise ValueError(f"Проверьте сводку {path}")
        if index in numbered:
            raise ValueError(f"Повтор индекса ревью: {numbered[index]} и {path}")
        numbered[index] = path
    if numbered and max(numbered) != len(numbered):
        raise ValueError(f"Пропуск индекса в {media}/{prefix}*.md")
    return [numbered[i] for i in sorted(numbered)]


def verdict(report: Path) -> str:
    text = report.read_text(encoding="utf-8")
    if text.startswith("Verdict:"):
        lines = text.splitlines()
        if len(lines) < 2 or lines[1] not in ("Executor: composer-2.5", "Executor: grok"):
            raise ValueError(f"Не указан исполнитель в {report}")
    # Старые сводки содержат вердикт в заголовке или в строке реквизитов.
    labels = re.findall(r"(?:Verdict|Вердикт)\s*:\s*(CHANGES_REQUIRED|PASS)\b",
                        text.replace("*", "").replace("`", ""), re.I)
    if labels:
        values = {label.upper() for label in labels}
    else:
        values = set(re.findall(r"\b(?:CHANGES_REQUIRED|PASS)\b", text))
    if len(values) == 1:
        return values.pop()
    raise ValueError(f"Не удалось определить вердикт {report}")


def plan_route(task: Path, stage: str, history: list[Path], *, after_review: int,
               launch: int, stalled=False, reopen=False) -> dict:
    """Лимит и модель локальны для запуска; индекс файла сквозной для пути и этапа."""
    media = task.parent / "media"
    step = task.name[:4]
    last_review = len(history)
    history = history[after_review:]
    decisions = [verdict(path) for path in history]
    count = len(history)
    previous = decisions[-1] if history else None
    result = dict(stage=stage, launch=launch, completed=count,
                  last_review=last_review, previous=previous)
    if stalled and (count != 2 or decisions != ["CHANGES_REQUIRED"] * 2):
        raise ValueError("--stalled применим только после двух возвратов Composer")
    early = stalled or (
        count >= 3 and "Executor: grok" in history[2].read_text(encoding="utf-8").splitlines()
    )
    limit = 5 if early else 6
    issues = []
    if early and decisions[:2] != ["CHANGES_REQUIRED"] * 2:
        issues.append("Досрочная смена без двух возвратов")
    for index, path in enumerate(history, 1):
        expected = "composer-2.5" if index <= (2 if early else 3) else "grok"
        actual = re.findall(r"^Executor: (.+)$", path.read_text(encoding="utf-8"), re.M)
        if actual and actual != [expected]:
            issues.append(f"{path.name}: ожидался {expected}, записано {actual}")
    if count > limit:
        issues.append(f"Превышен лимит {count}/{limit}")
    if issues:
        return dict(result, action="escalate", limit=limit, issues=issues)
    if previous == "PASS" and not reopen:
        return dict(result, action="verify_pass", limit=limit)
    if count >= limit:
        return dict(result, action="escalate", limit=limit)
    executor = "grok" if early or count >= 3 else "composer-2.5"
    review = last_review + 1
    report = stage_dir(media, step, stage) / "reviews" / f"grok-{step}-{stage.lower()}-{review:02d}.md"
    return dict(result, action="assign", executor=executor, limit=limit,
                attempt=count + 1, review=review, report=report.as_posix())

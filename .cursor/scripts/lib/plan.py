"""Решение о повторных запусках. План не закрывает ID и не заменяет ревью."""
from .check import green, review
from .context import check_revisions, context
from .tasks import require


def plan(item):
    facts = context(item)
    require(facts.get("checks"), "Нужен ID с обязательными проверками")
    versions = check_revisions(item, facts)
    result = dict(id=item.key, revision=facts["revision"], checkRevisions=versions,
                  run=list(versions), reuse=[], greenSha256=facts["greenSha256"])
    if facts["workflow"] == "STRICT":
        try:
            review(facts, "tests", facts["testsRevision"])
            result["tests"] = "current"
        except (ValueError, TypeError):
            result["tests"] = "required"
            return dict(result, reason="Нужно актуальное ревью TESTS")
    history = facts["reviews"]["implementation"]
    if not facts["revision"] or not history or not facts["greenSha256"]:
        return dict(result, reason="Нет полного входа или принятого GREEN")
    # Только последний одобренный комплект. Сверяем решение, хеш GREEN,
    # состав, счётчики и журналы до сравнения версий отдельных проверок.
    old = history[-1].get("revision")
    try:
        review(facts, "implementation", old)
        data = green(item, dict(facts, revision=old))
    except (OSError, ValueError, TypeError) as exc:
        return dict(result, reason=str(exc))
    prior = data.get("checkRevisions", dict.fromkeys(versions, old))
    if not isinstance(prior, dict) or prior.keys() != versions.keys():
        return dict(result, reason="Состав входов изменён")
    # Старый формат подтверждает только полное совпадение исходной версии.
    if "checkRevisions" not in data and old == facts["revision"]:
        prior = versions
    result["reuse"] = [name for name in versions if versions[name] and prior[name] == versions[name]]
    result["run"] = [name for name in versions if name not in result["reuse"]]
    result["sourceRevision"] = old
    return result

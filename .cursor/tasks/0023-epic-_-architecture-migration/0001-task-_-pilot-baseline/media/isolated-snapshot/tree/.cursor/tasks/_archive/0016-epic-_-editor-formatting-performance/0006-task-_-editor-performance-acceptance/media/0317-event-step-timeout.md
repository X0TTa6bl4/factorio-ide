# 0317 — диагностика таймаута шага при сбое восстановления Worker

| Поле | Значение |
| --- | --- |
| Снимок | `d90b210e0afa0324bf73fd4ad4e176db8eb7efa5` (рабочая копия, без нового коммита) |
| Ветка | `codex/editor-formatting-performance` |
| Изменения prod | `src/event-script.js` (`#afterFailure`, `#attachStepContext`) |

## Наблюдение на исходном коде

В `#afterFailure` при `timeout` / `worker-stopped` сначала вызывался `#finishStop()`, а при отказе `#replaceWorker` диагностика подменялась `formatDiagnostic(reviveError, …)`. В браузере сценарий «бесконечный цикл» иногда показывал `timeout`, но без «блок d1» и «тик 0», если замена Worker не открывалась. Unit-сценарий `revive` в `event-script.test.mjs` воспроизводил потерю контекста шага детерминированно.

## Исправление

1. Вынесено обогащение ошибки шага (`tick`, `deviceId`) в `#attachStepContext` (используется и в `#pause`, и до попытки revive).
2. В ветке сбоя revive диагностика снова строится из **исходной** ошибки шага; наружу по-прежнему пробрасывается `reviveError` (`worker-link` и т.д.), статус `failed`, шаг недоступен.

## Команды и результаты

### Unit

```bash
docker run --rm --init --user "$(id -u):$(id -g)" --ipc=host \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/unit/runtime/event-script.test.mjs
```

- Код выхода: **0**
- Итог: **7** pass / **0** fail
- Новые утверждения: `revive` (failed + diagnostic `timeout` / `d1` / tick `0`), `reviveOk` (paused после успешной замены Worker, diagnostic с блоком, `opens === 2`)

### Браузер (фрагмент event-page)

```bash
docker run --rm --init --user "$(id -u):$(id -g)" --ipc=host \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/browser/event-page.test.mjs
```

- Код выхода: **0**
- Итог: **19** pass / **0** fail
- Сценарий `бесконечный цикл обрывается лимитом, интерфейс отвечает`: в диагностике есть `timeout`, `блок d1`, `тик 0`; tick DOM остаётся 0; следующий прогон после правки сценария публикует tick 1

## Таблица приёмки (0317)

| Ветка | Ожидание | Результат |
| --- | --- | --- |
| Таймаут + успешная замена Worker | Код, блок, tick; граница сохранена; шаг снова доступен (`paused`) | unit `reviveOk` + браузер после INFINITE → MARK |
| Таймаут + сбой замены Worker | Ошибка revive различима; diagnostic — исходный шаг; `failed`, шаг заблокирован | unit `revive` |
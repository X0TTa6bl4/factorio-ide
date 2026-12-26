---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: channels, cancellation, recovery
files: src, ui, pages, index.html, data/signal-catalog/2.1.24, data/v1-control, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, .cursor/docs/v2/testing, .cursor/docs/v2/compatibility.md, .cursor/docs/v2/publication.md, .cursor/docs/v2/stage-2.md, .cursor/docs/v2/stage-6-review.md, dev/Dockerfile, dev/architecture-import-boundaries.mjs, dev/browser-test-profile.mjs, dev/check-coverage.mjs, dev/commands.mjs, dev/entrypoint.sh, dev/f-logic, dev/package-lock.json, dev/package.json, dev/run-targeted-browser.mjs, dev/runner-acceptance.mjs, dev/runner-browser-env.mjs, dev/runner-cli.mjs, dev/runner-selection.mjs, dev/runner-test-registry.mjs, dev/server.mjs, dev/test-execution-reporter.mjs, dev/test-execution.mjs, dev/test-plan-cli.mjs, dev/test-plan.mjs, dev/test-select.mjs, dev/versions.env, dev/sample, dev/smoke, test
parent: ../0000-acceptance.md
predecessor: ../0003-task-_-routes/0000-routes.md
created: 2026-12-26
updated: 2026-12-26
---

# 0041/0004. Проверить K14 и C01–C15 в обоих режимах отмены

[Условия проверки](../0000-acceptance.md#порядок-проверки) · [Версия](../0001-task-_-inventory/0300-freeze.md) · [Команды](../0001-task-_-inventory/0100-tests.md#выполнение)

## Контракт

Закрыть [K14 и C01–C15](../../../docs/v2/testing/cases.md#отмена-и-отказ-worker) для реальных исполняемых операций. Сначала доказать достижение точки вмешательства, затем дать сигнал и снять следы до освобождения. Использовать [проверки 0031](../../0031-epic-_-workers/0003-task-_-cancellation/0100-tests.md) и реальные [запросы помощи и анализа](../../0036-epic-_-editor/0006-task-_-performance/0100-tests.md#тест-кейсы). Разделять отмену чтения, подтверждаемое изменение и прекращение применения устаревшего ответа.

## Проверка

### channels

Полностью выполнить назначенные файлы на принятой версии. Восстановить по Header и следу обеих сторон Scope, epoch, lane, generation, seq, requestId и operationId. Занятость и остаток считать до отправки и у получателя, включая очередь сообщений. Для проверок через страницы использовать `run/cancellation.mjs`, ключ `Cnn.адрес.режим` для всех C01–15, root и configure, atomic и cooperative. Исключение C14 — собственные режимы no-shared и no-worker. C06 разнести на отдельные ключи с суффиксом .1000 или .10000 и .configuration либо .events. Каждый ряд до 300 с при внешнем пределе 600 с.

```sh
./dev/f-logic --timeout 1800 test:select --file test/e2e/storage/tabs.test.mjs --file test/integration/application/playback.test.mjs --file test/integration/editor/sync.test.mjs --file test/integration/analyzer/workers.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -e ACCEPT_VARIANT=C01.root.atomic -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 600s node --test test/fixtures/acceptance/run/cancellation.mjs
```

### cancellation

| Группа | Порядок и результат |
|---|---|
| C01–02 | Снять до старта, затем отдельно на первом реальном блоке. В первом случае нет обращений. Во втором A прервана внутри операции. Для [P05](../../../docs/v2/testing/performance.md#tst-005) N=65536, порция до 256 элементов или 4 мс, за барьером остаётся минимум десять порций. После записи в общую ячейку до выхода не более одной дополнительной порции. В cooperative считать работу до приёма Cancel и после, после обработки нет нового блока. B завершает все N и даёт N+1. У настоящих операций указать самый длинный участок и остаток |
| C03–04 | Задержать до смены кеша, отдельно после отправки до применения. Сохранить исходный подтверждённый кеш, сравнить следующую работу с чистым расчётом. Проверить обе панели, документ, позицию, диагностическую строку, запуск, хранилище и состояние новой сессии. При удержанном старом чтении Pause принимается до отпускания |
| C05 | Дать 100 замен во время A. На полосу одна активная и одна последняя ожидающая, промежуточные 99 не выполняются. Доходят A и последняя, результат N+2. Вторая полоса работает независимо. После переброса старого сигнала новая работа не отменяется |
| C06–07 | На L100 — 1000 правок, L300 — 10000. Для каждого вида пройти [EO-04–05](../../0036-epic-_-editor/0006-task-_-performance/0100-tests.md) вводом по символу с задержками pending, prepared и подтверждения. Сверить полный текст, префиксы, D, позицию и последнюю помощь. Сменить каретку без изменения D, документ и вид. На долгом Undo начать следующий ввод до нового окна. Текст и фокус остаются у правильной цели, каждая правка учтена один раз |
| C08–10 | Заново открыть тот же UUID при прежнем r. Проверить смену сессии и epoch, закрытие старых портов. Прервать анализ во время настоящей транзакции и шага по обе стороны commit. Вклад, очередная правка и подтверждение носителя учитываются по факту. Потерять пакет, повторить ack, подать base-mismatch и gap. Одна пересылка актуального зеркала от Project либо новый канал после сверки, без повторного apply |

### recovery

- C11. Оборвать EditorWorker и AnalysisWorker раздельно. После первой потери восстановить зеркало, неподтверждённый доступный ввод и один актуальный запрос. Оборвать повторно в том же эпизоде. Один видимый отказ, без бесконечных восстановлений и тяжёлой обработки на странице.
- C12. Потерять ProjectWorker до передачи и после отправки изменения. Прекратить новые подтверждения. Доступный ввод остаётся видимым, риск обозначен. При неизвестном исходе не считать операцию сохранённой. Показать последнюю доказанную базу отдельно от текущего текста.
- C13. Задержать ответ готового EventWorker сверх внешнего лимита, отдельно потерять SimulationWorker. Получить lost, освобождение и запрет автоповтора. Проверить Reset и отказ применения позднего ответа.
- C14–15. Исключить общую память, затем сам Web Worker. В первом случае убедиться в cooperative, во втором — в видимой несовместимости без тяжёлой работы на main. После всех отмен закрыть рабочую область, проверить отсутствие старых подписок, таймеров и доступа. Новое открытие даёт результат чистого запуска.
- Контроль у каждого способа отмены продолжает весь расчёт A, скрыв его прежнюю выдачу. Проверка обязана обнаружить выполнение N и отвергнуть опыт. Второй контроль сохраняет старый порт после закрытия. Доказать обнаружение на новом сеансе. Для штатного повтора снять барьеры и проверить живой ввод и продвижение следующей операции.

## Критерии приёмки

- [ ] C1. channels подтверждает направление, число, принадлежность и завершение запросов во всех обязательных режимах.
- [ ] C2. cancellation доказывает C01–C10, ограниченность работы и точный порядок всех правок. Структурное наблюдение P05 передано в 0006.
- [ ] C3. recovery подтверждает C11–C15, освобождение ресурсов, честный отказ и возможность нового старта.

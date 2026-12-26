---
type: task
status: planned
priority: medium
workflow: STANDARD
checks: loads, scale, stress, failure
files: src, ui, pages, index.html, data/signal-catalog/2.1.24, data/v1-control, .cursor/docs/v2/modules, .cursor/docs/v2/architecture, .cursor/docs/v2/testing, .cursor/docs/v2/compatibility.md, .cursor/docs/v2/publication.md, .cursor/docs/v2/stage-2.md, .cursor/docs/v2/stage-6-review.md, dev/Dockerfile, dev/architecture-import-boundaries.mjs, dev/browser-test-profile.mjs, dev/check-coverage.mjs, dev/commands.mjs, dev/entrypoint.sh, dev/f-logic, dev/package-lock.json, dev/package.json, dev/run-targeted-browser.mjs, dev/runner-acceptance.mjs, dev/runner-browser-env.mjs, dev/runner-cli.mjs, dev/runner-selection.mjs, dev/runner-test-registry.mjs, dev/server.mjs, dev/test-execution-reporter.mjs, dev/test-execution.mjs, dev/test-plan-cli.mjs, dev/test-plan.mjs, dev/test-select.mjs, dev/versions.env, dev/sample, dev/smoke, test
parent: ../0000-acceptance.md
predecessor: ../0006-task-_-performance/0000-performance.md
created: 2026-12-26
updated: 2026-12-26
---

# 0041/0007. Проверить масштабирование и устойчивость

[Условия проверки](../0000-acceptance.md#порядок-проверки) · [Версия](../0001-task-_-inventory/0300-freeze.md) · [Команды](../0001-task-_-inventory/0100-tests.md#выполнение)

## Контракт

На тех же версиях и по [TST-004–006](../../../docs/v2/testing/workloads.md#tst-004) отдельно проверить исходные масштабы L1000 и L5000. Не использовать специальную P06 в роли L1000. Нужны фактические загрузка, работа и закрытие в браузере, с корректным поведением и конечным завершением.

## Проверка

### loads

Варианты `размер.раскладка.схема.адрес.режим.профиль`. Для L1000 и L5000 взять long и split, root и configure, atomic и cooperative, desktop и touch из [0006](../0006-task-_-performance/0000-performance.md#timings). На каждом размере проверить стандартный состав mixed. Отдельно применить разреженную активность sparse, веер fan, обратную связь cycle и замену без событий constant с K=1. Зафиксировать все отличия от mixed, реальные связи и ожидаемые ряды до запуска. Для сопоставимых измерений L300 использовать ту же схему и тот же способ наблюдения.

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -e ACCEPT_VARIANT=L1000.long.mixed.root.atomic.desktop -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 1800s node --test test/fixtures/acceptance/run/stress.mjs
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json -e ACCEPT_VARIANT=L5000.long.mixed.root.atomic.desktop -v "$PWD:/workspace:ro" -w /workspace f-logic-dev:1.56.1 timeout --verbose --kill-after=10s 1800s node --test test/fixtures/acceptance/run/stress.mjs
```

Сверить до и после загрузки 1000/300/100 и 5000/1500/500 устройств, сетей и событий для mixed. Для каждого раздела различить роли и локальные сети. Для группы проверить установившиеся C/D/E=12/8/20, F/H/I=1/1/1, J=3, K=1 или 2 по читаемому тику. В sparse изменяется только K первой группы, все события выполняются. У constant нет событий. Сверить фактическое число вызовов main на каждый успешный шаг, размеры, строки, разделы, сообщения и действительные зависимости. Скопированная группа с неверным портом при прежнем общем числе должна обнаруживаться.

### scale

Для L1000 пройти функциональные ветви матрицы на этом объёме по [рабочим действиям](../0003-task-_-routes/0000-routes.md), включая оба языка, раскрытие вклада, переход, правку, анализ, отмену, сохранение, открытие, шаг, Back и Reset. Сверить ожидаемые версии, ограничение очередей и отсутствие дополнительной проверки всех устройств при локальной причине. Сравнить со строго парным L300 затраты на подготовку, передачу, построение, шаг и применение отдельно, указать абсолютные значения и отношение. При нулевой базе привести абсолютное изменение. Найти и объяснить скачки по наблюдаемым стадиям.

### stress

На L5000 открыть документ, изменить текст, отменить уже начатый расчёт последующим вводом, дождаться актуальной схемы. Проверить точность обоих изменений и живой ввод, отсутствие старой публикации. Выполнить 100 фактически принятых шагов, проверить паузу без продвижения после остановки, откат на одну границу и повтор, затем Reset и закрытие. Сверить правильность вклада и состояния на каждой достигнутой границе с независимым расчётом, новую сессию — с чистым открытием. Проверить отсутствие старых портов, очередей и потери данных.

По три целых попытки на вариант каждого размера без расчёта p95. У L1000 до 120 с на попытку, у L5000 до 300 с. Отдельная команда до 1800 с на вариант, включая подготовку, проверку и завершение. Структурные наблюдения и время фиксировать отдельно. До следующего запуска подтвердить освобождение своих ресурсов. Указать все попытки, последние стадии и наблюдаемое продвижение.

### failure

В отдельной копии остановить продвижение занятой операции, затем отдельно сорвать подтверждение и повредить связь. Отдельно в каждом режиме на одном штатном варианте mixed у каждой нагрузки ключ дополнить .stall, .lost или .link, одна попытка на контроль. Проверить достижение заданного места, конечное завершение с отказом, сохранность последней доказанной базы и доступность нового открытия. Стандартный вход должен завершиться успешно. Внешний таймаут, авария, потеря текста или зависание на штатной схеме — FAIL даже при последующем успешном восстановлении.

## Критерии приёмки

- [ ] C1. loads и scale подтверждают реальные размеры, рост работы по операциям и корректность L1000.
- [ ] C2. stress подтверждает все попытки L5000 до освобождения ресурсов без потери ввода и скрытой замены нагрузки.
- [ ] C3. failure различает контролируемый отказ и нарушение на обязательном входе. Для каждого отказа указана точка возникновения.

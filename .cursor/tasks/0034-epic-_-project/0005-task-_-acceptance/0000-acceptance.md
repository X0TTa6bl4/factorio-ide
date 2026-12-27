---
type: task
status: done
priority: medium
workflow: STANDARD
checks: suite, architecture, registry, full, audit
files: src, dev/architecture-import-boundaries.mjs, test/module/project/document.test.mjs, test/module/project/text.test.mjs, test/contract/project/tree.test.mjs, test/integration/project/worker.test.mjs, test/module/catalog/profile.test.mjs, test/module/catalog/channels.test.mjs, test/contract/catalog/search.test.mjs, test/contract/workers/protocol.test.mjs, test/integration/workers/lifecycle.test.mjs, test/integration/workers/cancellation.test.mjs, test/fixtures/project, test/fixtures/workers, test, dev/f-logic, dev/commands.mjs, dev/runner-cli.mjs, dev/runner-test-registry.mjs, dev/runner-selection.mjs, dev/test-execution.mjs, dev/test-execution-reporter.mjs, dev/package.json, dev/package-lock.json, dev/Dockerfile, dev/versions.env, dev/smoke, ui/index.html, dev/runner-acceptance.mjs, data/signal-catalog/2.1.24, dev/browser-test-profile.mjs, dev/server.mjs, dev/runner-browser-env.mjs, dev/check-coverage.mjs, dev/sample, dev/test-plan.mjs, dev/test-plan-cli.mjs, dev/test-select.mjs, dev/run-targeted-browser.mjs, tools/signal-catalog, tools/factorio-catalog/runtime-probe, data/factorio/2.1.24, data/evidence/constant-combinator-review-2026-11-18, data/evidence/runtime-2.1.24-2026-11-18
parent: ../0000-project.md
predecessor: ../0004-task-_-worker/0000-worker.md
created: 2026-12-26
updated: 2026-12-27
---

# 0034/0005. Проверить модель проекта и доставку изменений

## Контракт

После [0004](../0004-task-_-worker/0000-worker.md) на [общей проверяемой версии](../0000-project.md#версии-и-проверки) предъявить единую цепочку от создания проекта до правки и чтения у владельца и двух разных адресатов. Включить все этапы 0001–0004 и сравнить версии входов каждого ID по context. До начала сверить наличие четырёх новых файлов и реальных потребителей на принимаемой ревизии, в том числе при параллельной работе других эпиков. При изменении версий сначала восстановить приёмку затронутых входов. Здесь не изменять продукт и проверки.

## Критерии приёмки

- [x] C1. K01 и часть P02. Пакеты замен, повтор, границы чтения и стоимость правки подтверждены на точном состоянии. Обычная версия и инструментированная проба дают один результат.
- [x] C2. K02. Все структурные команды сохраняют инварианты и проверены по реальной выдаче, включая копирование, удаление и отказы.
- [x] C3. K11 и C12. Восстановление подтверждённой базы, повторное открытие, отказ кандидата и потеря Worker подтверждены без ложного успеха. Оба режима проверены.
- [x] C4. Фактический граф соответствует границам, запущенные имена совпадают с назначенными. Все пять проверок относятся к одному составу.

## Проверка

| Критерий | Обязательные случаи | Наблюдение при приёмке |
|---|---|---|
| C2, C3 | [PD-00–13](../0001-task-_-document/0100-tests.md#тест-кейсы) | Два профиля, независимые экземпляры, активный проект после отказа. У того же P новая S |
| C1 | [PT-00–12](../0002-task-_-text/0100-tests.md#тест-кейсы) | Промежуточные r и D, текст до и после m, отказ целого пакета и лишняя работа |
| C2, C3 | [PR-00–14](../0003-task-_-tree/0100-tests.md#тест-кейсы) | Имена и индексы на каждом переходе, полная повторная выдача двух незавершённых текстов |
| C1, C2, C3 | [PW-00–13](../0004-task-_-worker/0100-tests.md#тест-кейсы) | Живой Worker, повтор, восстановление, запрет чужой команды и отказ клиента принять запоздалый результат |
| C4 | [PA-01](../0001-task-_-document/0100-tests.md#политика-импортов), [PA-02](../0004-task-_-worker/0100-tests.md#политика-импортов), RUN-F4 | Разрешённые связи и контрольный запрет, независимая сверка состава и фактических событий |

В порядке команд выполнить `suite`, `architecture`, `registry`, `full`. В suite четыре файла Project целиком, 56 статических имён включая четыре контроля, и шесть целых файлов Catalog и Workers, непосредственно связанных с этим входом. В architecture весь файл, включая все проверки уже зарегистрированных модулей и PA-01–02. В registry только точное имя RUN-F4 с реальным малым запуском. В full весь фактический проект, включая интеграции и проверки покрытия. До каждой команды применять [TST-008](../../../docs/v2/testing/acceptance.md#tst-008). Для браузерных вариантов независимо подтвердить production в обычном запуске и с preload полного прогона.

```sh
./dev/f-logic --timeout 1800 test:select --file test/module/project/document.test.mjs --file test/module/project/text.test.mjs --file test/contract/project/tree.test.mjs --file test/integration/project/worker.test.mjs --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs --file test/contract/catalog/search.test.mjs --file test/contract/workers/protocol.test.mjs --file test/integration/workers/lifecycle.test.mjs --file test/integration/workers/cancellation.test.mjs
./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs
./dev/f-logic --timeout 600 test:select --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
./dev/f-logic --timeout 1800 test:full
```

### Ручная проверка audit

1. C1. Сопоставить PT-01, PT-02, PT-06 и PW-05. Подтвердить происхождение «AB» при r=D=7, одно применение m и «AC» при r=D=8. Независимое read выявляет фиктивный успех. Сверить PT-12 и PW-12 по входу, стоимости у владельца и фактической передаче. Подтвердить, что контроль полного прохода меняет показания при сохранённом результате.
2. C2. По PR-02, PR-05, PR-07–09 и PW-09 проверить порядок узлов и обе версии текстов после каждого принятого изменения, затем отдельные отказы с нулевым изменением. По PR-14 сравнить содержимое до и после нового открытия. Указать остаток проверки по [карте переноса](../0000-project.md#границы-интеграции).
3. C3. По PD-04, PW-02–03 и PW-08–13 проследить S, epoch, operationId и каждое отдельное requestId. Выявить искусственно оставленный AB у одного получателя при успехе обоих, подтвердить один snapshot восстановления r9 и следующее AE при r10. При потере Project раздельно показать последнее клиентское подтверждение, реально совершённую правку и оставшийся ввод. Отделить тестовые адресаты, буфер и фактически проверенные порты от проверки Analyzer, Editor, Workspace, UI и Storage.
4. C4. Сопоставить граф с независимым обходом src, доказать запрет неназначенного ребра. Сравнить назначенные имена, варианты, профили и повторы с фактическими завершениями. Контроль с двумя копиями PD-01 вместо PD-01 и PD-02 обязан обнаружить расхождение. Сверить состав c8 и реальное исполнение Worker, перечислить недоступные данные покрытия отдельно по процессам. Не переносить покрытие Node на браузер.

Записать четыре отдельных исхода audit и принятые версии, команды, журналы и все ограничения в `media/0000/` по [формату CLI](../../../scripts/README.md#доказательства). Представить на независимое ревью и архитектурную приёмку по [TST-009](../../../docs/v2/testing/acceptance.md#tst-009).

## Наследуемый контекст

- [0034. Критерии приёмки](../0000-project.md#критерии-приёмки)
- [PRJ-005](../../../docs/v2/modules/project/README.md#prj-005)
- [0034/0001/0100. Политика импортов](../0001-task-_-document/0100-tests.md#политика-импортов)
- [0034/0002/0100. Часть P02 у владельца](../0002-task-_-text/0100-tests.md#часть-p02-у-владельца)
- [0034/0004/0100. Наблюдение доставки](../0004-task-_-worker/0100-tests.md#наблюдение-доставки)
- [0034/0004/0100. Политика импортов](../0004-task-_-worker/0100-tests.md#политика-импортов)
- [TST-007](../../../docs/v2/testing/acceptance.md#tst-007)
- [TST-008](../../../docs/v2/testing/acceptance.md#tst-008)
- [TST-009](../../../docs/v2/testing/acceptance.md#tst-009)
- [0034/0001. Критерии приёмки](../0001-task-_-document/0000-document.md#критерии-приёмки)
- [0034/0002. Критерии приёмки](../0002-task-_-text/0000-text.md#критерии-приёмки)
- [0034/0003. Критерии приёмки](../0003-task-_-tree/0000-tree.md#критерии-приёмки)
- [0034/0004. Критерии приёмки](../0004-task-_-worker/0000-worker.md#критерии-приёмки)
- [0034/0001. Контроль PD-00](../0001-task-_-document/0100-tests.md#до-реализации)
- [0034/0002. Контроль PT-00](../0002-task-_-text/0100-tests.md#до-реализации)
- [0034/0003. Контроль PR-00](../0003-task-_-tree/0100-tests.md#до-реализации)
- [0034/0004. Контроль PW-00](../0004-task-_-worker/0100-tests.md#до-реализации)

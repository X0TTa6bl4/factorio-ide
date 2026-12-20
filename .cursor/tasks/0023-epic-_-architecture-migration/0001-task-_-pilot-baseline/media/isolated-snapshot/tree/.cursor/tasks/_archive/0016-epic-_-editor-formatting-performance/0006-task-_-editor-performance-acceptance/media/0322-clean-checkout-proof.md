# Fix-up 0322 — самодостаточный unit-тест регрессии SHA

Проверяемый коммит: `8c57e2740e6b50432e3a6d61628151e544831195`.

Исторический комплект 0314 (`d90b210e0afa0324bf73fd4ad4e176db8eb7efa5`) и отчёт [0314-final-acceptance.md](./0314-final-acceptance.md) не менялись; регрессия воспроизведена синтетически через `writeBundle`, как в остальных тестах валидатора.

Контроль «чистого checkout»: временно убраны только JSON, на которые ссылался старый тест через [0314-acceptance-manifest.json](./0314-acceptance-manifest.json):

- `dev/artifacts/editor-timing/run-2026-12-10T14-18-03-970Z.json`
- `dev/artifacts/editor-timing/run-2026-12-10T14-18-19-721Z.json`

Команда (из корня репозитория):

```sh
docker run --rm --init --ipc=host --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --test --test-concurrency=1 --test-reporter=spec \
  test/unit/editor/acceptance-bundle-verify.test.mjs
```

## До исправления (HEAD `8c57e27`, без двух JSON)

Целевой тест:

```sh
docker run ... --test-name-pattern="исторический manifest" \
  test/unit/editor/acceptance-bundle-verify.test.mjs
```

| Прогон | pass/fail | exit |
|---|---|---:|
| только «исторический manifest» | 0/1 | **1** |

Сообщение:

```text
AssertionError: The input did not match the regular expression /не совпадает/. Input:

'Error: timing.codeJson: отсутствует файл dev/artifacts/editor-timing/run-2026-12-10T14-18-03-970Z.json'
```

Полный файл при тех же отсутствующих JSON: **23/24**, exit **1** (тот же сбой на историческом тесте).

## После исправления (рабочая копия, без двух JSON)

| Прогон | pass/fail | exit |
|---|---|---:|
| полный `acceptance-bundle-verify.test.mjs` | **24/24** | **0** |

Тест «исторический manifest d90b210 не совпадает с ожиданием ff2425d»:

- положительный контроль: комплект с `d90b210…` во всех `appSha` и `expectedSha` — `verifyAcceptanceBundle` ok;
- регрессия: `expectedSha` = `ff2425d2c4b28c6c5821f09b8296d2c5ff384084`, JSON стенда с `d90b210…` — отказ с `не совпадает`, именем `code.json` и обеими полными SHA.

Повтор контроля с итоговым форматом записей захвата (`recordFile`, `captureId`) — в **0323** после правок валидатора/захвата.
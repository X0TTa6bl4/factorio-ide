# Проверка [0017/0003]

## Команды

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e npm_config_cache=/tmp/npm-cache \
  -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$PWD:/workspace" -w /workspace --ipc=host f-logic-dev:1.56.1 \
  node --test --test-reporter=spec test/browser/section-navigation.test.mjs
```

Результат: 7 тестов, 0 падений (включая «подсветка пути, кнопка меню и подтверждение удаления»).

## Изменения

- `pages/configure/project-tree.js` — диалог удаления без поля имени; заголовок `Удалить «…»`; «Отмена» первая, начальный фокус; «Удалить» с `fl-button--danger`.
- `test/browser/section-navigation.test.mjs` — сценарии подтверждения, Enter на отмене, проверка классов кнопок.
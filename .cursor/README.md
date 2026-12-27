# Агентская структура f logic

Источник: локальный `kmut-ml/.cursor/skills`. Перенос выполнен 2026-11-09; источник не изменён.

Схема сохранена: `.cursor` содержит инструкции и скиллы; `.agents -> .cursor` даёт Codex доступ к тому же набору. Корневой `AGENTS.md` содержит общие правила для Codex, `.cursor/rules` — соответствующие правила Cursor. Скрипты теперь работают только с текущим проектом.

В [очереди](skills/sequential-task-launch/SKILL.md) ведущий чат управляет переходами напрямую. Sol исполняет, другой агент Sol проводит независимое ревью этапа. [CLI задач](scripts/README.md) собирает контекст по ссылкам и проверяет формальные условия закрытия.

Для выбора процедуры используй [карту скиллов](skills/repo-orientation-ru/skills.md). Требования к моделям и раздельным чатам относятся к явно запущенной очереди. Для задач V2 используй [реестр требований](docs/v2/modules/README.md).

## История первоначального переноса — 12 скиллов

| Скилл | Назначение |
|---|---|
| `repo-orientation-ru` | Поиск кода и выбор workflow |
| `workspace-preflight-ru` | Состояние проекта и Git |
| `task-workflow-ru` | Задачи, эпики, баги и fix-up; исходные шаблоны |
| `work-orchestrator-ru` | Выполнение порученной работы |
| `git-commit-ru` | Коммит, ветки, merge, pull и push |
| `ci-failure-fix` | Исправление провалов проверок |
| `thermo-nuclear-code-quality-review` | Исходный скилл структурного ревью |
| `layered-modules-architecture-ru` | Границы модели, движка, языка и UI |
| `module-contract-docs-ru` | Документация модулей и контрактов; исходный шаблон адаптирован |
| `wiki-module-docs-ru` | Wiki-документация; исходный шаблон адаптирован |
| `task-sdd-handoff-ru` | Спецификация и локальный PR/MR-черновик |
| `command-skill-authoring` | Создание и изменение скиллов / правил |

При первоначальном переносе удалили абсолютные пути и сервисные профили исходного проекта. Отдельный Git-корень для `.cursor` не создавали. Режимы вызова исходных скиллов сохранены: для процедур с `disable-model-invocation: true` ограничение перенесено в `agents/openai.yaml` как `allow_implicit_invocation: false`; остальные доступны для автоматического выбора. Неподдержанный общий YAML-флаг удалён.

## Исключено — 7 скиллов

- `cliback-workerman-ru`, `kmut-zond-workerman-ru`, `pumpr-scenario-report` — конкретные сервисы другого workspace.
- `docker-testing-workflow-ru`, `docker-phpstan-workflow-ru` — PHPUnit/PHPStan через корпоративный Docker lab.
- `webback-endpoint-workflow-ru`, `swagger-docblock-l5-ru` — Laravel endpoints и PHP docblocks.

Для согласованного направления HTML/CSS/JS эти процедуры не нужны. При появлении соответствующего стека их можно перенести отдельно.

Не перенесены реальные задачи и счётчик источника, `.git`, MCP-конфигурация, аналитика, секреты, продуктовые symlink и пользовательские данные. Стек не устанавливался, приложение не создавалось.

Карта выбора workflow: [skills/repo-orientation-ru/skills.md](skills/repo-orientation-ru/skills.md).

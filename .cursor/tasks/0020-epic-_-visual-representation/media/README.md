# Воспроизведение эскиза

Из корня репозитория в существующем образе разработки f-logic-dev:1.56.1. Если образ ещё не собран, запустить `./dev/f-logic build`.

```sh
docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -v "$PWD:/workspace:ro" -w /workspace --entrypoint sh \
  f-logic-dev:1.56.1 -c '
    cd .cursor/tasks/0020-epic-_-visual-representation/media
    node draw.mjs scheme.json /tmp/visual-selected.svg
    node --input-type=module -e '"'"'
      import { readFileSync, writeFileSync } from "node:fs";
      const scheme = JSON.parse(readFileSync("scheme.json", "utf8"));
      scheme.selected = null;
      writeFileSync("/tmp/visual-default.json", JSON.stringify(scheme));
    '"'"'
    node draw.mjs /tmp/visual-default.json /tmp/visual-default.svg
    cmp /tmp/visual-selected.svg /workspace/ui/assets/visual-representation-selected.svg
    cmp /tmp/visual-default.svg /workspace/ui/assets/visual-representation-default.svg
  '
```

[Состояние без выделения](../../../../ui/assets/visual-representation-default.svg) · [Выбран сравнивающий](../../../../ui/assets/visual-representation-selected.svg). Для смены выбора в JSON указать ID другого комбинатора в selected. Для обычного состояния задать null. Скрипт использует только Node.js и формирует SVG из заранее заданной геометрии.

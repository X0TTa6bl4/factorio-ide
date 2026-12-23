# RUN-F7–F9 после реализации 0404

Журнал: [runner-f7-f9-implementation.log](./runner-f7-f9-implementation.log).

| ID | Исход | Наблюдение |
|---|---|---|
| RUN-F7 | GREEN | absent-e2e: exit 0, ENOENT=false; empty-e2e: exit 0; U `test/unit/run-f7-anchor.test.mjs` / «RUN-F7 — якорный unit-контроль» pass×1 в обоих случаях |
| RUN-F8 | GREEN | U+E pass×1; nested `test/e2e/panel/first-e2e.test.mjs`; intentional fail + marker; loss сверка именует отсутствующий E |
| RUN-F9 | GREEN | e2e-файл: exit ≠0, «ENOTDIR (not a directory)» + `test/e2e`; missing `test/unit`: exit ≠0; empty-required: exit 1 без U; контроль empty optional e2e: exit 0 с U |
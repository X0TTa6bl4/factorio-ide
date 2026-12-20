# 0200 TESTS — карта ID → тест

| ID | Файл | Имя теста | Наблюдаемое свойство |
|---|---|---|---|
| UI-02.01 | `test/ui-component/network-widget.test.mjs` | `UI-02.01 — overview: one-value patch и свежий снимок…` | Patch `one-value` и повторный снимок v2: живые узлы соседей, scrollTop, раскрытия, фокус вклада |
| UI-02.02 | тот же | `UI-02.02 — add-remove: удаление активного вклада…` | Patch снятия вклада и соседа: фокус на disclosure, свёрнутая глобальная группа сохранена |
| UI-03.01 | тот же | `UI-03.01 — v2: ignored / needs-snapshot без мутаций…` | Дубликат v2, пропуск базы, чужой patch и чужой снимок: статусы ignored/needs-snapshot, MutationObserver пуст, callbacks пусты |
| UI-03.02 | тот же | `UI-03.02 — invalid без мутаций, затем applied…` | invalid без DOM; setData v3 applied; ровно одно `onNavigate` после клика |
| UI-07.01 | тот же | `UI-07.01 — v10→12: поздний снимок ignored, CT-05 invalid…` | Цепочка patch 10→12; stale v10 ignored; пакеты CT-05 invalid без мутаций; значение и узлы v12 |
| UI-07.02 | тот же | `UI-07.02 — подтверждённая next-session сбрасывает…` | `confirmedSession` + `initialLayout`: сброс фильтра и раскрытий строк, группы по настройке, без callbacks |
| (регрессия) | тот же | UI-01.01 … UI-01.03 | Как [tests-id-map-0100.md](./tests-id-map-0100.md) |
| (oracle) | `test/fixtures/network-widget/patch-oracle.mjs` | сценарии patch/setData | Ожидания отдельно от алгоритма виджета |
# TESTS 0100 — ID → тест

| ID | Файл | Имя теста | Что фиксирует |
|---|---|---|---|
| VM-01.01 | `test/viewmodel/network-viewmodel.test.mjs` | `VM-01.01 — плоский проект: активный B, затем C…` | Oracle+`buildNetworkPanelSnapshot`: локальные `green_1` разделов B/C не смешиваются; global `red_1` один; порядок групп |
| VM-01.02 | тот же | `VM-01.02 — crude-oil по типу/качеству…` | `filterTerms` entity/fluid `crude-oil`; mux **in** на global `red_1`, **out** на local `green_1`; подпись mux→mixer (`scenarios`: sync `scheme`+`s2`) |
| VM-02.01 | тот же | `VM-02.01 — zero-total, пустая сеть и канал без показания…` | Итог `0` с `+1`/`−1`; пустой список сигналов; `none` до шага — топология без значений (не `0`) |
| VM-02.02 | тот же | `VM-02.02 — current→stale и none…` | `tick: null`; сети в топологии; сигналов/вкладов нет при `stale`/`none` |
| Реестр | тот же | `реестр 0002 — network-viewmodel…` | Область `network-panel` в `dev/runner-test-registry.mjs` |
| RED-контроль | тот же | `контроль TESTS — заглушка…` | `NETWORK_PRESENTATION_STUB_MARKER` до IMPLEMENTATION |
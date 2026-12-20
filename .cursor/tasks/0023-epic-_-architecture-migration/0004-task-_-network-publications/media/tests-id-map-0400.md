# 0400 — карта ID → тест

| ID | Файл | Имя теста |
|---|---|---|
| PUB-01.01 | `test/module/publications.test.mjs` | PUB-01.01 — один реальный тик с +12,+3,−5 и читателем: 4 подключения, 3 вклада, 10 |
| PUB-01.02 | `test/module/publications.test.mjs` | PUB-01.02 — отключить +12 и пересобрать план, тот же тик: −2 и без src12 |
| PUB-02.01 | `test/module/publications.test.mjs` | PUB-02.01 — ноль с вкладами, пустая сеть и переполнение int32 |
| PUB-02.02 | `test/module/publications.test.mjs` | PUB-02.02 — back, reset, abandon и новый запуск на фиксированной истории |
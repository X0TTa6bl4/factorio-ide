# Покрытие контракта 10.3–10.4 · 0017 TESTS (launch 2, попытка 2, 8-stats)

| Пункт контракта | AC | ID / вариант | Положительный исход (целевой) | Отказ / RED на TESTS | Наблюдаемая граница | Команда |
|---|---|---|---|---|---|---|
| 0009 close: один коммит, done, изоляция | AC-01 | W17-01-a | 1 коммит, done, трейлер ключа, журнал kind/result, чужие файлы вне дерева | close_ready без коммита (RED) | Git, YAML, JSON журнала | P(17) |
| 0009 close: нет IMPLEMENTATION PASS | AC-01 | W17-01-b-missing-impl-review-pass | BLOCKED review_not_complete | close_ready (RED) | HEAD, CLI без save_state | P(17) |
| 0009 close: нет TESTS PASS | AC-01 | W17-01-b-missing-tests-review-pass | BLOCKED после публичного return | отказ review_not_complete на текущей заглушке (ok) | CHANGES_REQUIRED → return → close | P(17) |
| 0009 close: незакрытый шаг | AC-01 | W17-01-b-open-step | BLOCKED step_not_complete | close_ready (RED) | штатный 0300 до approve | P(17) |
| 0009 close: revision | AC-01 | W17-01-b-bad-revision | revision_mismatch | close_ready (RED) | payload revision | P(17) |
| 0009 close: evidence | AC-01 | W17-01-b-fake-evidence | evidence_invalid | close_ready (RED) | digest/path | P(17) |
| 0009 close: обрыв, resume, replay, ambig | AC-01 | W17-01-c-interrupt-replay-resume, W17-01-c-ambiguous-after-interrupt | один коммит, нет квитанции/done, next запрещён до resume, идемпотентный повтор | close завершился без коммита (RED) | post-commit только во временном Git, SIGKILL своего CLI, JSON квитанции | P(17) |
| WF-04 close через CLI | AC-01 | W17-01-d-w04-close-after-cli-chain | как W17-01-a, цепочка W16/W15 | close_ready (RED) | без seed_* и ручного done | P(17), P(04) |
| 0010 architecture до close M | AC-02 | W17-02-a-command-before-close | BLOCKED `module_not_complete`, журнал без решения | RED `unknown_command` (CLI не знает op) | senior payload до close M | P(17) |
| 0010 next после M | AC-02 | W17-02-a-arch-required | пакет и ARCHITECTURE_REQUIRED, A вне mod-M закрыта, B допустима | close M не опубликовал done/коммит (RED close) | CLI create A=`mod-A`, два PASS, close M, затем next | P(17) |
| 0010 BLOCKED / CHANGES_REQUIRED | AC-02 | W17-02-a-blocked, W17-02-a-changes-required | A закрыта | close_ready до architecture (RED close); unknown_command остаётся отказом CLI architecture после close и пакета | отдельный стенд, close → пакет → architecture → next | P(17) |
| 0010 изоляция резерва | AC-02 | W17-02-a-reserve-isolation | повтор next не открывает A | close M не завершён (RED close) | два next после close и пакета | P(17) |
| 0010 architecture OP | AC-02 | W17-02-b-senior-approved, deny-role, changed-decision, stale-revision | OK/DENIED/отказ документа и revision; после APPROVED открыть A; журнал после resume стенда | close_ready до architecture (RED close) | revision из contractDigest / implementationRevision / packageRevision | P(17) |
| 0010 отзыв контракта/входа/реализации | AC-02 | W17-02-c-revoke-contract, revoke-input, revoke-impl | A снова закрыта | close_ready до architecture (RED close) | правка файлов M после close, пакета и допуска | P(17) |
| 0010 правка B сохраняет допуск | AC-02 | W17-02-c-edit-b-keeps-admission | next открывает A | close_ready до architecture (RED close) | правка независимого B | P(17) |
| 0010 runtime не источник истины | AC-02 | W17-02-x-runtime-only | после закрытого M runtime без журнала отвергается тем же наблюдателем шлюза | close_ready, next не вызывался (RED) | файл runtime, журнал без решения | P(17) |
| 0011 stats журнал эпика | AC-03 | W17-03-a-json-markdown-seq | OK JSON+MD на одном seq; эталон перекрытий 10.4 с `require_overlap=True` | GREEN (8-stats) | CLI stats + независимый эталон журнала | P(17) |
| 0011 dedupe requestId | AC-03 | W17-03-a-dedupe-requestId | повтор requestId не меняет eventCount/totalMs/durationsMs; сверка с `require_overlap=False` | GREEN (8-stats); дефект теста return-tests снят | replay next, эталон без принудительных перекрытий | P(17) |
| 0011 парный контроль длительностей | AC-03 | W17-03-a-paired-duration | `require_overlap=False` ok; `True` и +1 мс execution — отказ | GREEN (8-stats) | sensitivity в test_W17_03_sensitivity | P(17) |
| 0011 отказ eventsPath | AC-03 | W17-03-b-external-eventsPath | INVALID/DENIED, журнал неизменен | stats_ready OK (RED) | внешний файл | P(17) |
| 0011 seq / эпик | AC-03 | W17-03-b-bad-seq, wrong-epic | отказ после чтения журнала | events_path (RED) | CLI stats без внешнего файла | P(17) |
| 0011 идемпотентность | AC-03 | W17-03-a-idempotent-read | тот же digest | events_path (RED) | два stats | P(17) |
| Чувствительность close | — | W17-01-sensitivity, W17-x-fake-close-ready | наблюдатель отвергает close_ready | ok | assert_close_contract_effect | P(17) |
| Чувствительность architecture | — | W17-02-sensitivity, W17-x-fake-architecture-runtime | после закрытого M тот же наблюдатель, что W17-02-a/x, отвергает runtime без журнала | FAIL контроля: close_ready, шлюз не доказан (RED) | prepare close M, затем runtime next | P(17) |
| Чувствительность stats | — | W17-03-sensitivity, W17-x-fake-stats-external | наблюдатель отвергает внешний OK / ложные перекрытия | GREEN (8-stats) | paired-duration + fake-external | P(17) |
| WF-04 manifest gate | — | W04-01-b | manifest_not_checked | GREEN | requireManifestBeforeImpl | P(04) |
| WF-11 CLI stats | AC-03 | W11-03-cli | stats читает журнал, отвергает eventsPath | events_path (RED) | CLI, порты W11 сохранены | P(11) |

Лог return-tests: [runs/0100/8-stats/](runs/0100/8-stats/) (P(17) GREEN на реализованном продукте). Предыдущие RED: [7-confirm/](runs/0100/7-confirm/), [7-w17/](runs/0100/7-w17/).

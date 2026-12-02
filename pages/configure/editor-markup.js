/** Разметка редактора. Оба адреса подставляют свои относительные ссылки и не копируют каркас. */

export function editorEntryLinks(pathname) {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const configure = /\/pages\/configure(?:\/index\.html)?\/?$/.test(path);
  if (configure) return { home: "../../index.html", docs: "../docs/index.html" };
  return { home: "./index.html", docs: "./pages/docs/index.html" };
}

const LINKS = new Set([
  "../../index.html",
  "../docs/index.html",
  "./index.html",
  "./pages/docs/index.html",
]);

export function editorMarkup({ home, docs }) {
  if (!LINKS.has(home) || !LINKS.has(docs)) throw new Error("Неизвестная ссылка редактора");
  return `
<a class="fl-skip" href="#main">Перейти к содержимому</a>
  <header class="fl-topbar">
    <a class="fl-brand" href="${home}"><span class="fl-brand__mark" aria-hidden="true">ƒ.</span>f logic</a>
    <h1 class="fl-sr">Редактор</h1>
    <details class="fl-menu fl-topbar__menu" data-topbar-menu data-topbar-owner>
      <summary role="button" aria-label="Меню"><span class="fl-button fl-button--icon" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></span><span class="fl-sr">Меню</span></summary>
      <div class="fl-menu__items">
        <a href="${docs}">Документация</a>
        <button type="button" data-clear-project>Очистить проект</button>
      </div>
    </details>
  </header>
  <main class="fl-screen" id="main">
    <section class="fl-screen__tools" aria-label="Управление симуляцией">
      <div class="fl-toolbar fl-compact-toolbar" id="toolbar" data-playback="paused">
        <div class="fl-toolbar__actions">
          <button class="fl-button fl-button--icon" type="button" id="back" aria-label="Шаг назад" title="Шаг назад">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m19 5-10 7 10 7ZM5 5v14"/></svg>
          </button>
          <button class="fl-button fl-button--icon fl-button--primary" type="button" id="play" aria-pressed="false" aria-label="Запустить" title="Запустить">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m8 5 11 7-11 7Z"/></svg>
          </button>
          <button class="fl-button fl-button--icon" type="button" id="step" aria-label="Шаг" title="Шаг">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 5 10 7-10 7ZM19 5v14"/></svg>
          </button>
        </div>
        <div class="fl-compact-toolbar__tail">
          <span class="fl-sr" id="speed-label">Скорость</span>
          <div class="fl-selectbox fl-selectbox--compact" id="speed" data-select data-label-id="speed-label" data-menu-title="Скорость" data-menu-width="144" data-value="1" data-options="1:1 тик/с|2:2 тик/с|4:4 тик/с|10:10 тик/с" data-value-only></div>
          <button class="fl-button fl-button--icon" type="button" id="reset" aria-label="Сброс" title="Сброс">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 0 5M4 4v6h6"/></svg>
          </button>
          <span class="fl-sr" id="tick-name">Текущий тик</span>
          <output class="fl-compact-tick" id="tick-value" aria-labelledby="tick-name tick-value" data-current="false">—</output>
        </div>
        <span class="fl-sr" id="playback-status" role="status">Приостановлено</span>
      </div>
      <p class="fl-screen__pending" data-run-pending hidden>Есть изменения для следующего запуска</p>
    </section>

    <div class="fl-screen__stage">
      <div class="fl-project-frame">
      <aside id="project-tree" class="fl-project-tree" aria-label="Дерево проекта" data-open="false">
        <div class="fl-project-tree__head">
          <h2 class="fl-project-tree__title">Дерево проекта</h2>
          <button class="fl-button fl-button--icon fl-project-tree__close" type="button" data-tree-close aria-label="Закрыть дерево">×</button>
        </div>
        <div class="fl-project-tree__tools">
          <button class="fl-button fl-button--icon" type="button" data-tree-root="section" aria-label="Новый раздел" title="Новый раздел"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3.5h7.5L18.5 8.5V20.5H6Z"/><path d="M13.5 3.5V8.5h5"/><path d="M12 11.5v6M9 14.5h6"/></svg></button>
          <button class="fl-button fl-button--icon" type="button" data-tree-root="folder" aria-label="Новая папка" title="Новая папка"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3.5 7.5h5.2l1.8 2H20.5v9H3.5Z"/><path d="M12 11.5v5M9.5 14h5"/></svg></button>
          <button class="fl-button fl-button--icon" type="button" data-tree-collapse aria-label="Свернуть всё" title="Свернуть всё"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 11 12 6l5 5"/><path d="M7 17 12 12l5 5"/></svg></button>
        </div>
        <div class="fl-project-tree__body" data-tree-body tabindex="-1"></div>
      </aside>
      <section class="fl-panel fl-workbench" data-workbench aria-label="Рабочая область редактора">
        <div class="fl-editor-stage">
          <section class="fl-panel" id="code-panel" aria-labelledby="document-title">
            <div class="fl-section-bar">
              <p class="fl-section-title" id="section-title"><svg class="fl-tree-globe" data-section-globe hidden aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.4 2.6 2.4 13.4 0 16M12 4c-2.4 2.6-2.4 13.4 0 16"/></svg><span data-section-name></span><span data-section-kind hidden>Глобальный раздел</span></p>
              <details class="fl-menu fl-menu--static fl-section-menu" data-section-menu>
                <summary role="button" aria-label="Действия раздела"><span class="fl-button fl-button--icon" aria-hidden="true">⋯</span><span class="fl-sr">Действия раздела</span></summary>
                <div class="fl-menu__items">
                  <button type="button" data-section-retype>Изменить тип…</button>
                </div>
              </details>
            </div>
            <div class="fl-panel__head">
              <div class="fl-work-views">
                <div role="group" aria-label="Рабочие панели">
                  <button class="fl-button fl-button--quiet" type="button" data-work-view="code" aria-expanded="true" aria-controls="scheme-view" aria-label="Код" title="Код"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 7-5 5 5 5M15 7l5 5-5 5"/></svg><span class="fl-sr">Код</span></button>
                  <button class="fl-button fl-button--quiet" type="button" data-work-view="networks" aria-expanded="true" aria-controls="networks-column" aria-label="Сети" title="Сети"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="6" cy="7" r="2.25"/><circle cx="18" cy="7" r="2.25"/><circle cx="12" cy="17" r="2.25"/><path d="M8.1 8.3 10.6 14.9M15.9 8.3 13.4 14.9M8.3 7h7.4"/></svg><span class="fl-sr">Сети</span></button>
                  <button class="fl-button fl-button--quiet" type="button" data-work-view="events" aria-expanded="false" aria-controls="events-view" aria-label="События" title="События"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M13 3 6 13h6l-2 8 8-12h-6l1-6Z"/></svg><span class="fl-sr">События</span></button>
                </div>
              </div>
              <div class="fl-work-edit" role="group" aria-label="Редактирование кода">
                <button class="fl-button fl-button--icon fl-project-tree-open" type="button" data-tree-open aria-label="Дерево" title="Дерево"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4v16M5 7h5M5 12h5M5 17h5M10 7h9M10 12h9M10 17h9"/></svg><span class="fl-sr">Дерево</span></button>
                <span class="fl-tip" data-tooltip>
                  <button class="fl-button fl-button--icon" type="button" id="format" aria-label="Форматировать код" aria-describedby="format-tip"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h13"/></svg></button>
                  <span class="fl-tooltip" id="format-tip" role="tooltip">Форматировать код · Ctrl+Alt+L</span>
                </span>
                <span class="fl-tip" data-tooltip>
                  <button class="fl-button fl-button--icon" type="button" id="undo" aria-label="Отменить правку" aria-describedby="undo-tip" disabled><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8.5 7.5 4 12l4.5 4.5"/><path d="M4 12h9c3.5 0 6 2.2 6 5.2S16.5 22 13 22H10"/></svg></button>
                  <span class="fl-tooltip" id="undo-tip" role="tooltip">Отменить правку · Ctrl+Z</span>
                </span>
                <span class="fl-tip" data-tooltip>
                  <button class="fl-button fl-button--icon" type="button" id="redo" aria-label="Повторить правку" aria-describedby="redo-tip" disabled><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15.5 7.5 4.5 4.5-4.5 4.5"/><path d="M20 12h-9c-3.5 0-6 2.2-6 5.2S7.5 22 11 22h3"/></svg></button>
                  <span class="fl-tooltip" id="redo-tip" role="tooltip">Повторить правку · Ctrl+Y</span>
                </span>
              </div>
            </div>
            <div id="overview-view" class="fl-work-body fl-overview" hidden>
              <div class="fl-overview__list">
                <label class="fl-field">Провода раздела
                  <input class="fl-input" id="overview-filter" type="search" autocomplete="off" spellcheck="false" placeholder="Найти провод…">
                </label>
                <div class="fl-overview__wires" id="overview-wires" role="listbox" aria-label="Провода раздела" tabindex="0"></div>
                <div class="fl-overview__empty" id="overview-empty" hidden>
                  <p>Подключите провод к блоку этого раздела</p>
                  <div class="fl-row">
                    <button class="fl-button" type="button" data-overview-open="code">Код</button>
                    <button class="fl-button" type="button" data-overview-open="events">События</button>
                  </div>
                </div>
              </div>
              <div class="fl-overview__detail" id="overview-detail" hidden>
                <div class="fl-overview__detail-head">
                  <h2 class="fl-overview__name" id="overview-name"></h2>
                  <button class="fl-button" type="button" data-overview-close>Закрыть</button>
                </div>
                <p class="fl-field__hint" id="overview-scope"></p>
                <h3 class="fl-overview__heading">Где используется</h3>
                <div class="fl-overview__uses" id="overview-uses"></div>
                <h3 class="fl-overview__heading">Область видимости</h3>
                <p id="overview-owners"></p>
              </div>
            </div>
            <div id="scheme-view" class="fl-work-body">
              <h2 id="document-title" class="fl-sr">Код</h2>
              <label class="fl-sr" for="document">Текст конфигурации схемы</label>
              <div class="fl-editor">
                <div class="fl-editor__gutter" id="gutter" aria-hidden="true">01</div>
                <textarea id="document" class="fl-textarea" wrap="off" spellcheck="false" autocomplete="off"></textarea>
              </div>
              <div class="fl-editor__status" id="editor-status" data-kind="ok" hidden>
                <div class="fl-diagnostic" id="document-diagnostic" data-count="0" data-open="false">
                  <p id="document-state" class="fl-editor__status-text fl-diagnostic__ok" data-status-ok>Код проверен</p>
                  <button class="fl-diagnostic__trigger" type="button" id="status-list" hidden aria-expanded="false" aria-controls="diagnostics" aria-label="Замечания">
                    <span class="fl-diagnostic__badge" aria-hidden="true"><svg class="fl-diagnostic__triangle" viewBox="0 0 24 24"><path d="m12 3 10 18H2Z"/></svg><span class="fl-diagnostic__count" id="status-count">0</span></span>
                    <span class="fl-diagnostic__text fl-editor__status-text" data-status-line></span>
                  </button>
                  <div id="diagnostics" class="fl-editor__diagnostics fl-diagnostic__panel" hidden>
                    <div class="fl-diagnostic__panel-inner" id="diagnostics-list"></div>
                  </div>
                </div>
              </div>
              <div id="document-live" class="fl-sr" aria-live="polite" aria-atomic="true"></div>
            </div>
            <div id="events-view" class="fl-work-body" role="region" aria-label="Событийный сценарий" hidden>
              <div class="fl-event-empty" data-event-empty hidden>
                <p>В схеме нет событийных блоков</p>
                <button class="fl-button fl-button--primary" type="button" data-event-add>Добавить в схему</button>
              </div>
              <div class="fl-event-work" data-event-work data-event-layout="stack">
                <div class="fl-event-main">
                  <div class="fl-event-codehead" data-event-codehead>
                    <div id="event-block" class="fl-selectbox fl-event-block-select" data-select data-event-block data-label="Событийный блок" data-placeholder="Блок"></div>
                    <div class="fl-event-codehead__actions" data-event-actions>
                      <button class="fl-button" type="button" data-event-edit-bindings data-event-action="bindings">Подключения</button>
                      <button class="fl-button" type="button" data-event-example data-event-action="example">Пример</button>
                    </div>
                    <details class="fl-menu" data-event-commands>
                      <summary role="button" aria-label="Ещё"><span class="fl-button fl-button--icon" aria-hidden="true">⋯</span><span class="fl-sr">Ещё</span></summary>
                      <div class="fl-menu__items">
                        <div data-event-menu-overflow></div>
                        <button type="button" data-event-open-settings>Настройки блока</button>
                        <button type="button" data-event-open-debug>Отладка</button>
                        <a data-event-help href="${docs}#event-editor">Справка</a>
                      </div>
                    </details>
                  </div>
                  <div class="fl-editor">
                    <div class="fl-editor__gutter" id="event-gutter" data-event-gutter aria-hidden="true">01</div>
                    <label class="fl-sr" for="event-source">JavaScript сценария, класс extends EventCombinator</label>
                    <textarea id="event-source" data-event-source class="fl-textarea" wrap="off" spellcheck="false" autocomplete="off"></textarea>
                  </div>
                  <div class="fl-editor__status" id="event-editor-status" data-event-editor-status data-kind="ok" hidden>
                    <div class="fl-diagnostic" data-event-diagnostic-root data-count="0" data-open="false">
                      <p id="event-edit-status" data-event-edit-status class="fl-editor__status-text fl-diagnostic__ok" data-status-ok>Код проверен</p>
                      <button class="fl-diagnostic__trigger" type="button" id="event-diagnostic-toggle" data-event-diagnostic-toggle hidden aria-expanded="false" aria-controls="event-diagnostic" aria-label="Замечания">
                        <span class="fl-event-diagnostic__badge" aria-hidden="true"><svg class="fl-diagnostic__triangle" viewBox="0 0 24 24"><path d="m12 3 10 18H2Z"/></svg><span class="fl-diagnostic__count" data-event-diagnostic-count>0</span></span>
                        <span class="fl-diagnostic__text fl-editor__status-text" data-event-status-line>Ошибки · 0</span>
                      </button>
                      <div id="event-diagnostic" data-event-diagnostic class="fl-editor__diagnostics fl-diagnostic__panel" hidden>
                        <div class="fl-diagnostic__panel-inner" data-event-diagnostic-list></div>
                      </div>
                    </div>
                  </div>
                </div>
                <aside class="fl-event-side" aria-label="Сводка подключений">
                  <div class="fl-event-wires__body" data-event-wire-summary></div>
                </aside>
              </div>
            </div>
          </section>
          <aside class="fl-editor-inspector" id="networks-column" aria-label="Сети и настройки">
            <section class="fl-panel" id="signal-panel" data-run="none" data-source="scheme" aria-labelledby="signals-title">
              <div class="fl-panel__head"><h2 id="signals-title">Сети</h2></div>
              <div class="fl-panel__body fl-stack">
                <label class="fl-field">Фильтр
                  <input class="fl-input" id="signal-filter" type="text" autocomplete="off" spellcheck="false" placeholder="Сеть или сигнал">
                </label>
                <p class="fl-field__hint" id="stale-note" hidden></p>
                <div class="fl-row fl-event-choice-row" role="group" aria-label="Состав сетей" data-signal-mode-switch hidden>
                  <button class="fl-button" type="button" data-signal-mode="section" aria-pressed="true">Сети раздела</button>
                  <button class="fl-button" type="button" data-signal-mode="bindings" aria-pressed="false">Подключения блока</button>
                </div>
                <div class="fl-table-wrap" data-event-bindings-view hidden>
                  <p class="fl-field__hint" data-event-signal-note>Запустите схему, чтобы увидеть сигналы</p>
                  <table class="fl-table">
                    <caption class="fl-sr">Сеть, сигнал и значение подключённого блока</caption>
                    <thead><tr><th scope="col">Сеть</th><th scope="col">Сигнал</th><th scope="col">Значение</th></tr></thead>
                    <tbody class="fl-event-signals" data-event-signals></tbody>
                  </table>
                </div>
                <div class="fl-table-wrap fl-signal-scroll" id="signal-scroll" tabindex="0" role="region" aria-label="Сигналы сетей" data-split="false">
                  <div id="live-signals" class="fl-signal-split">
                    <div class="fl-signal-band" data-signal-band="global" data-open="true">
                      <button class="fl-signal-band__toggle" type="button" id="signal-group-global" data-signal-group="global" data-network-group="global" aria-expanded="true" aria-controls="signal-band-global">
                        <svg class="fl-tree-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>
                        <span>Глобальные сети</span>
                      </button>
                      <div class="fl-signal-band__scroll" id="signal-band-global" tabindex="0" role="region" aria-labelledby="signal-group-global">
                        <table class="fl-table">
                          <caption class="fl-sr">Глобальные сети: имя, сигнал и значение</caption>
                          <thead><tr><th scope="col">Сеть</th><th scope="col">Сигнал</th><th scope="col">Значение</th></tr></thead>
                          <tbody data-signal-body="global"></tbody>
                        </table>
                      </div>
                    </div>
                    <div class="fl-signal-band" data-signal-band="local" data-open="true">
                      <button class="fl-signal-band__toggle" type="button" id="signal-group-local" data-signal-group="local" data-network-group="local" aria-expanded="true" aria-controls="signal-band-local">
                        <svg class="fl-tree-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>
                        <span>Сети раздела</span>
                      </button>
                      <div class="fl-signal-band__scroll" id="signal-band-local" tabindex="0" role="region" aria-labelledby="signal-group-local">
                        <table class="fl-table">
                          <caption class="fl-sr">Сети раздела: имя, сигнал и значение</caption>
                          <thead><tr><th scope="col">Сеть</th><th scope="col">Сигнал</th><th scope="col">Значение</th></tr></thead>
                          <tbody data-signal-body="local"></tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </section>
      </div>
    </div>
  </main>
  <dialog class="fl-dialog fl-event-sheet" id="event-bindings-dialog" data-event-sheet="bindings" aria-labelledby="event-bindings-title">
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="event-bindings-title">Подключения</h2>
        <button class="fl-button" type="submit" value="cancel">Закрыть</button>
      </div>
      <div class="fl-event-sheet__tools">
        <label class="fl-field">Найти провод
          <input class="fl-input fl-mono" data-event-wire-search type="search" autocomplete="off" spellcheck="false">
        </label>
        <div class="fl-row" data-event-wire-create></div>
        <div class="fl-row fl-event-choice-row" role="group" aria-label="Направление">
          <button class="fl-button" type="button" data-event-direction="in" aria-pressed="true">Читает из</button>
          <button class="fl-button" type="button" data-event-direction="out" aria-pressed="false">Пишет в</button>
        </div>
      </div>
      <div class="fl-event-sheet__body" data-event-wire-list></div>
      <div class="fl-event-sheet__foot" data-event-wire-missing hidden>
        <p>Добавьте провод в схему</p>
        <button class="fl-button" type="button" data-event-open-scheme>Открыть схему</button>
      </div>
    </form>
  </dialog>
  <dialog class="fl-dialog fl-event-sheet" id="event-example-dialog" data-event-sheet="example" aria-labelledby="event-example-title">
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="event-example-title">Импульс на тике 15</h2>
        <button class="fl-button" type="submit" value="cancel">Закрыть</button>
      </div>
      <div class="fl-event-sheet__body fl-stack">
        <div class="fl-field">
          <span id="event-example-template-label">Шаблон</span>
          <div id="event-example-template" class="fl-selectbox" data-select data-event-example-template data-label-id="event-example-template-label" data-value="pulse" data-options="pulse:Импульс на тике 15|edge:B после появления C|delay:C через пять тиков после T"></div>
        </div>
        <p class="fl-field__hint" data-event-example-hint>Проверка nextTick === 15 публикует импульс на границе 15. На 14 сигнала нет, на 15 signal-A = 1, на 16 импульс снят.</p>
        <div class="fl-field" data-event-example-pick>
          <span id="event-example-output-label">Выход</span>
          <div id="event-example-output" class="fl-selectbox" data-select data-event-example-output data-label-id="event-example-output-label" data-placeholder="Выход"></div>
        </div>
        <p data-event-example-empty hidden>Подключите выходной провод</p>
        <pre class="fl-code" data-event-example-code tabindex="0"></pre>
        <div class="fl-row">
          <button class="fl-button fl-button--primary" type="button" data-event-insert-example>Вставить пример</button>
          <button class="fl-button" type="button" data-event-example-bindings hidden>Подключения</button>
        </div>
      </div>
    </form>
  </dialog>
  <dialog class="fl-dialog fl-event-sheet" id="event-settings" data-event-settings aria-labelledby="event-settings-title">
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="event-settings-title">Настройки блока</h2>
        <button class="fl-button" type="submit" value="cancel">Закрыть</button>
      </div>
      <div class="fl-event-sheet__body fl-stack">
        <label class="fl-check"><input id="event-every-tick" data-event-every type="checkbox" checked>Выполнять каждый тик</label>
        <p class="fl-field__hint">main вызывается на каждой границе, пока включено.</p>
        <label class="fl-check"><input id="event-input-changed" data-event-changed type="checkbox">Выполнять при изменении входов</label>
        <p class="fl-field__hint">main вызывается, когда меняется сигнал на проводе из «Читает из».</p>
        <label class="fl-field">Начальное состояние (JSON)
          <textarea id="event-state-json" data-event-state class="fl-textarea fl-textarea--compact" spellcheck="false">{}</textarea>
          <span class="fl-field__hint" data-event-state-error hidden>Начальное состояние не является JSON</span>
        </label>
      </div>
    </form>
  </dialog>
  <dialog class="fl-dialog fl-event-sheet" id="event-debug-dialog" data-event-sheet="debug" aria-labelledby="event-debug-title">
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="event-debug-title">Отладка</h2>
        <button class="fl-button" type="submit" value="cancel">Закрыть</button>
      </div>
      <div class="fl-event-sheet__tools">
        <div class="fl-row fl-event-choice-row" role="group" aria-label="Раздел отладки">
          <button class="fl-button" type="button" data-event-debug-tab="state" aria-pressed="true">Состояние</button>
          <button class="fl-button" type="button" data-event-debug-tab="messages" aria-pressed="false">Сообщения</button>
        </div>
      </div>
      <div class="fl-event-sheet__body">
        <p data-event-debug-empty>Запустите схему, чтобы увидеть состояние</p>
        <pre class="fl-code" id="event-device-state" data-event-device-state tabindex="0" hidden>{}</pre>
        <div class="fl-table-wrap" data-event-message-wrap tabindex="0" role="region" aria-label="Сообщения блока" hidden>
          <table class="fl-table">
            <caption class="fl-sr">Сообщения выбранного блока</caption>
            <thead><tr><th scope="col">Тип</th><th scope="col">Доставка</th></tr></thead>
            <tbody id="event-messages" data-event-messages></tbody>
          </table>
        </div>
      </div>
    </form>
  </dialog>
  <template id="event-error-icon" data-event-error-icon><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg></template>
  <dialog class="fl-dialog fl-dialog--wide" id="signal-sources" aria-labelledby="signal-sources-title">
    <form method="dialog">
      <div class="fl-panel__head">
        <h2 id="signal-sources-title">Источники сигнала</h2>
        <button class="fl-button" type="submit" value="cancel">Закрыть</button>
      </div>
      <div class="fl-panel__body fl-stack">
        <p class="fl-source-meta" data-source-meta>
          <span data-source-network></span>
          <span data-source-signal></span>
          <span>тик <span data-source-tick></span></span>
          <span>итог <span data-source-total></span></span>
        </p>
        <div data-source-list></div>
      </div>
    </form>
  </dialog>
`;
}

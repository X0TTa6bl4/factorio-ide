/** Ожидаемые контракты диагностики для ARC-01 (TESTS фиксирует форму ответа checker). */

export const ARCHITECTURE_TEST_PATH = "test/unit/architecture.test.mjs";
export const EDITOR_ENTRY_TEST_PATH = "test/unit/editor/editor-entry.test.mjs";
export const RUNNER_AREA = "network-panel";

export const PILOT_PUBLIC_ENTRIES = [
  "pages/configure/page.js",
  "pages/configure/network-panel.js",
  "pages/configure/editor-markup.js",
  "pages/configure/project-tree.js",
  "index.html",
  "pages/configure/index.html",
];

export const PILOT_LEGACY_EXCEPTION = {
  from: "ui/scripts/docs.js",
  to: "pages/settings-screen.js",
  owner: "docs-settings-bridge",
  removal:
    "после выноса parseSettingsHash в общий контракт без импорта UI из pages (второй потребитель или отдельный пакет настроек)",
};

/** Соседнее запрещённое ребро на том же графе, которое исключение не должно скрывать. */
export const PILOT_LEGACY_NEIGHBOR_VIOLATION = {
  from: "ui/scripts/docs.js",
  to: "pages/configure/page.js",
  rule: "ui-script-no-configure-page",
};

export const ISOLATED_PUBLIC_ENTRIES = [
  "pages/configure/editor-markup.js",
  "pages/boundary-notice.js",
];

export const COMPUTED_DYNAMIC_IMPORT_BOUNDARY = {
  file: "pages/configure/page.js",
  note: "динамический доступ к движку через new URL и import() вне статического литерала",
};

export const SAMPLE_ROOT = "test/fixtures/architecture/samples";

export const VIOLATION_WIDGET_WORKSPACE = {
  sample: "widget-workspace",
  rule: "widget-no-workspace",
  edge: {
    from: "test/fixtures/architecture/samples/widget-workspace/widget/public.mjs",
    to: "test/fixtures/architecture/samples/widget-workspace/workspace/app.mjs",
  },
  chain: [
    "test/fixtures/architecture/samples/widget-workspace/widget/public.mjs",
    "test/fixtures/architecture/samples/widget-workspace/workspace/app.mjs",
  ],
};

export const VIOLATION_TRANSITIVE_REEXPORT = {
  sample: "transitive-reexport",
  rule: "widget-no-workspace",
  edge: {
    from: "test/fixtures/architecture/samples/transitive-reexport/widget/public.mjs",
    to: "test/fixtures/architecture/samples/transitive-reexport/workspace/app.mjs",
  },
  chain: [
    "test/fixtures/architecture/samples/transitive-reexport/widget/public.mjs",
    "test/fixtures/architecture/samples/transitive-reexport/shim/facade.mjs",
    "test/fixtures/architecture/samples/transitive-reexport/workspace/app.mjs",
  ],
};

export const VIOLATION_FORBIDDEN_DYNAMIC = {
  sample: "forbidden-dynamic",
  rule: "widget-no-workspace-dynamic",
  edge: {
    from: "test/fixtures/architecture/samples/forbidden-dynamic/widget/public.mjs",
    specifier: "../workspace/app.mjs",
  },
  chain: [
    "test/fixtures/architecture/samples/forbidden-dynamic/widget/public.mjs",
    "test/fixtures/architecture/samples/forbidden-dynamic/workspace/app.mjs",
  ],
};

export const ALLOWED_DYNAMIC = {
  sample: "allowed-dynamic",
};

export const VIOLATION_CYCLE = {
  sample: "import-cycle",
  rule: "no-import-cycle",
  cycle: [
    "test/fixtures/architecture/samples/import-cycle/module-a.mjs",
    "test/fixtures/architecture/samples/import-cycle/module-b.mjs",
    "test/fixtures/architecture/samples/import-cycle/module-a.mjs",
  ],
};
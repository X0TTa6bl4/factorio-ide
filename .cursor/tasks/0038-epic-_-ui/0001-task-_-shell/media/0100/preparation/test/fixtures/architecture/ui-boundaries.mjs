/** Ожидаемые нарушения графа для UG-01 (политика src/ui подключается на шаге 0200). */

export const UI_PUBLIC_INDEX = "src/ui/index.js";
export const UI_SHELL_IMPL = "src/ui/shell.js";
export const UI_LIB_CATALOG = "src/ui/lib/catalog.js";

export const UI_GRAPH_PROBES = [
  {
    name: "прямая зависимость от сессии",
    from: UI_SHELL_IMPL,
    append: 'import "../../application/session.js";\n',
    to: "src/application/session.js",
    overlayFiles: {
      "src/application/session.js": "export const scope = {};\n",
    },
  },
  {
    name: "косвенная зависимость от Engine",
    from: UI_SHELL_IMPL,
    append: 'import "../../engine/index.js";\n',
    to: "src/engine/index.js",
  },
  {
    name: "внутренний файл Editor",
    from: UI_SHELL_IMPL,
    append: 'import "../../editor/internal/view-state.js";\n',
    to: "src/editor/internal/view-state.js",
    overlayFiles: {
      "src/editor/internal/view-state.js": "export const state = {};\n",
    },
  },
  {
    name: "цикл через библиотеку",
    from: UI_SHELL_IMPL,
    append: 'import "./lib/catalog.js";\n',
    to: UI_LIB_CATALOG,
    expectCycle: true,
  },
  {
    name: "цикл собственных модулей",
    from: UI_SHELL_IMPL,
    append: 'import "./index.js";\n',
    to: UI_PUBLIC_INDEX,
    expectCycle: true,
  },
];
/**
 * Browser-loadable фикстуры снимка Presentation (0006/0200).
 * Без Node/DOM; каждая выдача — независимая копия.
 */

const SESSION = "fixture-presentation-session";
const SESSION_NEXT = "fixture-presentation-session-b";

function connection(overrides = {}) {
  return {
    blockLabel: "block",
    directionLabel: "Вход green_1",
    directions: ["in"],
    navigationTarget: null,
    ...overrides,
  };
}

function signal(overrides = {}) {
  return {
    signalKey: '["w1","item","green_1","normal"]',
    type: "item",
    name: "green_1",
    quality: "normal",
    label: "item · green_1",
    value: 1,
    filterTerms: {
      name: "green_1",
      type: "item",
      quality: "normal",
      label: "item · green_1",
    },
    contributions: [],
    ...overrides,
  };
}

function network(overrides = {}) {
  return {
    networkKey: "fixture-net-green-s1",
    wireId: "w1",
    label: "green_1",
    color: "green",
    sectionId: "s1",
    connections: [connection()],
    signals: [signal()],
    ...overrides,
  };
}

function group(key, networks) {
  return { key, networks };
}

function snapshotBase(overrides = {}) {
  return {
    sessionId: SESSION,
    version: 1,
    runState: "current",
    tick: 1,
    groups: [group("local", [network()])],
    ...overrides,
  };
}

function buildTenByTen() {
  const connections = Array.from({ length: 10 }, (_, index) => connection({
    blockLabel: `dev-${index + 1}`,
    directionLabel: index % 2 === 0 ? "Вход green_1" : "Выход green_1",
    directions: index % 2 === 0 ? ["in"] : ["out"],
  }));
  const signals = Array.from({ length: 10 }, (_, index) => signal({
    signalKey: `["w-ten","item","sig-${index + 1}","normal"]`,
    name: `sig-${index + 1}`,
    label: `item · sig-${index + 1}`,
    value: index,
    filterTerms: {
      name: `sig-${index + 1}`,
      type: "item",
      quality: "normal",
      label: `item · sig-${index + 1}`,
    },
  }));
  return snapshotBase({
    groups: [group("local", [network({
      networkKey: "fixture-ten-by-ten",
      wireId: "w-ten",
      connections,
      signals,
    })])],
  });
}

const FIXTURE_DATA = {
  overview: snapshotBase({
    groups: [
      group("local", [
        network({
          networkKey: "fixture-overview-local",
          connections: [
            connection({
              blockLabel: "mux",
              directionLabel: "Вход global red_1 / Выход local green_1",
              directions: ["in", "out"],
              navigationTarget: {
                targetKey: "tgt-mux",
                sectionId: "s1",
                view: "code",
                port: null,
                bindingId: null,
              },
            }),
          ],
          signals: [
            signal({
              value: 3,
              contributions: [
                {
                  label: "feed",
                  signed: "+2",
                  value: 2,
                  navigationTarget: {
                    targetKey: "tgt-feed-out",
                    sectionId: "s1",
                    view: "code",
                    port: { direction: "out", color: "green" },
                    bindingId: null,
                  },
                },
              ],
            }),
            signal({
              signalKey: '["w1","item","copper_1","normal"]',
              name: "copper_1",
              label: "item · copper_1",
              value: 1,
            }),
          ],
        }),
      ]),
      group("global", [
        network({
          networkKey: "fixture-overview-global",
          wireId: "w-red",
          label: "red_1",
          color: "red",
          sectionId: null,
          connections: [],
          signals: [],
        }),
      ]),
    ],
  }),
  empty: snapshotBase({
    runState: "none",
    tick: null,
    groups: [group("local", [])],
  }),
  "no-signals": snapshotBase({
    groups: [group("local", [network({ signals: [] })])],
  }),
  "zero-total": snapshotBase({
    groups: [group("local", [network({
      signals: [signal({
        value: 0,
        contributions: [
          { label: "plus", signed: "+1", value: 1 },
          { label: "minus", signed: "−1", value: -1 },
        ],
      })],
    })])],
  }),
  "ten-by-ten": buildTenByTen(),
  "long-labels": snapshotBase({
    groups: [group("local", [network({
      connections: [connection({
        blockLabel: "x".repeat(120),
        directionLabel: `${"Вход ".repeat(40)}green_1`,
      })],
      signals: [signal({
        name: "y".repeat(80),
        label: `item · ${"y".repeat(80)}`,
        filterTerms: {
          name: "y".repeat(80).toLowerCase(),
          type: "item",
          quality: "normal",
          label: `item · ${"y".repeat(80)}`.toLowerCase(),
        },
      })],
    })])],
  }),
  "identity-collision": snapshotBase({
    groups: [group("local", [network({
      signals: [
        signal({
          signalKey: '["w1","item","ore","normal"]',
          name: "ore",
          label: "item · ore",
          value: 1,
        }),
        signal({
          signalKey: '["w1","fluid","ore","normal"]',
          type: "fluid",
          name: "ore",
          label: "fluid · ore",
          value: 2,
          filterTerms: {
            name: "ore",
            type: "fluid",
            quality: "normal",
            label: "fluid · ore",
          },
        }),
      ],
    })])],
  }),
  "one-value": snapshotBase({
    groups: [group("local", [network({
      connections: [],
      signals: [signal({ value: 7 })],
    })])],
  }),
  "add-remove": snapshotBase({
    version: 2,
    groups: [group("local", [
      network({ networkKey: "fixture-add", wireId: "w-add", label: "green_1" }),
      network({ networkKey: "fixture-remove", wireId: "w-remove", label: "red_1", color: "red" }),
    ])],
  }),
  "next-session": snapshotBase({
    sessionId: SESSION_NEXT,
    version: 1,
    groups: [group("local", [network({ networkKey: "fixture-next-session" })])],
  }),
};

export const NETWORK_PANEL_FIXTURE_NAMES = Object.freeze(Object.keys(FIXTURE_DATA));

/**
 * @param {string} name
 * @returns {object}
 */
export function networkPanelFixture(name) {
  if (!Object.hasOwn(FIXTURE_DATA, name)) {
    throw new Error(`неизвестная фикстура presentation: ${name}`);
  }
  return structuredClone(FIXTURE_DATA[name]);
}
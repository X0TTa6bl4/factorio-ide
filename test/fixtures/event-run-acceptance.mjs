/** Контрольный проект приёмки: Test1, Test2 во вложенной папке, две фазы и общая сеть. */

export const ORDER_LOG = "__fLogicAcceptanceOrder";

export const TEST1_SCHEME = `arithmetic plus = new Arithmetic({
  green_output: green_1,
  left_operand: { constant: 1 },
  right_operand: { constant: 0 },
  operation: Arithmetic.Operation.SUM,
  return: Signal.Signals.signal_A
})
arithmetic scale = new Arithmetic({
  green_input: green_1,
  green_output: green_1,
  left_operand: { red: false, green: true, signal: Signal.Signals.signal_C },
  right_operand: { constant: 2 },
  operation: Arithmetic.Operation.MUL,
  return: Signal.Signals.signal_D
})
`;

export const TEST2_SCHEME = `constant seed = new Constant({
  enabled: true,
  green_output: green_9,
  signals: [{ signal: Signal.Signals.signal_B, constant: 1 }]
})
decider minus = new Decider({
  green_input: green_9,
  green_output: green_1,
  conditions: [{
    left_operand: { red: false, green: true, signal: Signal.Signals.signal_B },
    operation: Decider.Operation.GT,
    right_operand: { constant: 0 }
  }],
  when_true: [{ signal: Signal.Signals.signal_A, constant: -1 }]
})
`;

function trace(label) {
  return `const bucket = globalThis.${ORDER_LOG}; if (Array.isArray(bucket)) bucket.push(${JSON.stringify(label)});`;
}

export const TEST1_SOURCE = `Feed {
  public stamp = 0;
  secret = 0;
  before() {
    ${trace("Feed")}
    this.state.stamp = this.tick;
    this.state.secret = this.tick;
    this.state.phase = this.tick;
    if (this.tick === 4) {
      this.send(self.Watch, { type: "local", data: { n: 1 } });
      this.send(Test2.Inbox, { type: "cross", data: { n: 2 } });
    }
    if (this.tick === 10) Network.green_1.set(Signal.Signals.signal_C, 1);
  }
  after() {
    this.state.afterTick = this.tick;
    this.state.c = Network.green_1.get(Signal.Signals.signal_C);
    this.state.scaled = Network.green_1.get(Signal.Signals.signal_D);
    this.state.e = Network.green_1.get(Signal.Signals.signal_E);
    if (this.tick === 10) Network.green_1.set(Signal.Signals.signal_E, 7);
  }
}
Watch {
  public opened = 0;
  before() {
    ${trace("Watch")}
    const fresh = this.messages.getNew();
    const all = this.messages.getAll();
    this.state.tick = this.tick;
    this.state.types = all.map((message) => message.type);
    this.state.newType = fresh ? fresh.type : null;
    this.state.again = this.messages.getNew() === fresh;
    this.state.sameAll = this.messages.getAll() === all;
    this.state.last = this.messages.getLast() ? this.messages.getLast().type : null;
    if (this.tick === 5) this.state.opened = 5;
    if (fresh && fresh.type === "local") Network.green_1.set(Signal.Signals.signal_F, 1);
    try {
      this.state.closed = Test2.Inbox.closed;
    } catch (error) {
      this.state.closed = error.code;
    }
  }
  after() {
    this.state.ownOpened = this.state.opened;
    this.state.snapOpened = self.Watch.opened;
    this.state.foreignStamp = Test1.Feed.stamp;
  }
}
`;

export const TEST2_SOURCE = `Inbox {
  public ready = false;
  closed = 1;
  before() {
    ${trace("Inbox")}
    const fresh = this.messages.getNew();
    const all = this.messages.getAll();
    this.state.tick = this.tick;
    this.state.types = all.map((message) => message.type);
    this.state.newType = fresh ? fresh.type : null;
    this.state.again = this.messages.getNew() === fresh;
    this.state.sameAll = this.messages.getAll() === all;
    this.state.last = this.messages.getLast() ? this.messages.getLast().type : null;
    try {
      this.state.secret = Test1.Feed.secret;
    } catch (error) {
      this.state.secret = error.code;
    }
  }
  after() {
    this.state.stamp = Test1.Feed.stamp;
    this.state.opened = Test1.Watch.opened;
    this.state.afterTypes = this.messages.getAll().map((message) => message.type);
  }
}
`;

export function scenario(source) {
  return {
    source,
    everyTick: false,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

export function acceptanceTree(test2First = false) {
  const test1 = {
    id: "s1",
    type: "section",
    name: "Test1",
    scheme: TEST1_SCHEME,
    scenario: scenario(TEST1_SOURCE),
  };
  const nested = {
    id: "f2",
    type: "folder",
    name: "Узел",
    children: [{
      id: "s2",
      type: "global-section",
      name: "Test2",
      scheme: TEST2_SCHEME,
      scenario: scenario(TEST2_SOURCE),
    }],
  };
  const children = test2First ? [nested, test1] : [test1, nested];
  return [{
    id: "f1",
    type: "folder",
    name: "Линия",
    children,
  }];
}

export function acceptanceProject(test2First = false) {
  const tree = acceptanceTree(test2First);
  const test1 = test2First ? tree[0].children[1] : tree[0].children[0];
  return {
    version: 1,
    revision: 1,
    scheme: test1.scheme,
    scenario: test1.scenario,
    active: "s1",
    tree,
  };
}

export function acceptanceDraft(test2First = false) {
  return JSON.stringify(acceptanceProject(test2First));
}

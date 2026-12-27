export const syntax = `Tools {
  static twice(x) { return x * 2 }
}
Probe {
  delta(x) { return x - 1 }
  main() {
    const [a, b] = [1, 2]
    const {n} = {n: 3}
    let count = 0
    {
      const active = (a < b && n !== 0) || !b
      if (active) count = Tools.twice(this.delta(n))
    }
    switch (count) {
      case 4: count = (count << 1) | (b & 1); break
      default: count = 1
    }
    for (let i = 0; i < 3; i++) { count += i }
    while (count > 3) { count-- }
    do { count++ } while (count < 5)
    this.note = "ap-seven-local"
    this.value = count ^ b
  }
}`;

export const allowed = [
  ["Array", "const list = [2, 1];", "list", [
    "length", "push(3)", "pop()", "shift()", "unshift(0)", "includes(1)", "indexOf(2)",
    "find(x => x === 2)", "filter(x => x > 1)", "map(x => x + 1)", "some(x => x < 2)",
    "every(x => x > 0)", "sort((x, y) => x - y)", "slice(0, 1)",
  ]],
  ["String", 'const text = " Ab ";', "text", [
    "length", 'includes("A")', 'startsWith(" ")', 'endsWith("b ")', "toLowerCase()",
    "toUpperCase()", "slice(0, 2)", "trim()",
  ]],
  ["Object", "const data = {n: 3};", "Object", [
    "keys(data)", "values(data)", "entries(data)", 'fromEntries([["n", 3]])',
  ]],
  ["Math", "", "Math", [
    "abs(-1)", "min(3, 1)", "max(3, 1)", "floor(2.5)", "ceil(2.5)",
    "round(2.5)", "trunc(2.5)", "sqrt(9)", "pow(2, 3)",
  ]],
];

export const declarations = [
  ["родитель", "Probe extends Missing { main() {} }", "Missing", "unknown-id"],
  ["цикл", "A extends B { main() {} } B extends A { main() {} }", "A", "cyclic-reference", 1],
  ["нет main", "Probe { public n = 1 }", "Probe", "invalid-input"],
  ["два main", "Probe { main() {} main() {} }", "main", "duplicate-name", 1],
  ["имена", "Sender { main() {} } SENDER { main() {} }", "SENDER", "duplicate-name"],
  ["до super", "abstract Root { main() {} } Probe extends Root { constructor() { this.n = 1; super() } }", "this"],
  ["сеть в constructor", "Probe { constructor() { this.n = r.storage.get(Signal.A) } main() {} }", "r.storage"],
  ["почта в constructor", "Probe { constructor() { this.mail = this.messages.getAll() } main() {} }", "this.messages"],
];

export const banned = [
  ["async", "async function later() { return 1 }", "async"],
  ["Promise", "Promise.resolve(1)", "Promise"],
  ["Date", "Date.now()", "Date"],
  ["браузер", "window.alert(1)", "window"],
  ["импорт", 'import("x")', "import"],
  ["строковый код", 'eval("1")', "eval"],
  ["прототип", "this.p = ({}).__proto__", "__proto__"],
  ["конструктор", "this.p = ({}).constructor", "constructor"],
];

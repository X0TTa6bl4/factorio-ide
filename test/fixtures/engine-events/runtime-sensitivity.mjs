import assert from "node:assert/strict";
import { packetPairs, scenarioPairs } from "./prepared-pairs.mjs";
import { cases, programFor, seal } from "./trusted-variant-publication.mjs";

function calibratePairs(t, label, controls) {
  const rejected = [];
  const pair = (verify, sample, mutate, path) => {
    // Снимки с разных доставок не разделяют ссылок даже при равных данных.
    const snapshot = () => JSON.parse(JSON.stringify(sample));
    verify(snapshot());
    const bad = snapshot();
    mutate(bad);
    assert.throws(() => verify(bad), (error) => {
      if (!error.message.startsWith(path)) return false;
      rejected.push(error.message);
      return true;
    }, label + " пропущен дефект " + path);
  };
  controls(pair);
  assert.ok(rejected.length, label);
  t.diagnostic("Контроль, без выполнения программы " + label + " — принято " + rejected.length +
    ", отклонено " + rejected.length + " — " + rejected.join(" | "));
}

export async function calibrate(t, testId) {
  if (!testId) calibratePairs(t, "Header, Turn, Ack, Reply и доставка", packetPairs);
  for (const id of testId ? [testId] : Object.keys(cases)) {
    for (const kind of cases[id]) {
      const publication = programFor(id, kind);
      const transport = programFor(id, kind);
      assert.deepEqual(transport, publication);
      transport.modules[0].code += " ";
      assert.notEqual(await seal(transport), await seal(publication), id + " отдельные копии");
      calibratePairs(t, id + "/" + kind, (pair) => scenarioPairs(id, kind, pair));
    }
  }
}

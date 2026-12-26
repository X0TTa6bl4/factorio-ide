import assert from 'node:assert/strict';
import { equal, hash } from './inventory.mjs';

// Макет Markdown. Из живого документа здесь ничего не читается.
// Формулировки не возвращаются ни из разбора, ни в ошибках.
export function list(text) {
  const lines = text.split(/\r?\n/);
  const heading = '## Критерии приёмки';
  const topic = '### Вопросы владельцу';
  equal(lines.filter(line => line === heading).length, 1, 'criteria');
  equal(lines.filter(line => line === topic).length, 1, 'questions');
  const start = lines.indexOf(topic);
  const end = lines.findIndex((line, index) => index > start && /^## /.test(line));
  equal(lines.slice(0, start).filter(line => /^## /.test(line)).at(-1), heading, 'section');
  assert.ok(end > start, 'boundary');
  const items = [];
  const history = [];
  for (const line of lines.slice(start + 1, end)) {
    const item = /^- \[([ x])\] (Q\d{2,}) · (\d{2}\.\d{2}\.\d{4}) · \S.+$/.exec(line);
    if (item) {
      const [, flag, id, date] = item;
      assert.ok(!items.some(row => row.id === id), 'duplicate/' + id);
      items.push({ id, date, closed: flag === 'x', digest: hash(line.replace(/^- \[x\]/, '- [ ]')) });
    } else if (/^\d{2}\.\d{2}\.\d{4}\. \S/.test(line)) {
      history.push(hash(line));
    } else if (/^\s*[-*+]|\[[ xX]\]|^\s*Q\d|^#/.test(line)) {
      assert.fail('unparsed');
    }
  }
  assert.ok(items.length, 'empty list');
  return { items, history, boundary: lines[end], digest: hash(lines.slice(start, end).join('\n')) };
}

// Основание подтверждает конкретный ID и формулировку. Само наличие отметки,
// даты либо похожих слов не является свидетельством согласия.
export function audit(text, baseline, evidence, mode) {
  assert.ok(['inventory', 'admission'].includes(mode), 'mode');
  const current = list(text);
  equal(current.boundary, baseline.boundary, 'boundary');
  for (const [index, previous] of baseline.items.entries()) {
    const item = current.items.find(entry => entry.id === previous.id);
    assert.ok(item, 'missing/' + previous.id);
    equal(current.items[index]?.id, previous.id, 'order/' + previous.id);
    equal(item.digest, previous.digest, 'wording/' + previous.id);
  }
  for (const [index, previous] of baseline.history.entries()) {
    equal(current.history[index], previous, 'history/' + index);
  }
  const open = [];
  for (const item of current.items) {
    if (!item.closed) {
      open.push(item.id);
      continue;
    }
    const proof = evidence[item.id];
    assert.ok(proof?.ownerConfirmed, 'answer/' + item.id);
    equal(proof.id, item.id, 'scope/' + item.id);
    equal(proof.question, item.digest, 'answer-version/' + item.id);
    assert.match(proof.date ?? '', /^\d{2}\.\d{2}\.\d{4}$/, 'date/' + item.id);
    assert.ok(current.history.includes(proof.answer), 'answer-source/' + item.id);
    assert.ok(proof.check?.passed && proof.check.reference, 'effects/' + item.id);
    equal(proof.check.answer, proof.answer, 'effects-version/' + item.id);
  }
  if (mode === 'admission' && open.length) assert.fail('open/' + open[0]);
  return { open, ids: current.items.map(row => row.id), digest: current.digest };
}

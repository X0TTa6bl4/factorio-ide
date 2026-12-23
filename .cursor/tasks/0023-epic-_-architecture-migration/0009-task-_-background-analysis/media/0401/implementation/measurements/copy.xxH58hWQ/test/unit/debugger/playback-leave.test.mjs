import assert from "node:assert/strict";
import test from "node:test";
import { createPlayback } from "../../../pages/debugger/playback.js";
import { bindPlaybackLeave } from "../../../pages/debugger/playback-leave.js";

const BASE = "http://127.0.0.1/factorio-ide/pages/debugger/index.html";

function createHost() {
  const listeners = { window: new Map(), document: new Map() };
  const host = {
    location: new URL(BASE),
    document: {
      hidden: false,
      visibilityState: "visible",
      addEventListener(type, fn) {
        const list = listeners.document.get(type) ?? [];
        list.push(fn);
        listeners.document.set(type, list);
      },
    },
    addEventListener(type, fn) {
      const list = listeners.window.get(type) ?? [];
      list.push(fn);
      listeners.window.set(type, list);
    },
  };
  return {
    host,
    listeners,
    fire(type, event) {
      for (const fn of listeners.window.get(type) ?? []) fn(event);
    },
    fireDocument(type, event) {
      for (const fn of listeners.document.get(type) ?? []) fn(event);
    },
  };
}

function link(href, extra = {}) {
  const node = {
    nodeType: 1,
    href: new URL(href, BASE).href,
    target: extra.target ?? "",
    parentElement: null,
    hasAttribute(name) {
      return name === "download" && extra.download === true;
    },
    getAttribute(name) {
      return name === "href" ? href : null;
    },
    closest(selector) {
      return selector === "a[href]" ? node : null;
    },
  };
  return node;
}

function click(target, extra = {}) {
  return {
    defaultPrevented: extra.defaultPrevented === true,
    button: extra.button ?? 0,
    metaKey: extra.metaKey === true,
    ctrlKey: extra.ctrlKey === true,
    shiftKey: extra.shiftKey === true,
    altKey: extra.altKey === true,
    target,
  };
}

function createClock() {
  let time = 0;
  let seq = 0;
  const timers = [];
  return {
    schedule(delay, fn) {
      const item = { id: ++seq, at: time + delay, fn, cancelled: false };
      timers.push(item);
      return {
        cancel() {
          item.cancelled = true;
        },
      };
    },
    async advance(ms) {
      time += ms;
      for (;;) {
        const due = timers
          .filter((item) => !item.cancelled && item.at <= time)
          .sort((left, right) => left.at - right.at || left.id - right.id);
        if (due.length === 0) return;
        const next = due[0];
        timers.splice(timers.indexOf(next), 1);
        await next.fn();
      }
    },
  };
}

function runningPlayback() {
  const clock = createClock();
  let calls = 0;
  const playback = createPlayback({
    perform: async () => {
      calls += 1;
    },
    schedule: clock.schedule,
    interval: () => 100,
  });
  return { clock, playback, calls: () => calls };
}

test("повторная привязка не добавляет слушателей", () => {
  const view = createHost();
  const { playback } = runningPlayback();
  const first = bindPlaybackLeave(playback, view.host);
  const second = bindPlaybackLeave(playback, view.host);
  assert.equal(first, second);
  assert.equal(view.listeners.window.get("blur").length, 1);
  assert.equal(view.listeners.window.get("pagehide").length, 1);
  assert.equal(view.listeners.document.get("visibilitychange").length, 1);
  assert.equal(view.listeners.document.get("click").length, 1);
});

test("blur окна и скрытие вкладки ставят паузу, клик в поле нет", async () => {
  const view = createHost();
  const { clock, playback, calls } = runningPlayback();
  bindPlaybackLeave(playback, view.host);
  await playback.start();
  assert.equal(calls(), 1);

  view.fire("blur", { target: { nodeType: 1 } });
  await clock.advance(100);
  assert.equal(playback.mode, "running");
  assert.equal(calls(), 2);

  view.host.document.hidden = false;
  view.host.document.visibilityState = "visible";
  view.fire("blur", { target: view.host });
  assert.equal(playback.mode, "paused");
  await clock.advance(1000);
  assert.equal(calls(), 2);

  view.fire("focus", { target: view.host });
  view.fire("pageshow", { target: view.host });
  view.fireDocument("visibilitychange", {});
  await clock.advance(1000);
  assert.equal(playback.mode, "paused");
  assert.equal(calls(), 2);

  await playback.start();
  view.host.document.hidden = true;
  view.host.document.visibilityState = "hidden";
  view.fireDocument("visibilitychange", {});
  view.fire("pagehide", { target: view.host });
  view.fire("pagehide", { target: view.host });
  assert.equal(playback.mode, "paused");
  await clock.advance(1000);
  const pausedAt = calls();
  view.host.document.hidden = false;
  view.host.document.visibilityState = "visible";
  view.fireDocument("visibilitychange", {});
  view.fire("focus", { target: view.host });
  await clock.advance(1000);
  assert.equal(playback.mode, "paused");
  assert.equal(calls(), pausedAt);
  await playback.step();
  assert.equal(calls(), pausedAt + 1);
  assert.equal(playback.mode, "paused");
});

test("ссылка документации останавливает очередь, отмена и чужая ссылка нет", async () => {
  const view = createHost();
  const { clock, playback, calls } = runningPlayback();
  bindPlaybackLeave(playback, view.host);
  await playback.start();

  const home = link("../../index.html");
  view.fireDocument("click", click(home));
  await clock.advance(100);
  assert.equal(playback.mode, "running");

  const docs = link("../docs/index.html");
  view.fireDocument("click", click(docs, { defaultPrevented: true }));
  view.fireDocument("click", click(docs, { ctrlKey: true }));
  view.fireDocument("click", click(docs, { button: 1 }));
  view.fireDocument("click", click(link("../docs/index.html", { target: "_blank" })));
  await clock.advance(100);
  assert.equal(playback.mode, "running");
  assert.ok(calls() >= 2);

  const child = { nodeType: 3, parentElement: link("../docs/index.html#event-editor") };
  const before = calls();
  view.fireDocument("click", click(child));
  assert.equal(playback.mode, "paused");
  await clock.advance(1000);
  assert.equal(calls(), before);
});

test("пауза между Play и концом подготовки не ставит следующий шаг", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const timers = [];
  const playback = createPlayback({
    perform: async () => {
      calls += 1;
      if (calls === 1) await gate;
    },
    schedule(delay, fn) {
      const item = { fn, cancelled: false };
      timers.push(item);
      return { cancel() { item.cancelled = true; } };
    },
    interval: () => 100,
  });
  const view = createHost();
  bindPlaybackLeave(playback, view.host);
  const pending = playback.start();
  await Promise.resolve();
  assert.equal(playback.mode, "running");
  assert.equal(calls, 1);
  view.fire("blur", { target: view.host });
  assert.equal(playback.mode, "paused");
  release();
  await pending;
  for (const item of timers) {
    if (!item.cancelled) await item.fn();
  }
  assert.equal(calls, 1);
  assert.equal(playback.mode, "paused");
  await playback.step();
  assert.equal(calls, 2);
  assert.equal(playback.mode, "paused");
});

test("устаревший callback после паузы не планирует шаг, ошибка остаётся ошибкой", async () => {
  let saved = null;
  let calls = 0;
  const playback = createPlayback({
    perform: async () => {
      calls += 1;
    },
    schedule(delay, fn) {
      saved = fn;
      return { cancel() { saved = null; } };
    },
    interval: () => 100,
  });
  const view = createHost();
  bindPlaybackLeave(playback, view.host);
  await playback.start();
  const stale = saved;
  view.host.document.hidden = true;
  view.host.document.visibilityState = "hidden";
  view.fireDocument("visibilitychange", {});
  assert.equal(saved, null);
  assert.equal(playback.mode, "paused");
  await stale();
  assert.equal(calls, 1);

  playback.fail();
  view.fire("blur", { target: view.host });
  view.fire("pagehide", { target: view.host });
  assert.equal(playback.mode, "failed");
  await assert.rejects(playback.step(), (error) => error.code === "playback-stopped");
  assert.equal(calls, 1);
});

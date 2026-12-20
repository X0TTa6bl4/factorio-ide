/** Видимая область: запасной размер окна, сдвиг клавиатуры и меню внутри этого прямоугольника. */

import assert from "node:assert/strict";
import test from "node:test";
import { applyVisibleShell, fixedLayerBox, readVisibleFrame, shellOffsets } from "../../../ui/scripts/visible-viewport.js";
import { visibleLogicalLines } from "../../../ui/scripts/editor-line-viewport.js";

function viewOf({ width = 390, height = 844, visual = null } = {}) {
  return {
    innerWidth: width,
    innerHeight: height,
    visualViewport: visual,
  };
}

function rootOf() {
  const props = new Map();
  return {
    style: {
      getPropertyValue(name) {
        return props.get(name) ?? "";
      },
      setProperty(name, value) {
        props.set(name, value);
      },
      removeProperty(name) {
        props.delete(name);
      },
    },
    props,
  };
}

test("без visualViewport остаётся размер окна", () => {
  const frame = readVisibleFrame(viewOf({ visual: null }));
  assert.equal(frame.source, "window");
  assert.deepEqual(
    { width: frame.width, height: frame.height, offsetTop: frame.offsetTop, offsetLeft: frame.offsetLeft },
    { width: 390, height: 844, offsetTop: 0, offsetLeft: 0 },
  );
  assert.equal(shellOffsets(frame, viewOf()), null);
});

test("совпадение с окном не двигает оболочку", () => {
  const view = viewOf({
    visual: { width: 390, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 },
  });
  assert.equal(shellOffsets(readVisibleFrame(view), view), null);
  const zoomed = viewOf({
    visual: { width: 200, height: 400, offsetTop: 20, offsetLeft: 10, scale: 1.5 },
  });
  assert.equal(shellOffsets(readVisibleFrame(zoomed), zoomed), null);
});

test("клавиатура задаёт высоту и сдвиг видимой области", () => {
  const view = viewOf({
    visual: { width: 390, height: 360, offsetTop: 180, offsetLeft: 0, scale: 1 },
  });
  const frame = readVisibleFrame(view);
  assert.equal(frame.source, "visual");
  assert.deepEqual(shellOffsets(frame, view), {
    top: "180px",
    left: "0px",
    width: "390px",
    height: "360px",
  });
  const root = rootOf();
  assert.equal(applyVisibleShell(root, view), true);
  assert.equal(root.props.get("--fl-vv-height"), "360px");
  assert.equal(root.props.get("--fl-vv-top"), "180px");
  assert.equal(applyVisibleShell(root, view), false);
  const restored = viewOf({
    visual: { width: 390, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 },
  });
  assert.equal(applyVisibleShell(root, restored), true);
  assert.equal(root.props.size, 0);
});

test("меню остаётся над клавиатурой и переворачивается у нижнего края", () => {
  const frame = { offsetLeft: 0, offsetTop: 180, width: 390, height: 320, scale: 1, source: "visual" };
  const below = fixedLayerBox(
    { left: 24, top: 220, right: 24, bottom: 236, width: 0, height: 16 },
    120,
    frame,
    { preferredWidth: 320, minWidth: 160 },
  );
  assert.ok(below.top >= frame.offsetTop + 8, JSON.stringify(below));
  assert.ok(below.top + 120 <= frame.offsetTop + frame.height - 8, JSON.stringify(below));
  assert.ok(below.left >= frame.offsetLeft + 8, JSON.stringify(below));
  assert.ok(below.left + below.width <= frame.offsetLeft + frame.width - 8, JSON.stringify(below));

  const above = fixedLayerBox(
    { left: 24, top: 460, right: 24, bottom: 476, width: 0, height: 16 },
    120,
    frame,
    { preferredWidth: 320, minWidth: 160 },
  );
  assert.ok(above.top + 120 <= 476, JSON.stringify(above));
  assert.ok(above.top >= frame.offsetTop, JSON.stringify(above));
});

test("окно логических строк редактора учитывает прокрутку textarea", () => {
  const unit = 22;
  const frame = visibleLogicalLines({ scrollTop: 440, clientHeight: 220, lineCount: 120, unit });
  assert.ok(frame.from > 0);
  assert.ok(frame.to < 119);
  assert.equal(frame.topPad, frame.from * unit);
});

test("узкий список скорости не растягивается до ширины подсказок", () => {
  const box = fixedLayerBox(
    { left: 300, top: 40, right: 364, bottom: 80, width: 64, height: 40 },
    160,
    { offsetLeft: 0, offsetTop: 0, width: 1440, height: 900 },
    { preferredWidth: 144, minWidth: 80 },
  );
  assert.equal(box.width, 144);
  assert.ok(box.left + box.width <= 1440 - 8);
});

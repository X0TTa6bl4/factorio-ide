/** Общий счётчик inert: меню и диалог не снимают чужую блокировку. */

const counts = new Map();

export function retainInert(nodes) {
  const held = [];
  for (const node of nodes) {
    if (!node || held.includes(node)) continue;
    const count = counts.get(node) ?? 0;
    counts.set(node, count + 1);
    if (count === 0) node.inert = true;
    held.push(node);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const node of held) {
      const count = (counts.get(node) ?? 1) - 1;
      if (count <= 0) {
        counts.delete(node);
        node.inert = false;
      } else counts.set(node, count);
    }
  };
}

export function inertRoots(origin, skip = []) {
  const doc = origin?.ownerDocument;
  if (!doc?.body || !origin) return [];
  const skipped = new Set(skip.filter(Boolean));
  const path = new Set();
  for (let node = origin; node && node !== doc.body; node = node.parentElement) path.add(node);
  const roots = [];
  const walk = (parent) => {
    for (const child of parent.children) {
      if (child === origin || skipped.has(child) || origin.contains(child)) continue;
      if (path.has(child)) walk(child);
      else roots.push(child);
    }
  };
  walk(doc.body);
  return roots;
}

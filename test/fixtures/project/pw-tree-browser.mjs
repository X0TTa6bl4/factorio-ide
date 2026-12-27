import { exact, ok, read, both } from "./pw-product-expectations.mjs";

export const section = (id, name, configuration = "", scope = "local") =>
  ({ type: "section", id, name, configuration, scope, events: "" });

export function snapshotOf(base, revision, rows) {
  return {
    ...base.scope, projectRevision: revision,
    content: { ...base.content, tree: rows.map(([node]) => node) },
    documents: rows.flatMap(([node, d]) => both(node.id, d)),
  };
}

export const single = (base, r, text) =>
  snapshotOf(base, r, [[section("s1", "Main", text), r]]);

export async function assertTree(client, projectRevision, rows) {
  const items = rows.map(([{ id, name, scope, type }]) => ({ id, name, scope, type, parentId: null }));
  const root = await client.send("children", { projectRevision, parentId: null, offset: 0, limit: 8 }, "tree");
  exact(root, ok({ total: items.length, items }), "корень");
  for (const name of ["Main", "East"]) {
    const match = await client.send("findSection", { projectRevision, name }, "tree");
    exact(match, ok(items.find((node) => node.name === name) ?? null), "findSection " + name);
  }
  for (const [{ id, configuration, events }, d] of rows) {
    await read(client, projectRevision, configuration, d, id);
    await read(client, projectRevision, events, 0, id, "events");
  }
  return root.value.items;
}

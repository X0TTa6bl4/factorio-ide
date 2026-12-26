import assert from "node:assert/strict";
import { CONFIRM_FIXTURE, buildInitialPublication } from "../../../ui/fixtures/ui/fixtures.mjs";
import { withUiServer } from "./playwright-session.mjs";
import {
  confirmIconCaller,
  documentDialog,
  hostA,
  mountDualShell,
  openCatalogDocument,
  readNodeJournal,
} from "./shell-harness.mjs";

/**
 * Действие на первом экземпляре доставляет onCancel только recipient-a (диалог в документе).
 * @param {import('node:test').TestContext} t
 */
export async function exerciseHandlerIsolationWithMount(t) {
  await withUiServer(t, async ({ page, origin }) => {
    await openCatalogDocument(page, origin);
    await mountDualShell(page, buildInitialPublication());
    await confirmIconCaller(page, hostA(page)).click();
    await documentDialog(page)
      .getByRole("button", { name: CONFIRM_FIXTURE.safeChoiceLabel, exact: true })
      .click();
    const journal = readNodeJournal();
    assert.ok(
      journal.some((e) => e.kind === "cancel" && e.handlerId === "recipient-a"),
      "ожидался onCancel только у recipient-a",
    );
    assert.equal(
      journal.filter((e) => e.handlerId === "recipient-b").length,
      0,
      "recipient-b не должен получить событие первого экземпляра",
    );
    assert.equal(
      journal.filter((e) => e.kind === "choice").length,
      0,
      "отмена confirm не вызывает onChoice",
    );
  });
}
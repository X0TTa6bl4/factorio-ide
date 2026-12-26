/**
 * ui-component / default / Chromium — оболочка и диалоги (0038/0001/0100).
 */

import assert from "node:assert/strict";
import test from "node:test";
import { exerciseChoiceJournalControl } from "../../fixtures/ui/choice-journal.mjs";
import { withUiServer } from "../../fixtures/ui/playwright-session.mjs";
import {
  CATALOG_PREFIXES,
  FORBIDDEN_PROBE_PATHS,
  FORBIDDEN_UI_TESTS_PATHS,
  SRC_UI_PREFIXES,
} from "../../fixtures/ui/server-allowlist.mjs";
import {
  choiceAutoResolve,
  choiceDispatchCount,
  cancelDispatchCount,
  chooseOption,
  confirmIconCaller,
  documentDialog,
  drainHeldChoices,
  hasHeldChoice,
  hostA,
  hostB,
  markedChoiceIds,
  mountDualShell,
  openCatalogDocument,
  ownerDispose,
  ownerResolveChoice,
  ownerUpdate,
  readChooseMarks,
  readChooseMarksFromUnmarkedCopy,
  readIsolatedModuleUrl,
  readNodeJournal,
  remountShellInstance,
  waitDialogShowsFault,
} from "../../fixtures/ui/shell-harness.mjs";
import {
  buildChoosePublication,
  buildInitialPublication,
  CHOOSE_FIXTURE,
  CONFIRM_FIXTURE,
  FAILURE_FIXTURE,
  formatCatalogChoiceActionLog,
  SKIP_LINK_LABEL,
  SHELL_MODEL,
  XSS_STATUS,
  XSS_TITLE,
} from "../../../ui/fixtures/ui/fixtures.mjs";

async function uniqueIds(page) {
  return page.evaluate(() => {
    const ids = [...document.querySelectorAll("#host-a [id], #host-b [id]")].map((node) => node.id);
    return { ids, unique: new Set(ids).size === ids.length };
  });
}

function journalAcceptedCount(journal) {
  return journal.filter((e) => e.kind === "choice-settled" && e.result?.ok === true).length;
}

function settledCount(journal) {
  return journal.filter((e) => e.kind === "choice-settled").length;
}

function moduleEntryPathname(url) {
  try {
    return new URL(url).pathname.replace(/^\/factorio-ide/, "") || new URL(url).pathname;
  } catch {
    return url;
  }
}

function assertChooseMarks(snapshot, choices, expectedId, message) {
  assert.equal(snapshot.marks.length, choices.length, `${message}: прочитаны все варианты`);
  for (const mark of snapshot.marks) {
    assert.equal(mark.found, true, `${message}: найден вариант ${mark.id}`);
  }
  const expected = expectedId == null ? [] : [expectedId];
  assert.deepEqual(
    markedChoiceIds(snapshot, "accessibleSelected"),
    expected,
    `${message}: доступная отметка`,
  );
  assert.deepEqual(
    markedChoiceIds(snapshot, "visuallyMarked"),
    expected,
    `${message}: видимая отметка`,
  );
}

test("UH-00", (t) => {
  exerciseChoiceJournalControl(t);
});

test("UH-01", async (t) => {
  await withUiServer(t, async ({ page, origin, networkErrors }) => {
    try {
      await openCatalogDocument(page, origin);
      await mountDualShell(page, buildInitialPublication());

      const a = hostA(page);
      const b = hostB(page);
      const skip = a.getByRole("link", { name: SKIP_LINK_LABEL });
      await skip.focus();
      await page.keyboard.press("Enter");
      const mainTarget = page.locator(`#${SHELL_MODEL.skipLinkTarget}`).first();
      await mainTarget.waitFor({ state: "attached" });
      const focusedOnMain = await page.evaluate((id) => {
        const target = document.getElementById(id);
        return target && (document.activeElement === target || target.contains(document.activeElement));
      }, SHELL_MODEL.skipLinkTarget);
      assert.equal(focusedOnMain, true, "skip link активируется Enter и фокусирует своё содержимое");

      const menuA = a.locator("details[data-topbar-menu]");
      const summaryA = a.getByRole("button", { name: SHELL_MODEL.menuSummaryLabel, exact: true });
      await summaryA.focus();
      await page.keyboard.press("Enter");
      assert.notEqual(await menuA.getAttribute("open"), null, "меню раскрыто с клавиатуры");
      assert.equal(await b.locator("details[data-topbar-menu]").getAttribute("open"), null, "второй экземпляр не затронут");

      await page.keyboard.press("Escape");
      assert.equal(await menuA.getAttribute("open"), null, "Esc закрывает без действия");
      assert.equal(readNodeJournal().length, 0, "Esc не отправляет команду");

      choiceAutoResolve.enabled = true;
      await summaryA.click();
      await a.locator(".fl-menu__items button, .fl-menu__items a").first().click();
      assert.equal(readNodeJournal().length, 1, "мышью выбран один пункт — одно действие");

      const idInfo = await uniqueIds(page);
      assert.equal(idInfo.unique, true, `коллизии id: ${idInfo.ids.join(", ")}`);
      assert.deepEqual(networkErrors, []);
    } finally {
      choiceAutoResolve.enabled = false;
      drainHeldChoices();
    }
  });
});

test("UH-02", async (t) => {
  await withUiServer(t, async ({ page, origin, networkErrors }) => {
    await openCatalogDocument(page, origin);
    await mountDualShell(page, buildInitialPublication({ title: XSS_TITLE, status: XSS_STATUS }));

    const a = hostA(page);
    const title = a.locator("[data-shell-title]").or(a.getByRole("heading").first());
    const status = a.locator("[data-shell-status], [role='status']").first();

    assert.equal(await title.textContent(), XSS_TITLE);
    assert.equal(await status.textContent(), XSS_STATUS);
    assert.equal(await a.locator("img").count(), 0);
    assert.equal(await hostB(page).locator("img").count(), 0);
    assert.equal(readNodeJournal().length, 0, "XSS-разметка не вызывает onChoice/onCancel");
    assert.equal(
      networkErrors.filter((line) => line.includes("onerror") || /GET.*<img/i.test(line)).length,
      0,
      "нет сетевого запроса от подставленного img",
    );

    await ownerUpdate(page, "a", {
      version: 2,
      title: "Обновлено",
      status: "Новый статус",
    });
    assert.equal(await title.textContent(), "Обновлено");
    assert.equal(await status.textContent(), "Новый статус");
    assert.equal(await a.locator("[aria-live]").count(), 1, "статус — одна живая область текущего вида");
    assert.deepEqual(networkErrors, []);
  });
});

test("UH-03", async (t) => {
  await withUiServer(t, async ({ page, origin }) => {
    try {
    await openCatalogDocument(page, origin);
    await mountDualShell(page, buildInitialPublication());

    const a = hostA(page);
    await page.evaluate(() => document.getElementById("host-a")?.setAttribute("hidden", "hidden"));
    const hiddenTitle = "Скрытое обновление";
    const updateResult = await ownerUpdate(page, "a", {
      version: 3,
      title: hiddenTitle,
      status: SHELL_MODEL.status,
    });
    assert.ok(["applied", "ignored", "resync"].includes(updateResult), `update: ${updateResult}`);

    await page.evaluate(() => document.getElementById("host-a")?.removeAttribute("hidden"));
    assert.equal(await a.locator("[data-shell-title]").textContent(), hiddenTitle, "при открытии видна последняя версия");

    choiceAutoResolve.enabled = false;
    await confirmIconCaller(page, a).click();
    await documentDialog(page)
      .getByRole("button", { name: CONFIRM_FIXTURE.dangerChoiceLabel, exact: true })
      .click();
    assert.ok(hasHeldChoice("recipient-a", CONFIRM_FIXTURE.requestId), "запрос удержан до ответа владельца");

    const projectBefore = await a.locator("[data-shell-project-state]").textContent();
    const settledBeforeDispose = settledCount(readNodeJournal());

    await ownerDispose(page, "a");
    await ownerDispose(page, "a");

    await ownerResolveChoice(page, "recipient-a", CONFIRM_FIXTURE.requestId, { ok: true, value: null });
    assert.equal(settledCount(readNodeJournal()), settledBeforeDispose + 1, "владелец завершил удержанный Promise");
    assert.equal(
      await a.locator("[data-shell-project-state]").textContent(),
      projectBefore,
      "запоздалый ответ disposed-экземпляра не меняет состояние",
    );
    assert.equal(await documentDialog(page).count(), 0, "у disposed нет активного диалога");

    const journalsBefore = readNodeJournal().length;
    choiceAutoResolve.enabled = true;
    await remountShellInstance(page, "a", buildInitialPublication());

    await confirmIconCaller(page, a).click();
    await documentDialog(page)
      .getByRole("button", { name: CONFIRM_FIXTURE.dangerChoiceLabel, exact: true })
      .click();

    const journal = readNodeJournal().slice(journalsBefore);
    assert.equal(journalAcceptedCount(journal), 1, "один жест нового экземпляра — одно принятое решение");
    } finally {
      choiceAutoResolve.enabled = false;
      drainHeldChoices();
    }
  });
});

test("UH-04", async (t) => {
  await withUiServer(t, async ({ page, origin }) => {
    await openCatalogDocument(page, origin);
    await mountDualShell(page, buildInitialPublication());

    const a = hostA(page);
    const caller = confirmIconCaller(page, a);
    const iconMarks = await caller.locator("svg, img, [role='img'], [data-shell-icon]").count();
    assert.ok(iconMarks >= 1, "confirm открывается кнопкой-значком, не текстовой подменой");
    await caller.click();

    const dialog = documentDialog(page).filter({
      has: page.getByRole("heading", { name: CONFIRM_FIXTURE.title }),
    });
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.evaluate((node) => node.ownerDocument === document), true);

    const cancel = dialog.getByRole("button", { name: CONFIRM_FIXTURE.safeChoiceLabel, exact: true });
    assert.equal(await cancel.evaluate((node) => node === node.ownerDocument.activeElement), true,
      "начальный фокус на безопасном выборе");

    assert.ok(
      (await page.locator("html.fl-dialog-open, [inert]").count()) > 0,
      "фон недоступен",
    );

    const body = dialog.locator(".fl-panel__body, [data-dialog-description]").first();
    assert.ok((await body.textContent() ?? "").includes(CONFIRM_FIXTURE.description));

    const focusables = dialog.locator(
      "button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
    );
    const count = await focusables.count();
    assert.ok(count >= 2);
    const last = focusables.nth(count - 1);
    const first = focusables.first();
    await last.focus();
    await page.keyboard.press("Tab");
    assert.equal(await first.evaluate((n) => n === document.activeElement), true, "Tab с последнего на первый");

    await first.focus();
    await page.keyboard.press("Shift+Tab");
    assert.equal(await last.evaluate((n) => n === document.activeElement), true, "Shift+Tab с первого на последний");
  });
});

test("UH-05", async (t) => {
  await withUiServer(t, async ({ page, origin }) => {
    try {
      await openCatalogDocument(page, origin);
      await mountDualShell(page, buildInitialPublication());

      const a = hostA(page);
      const projectBefore = await a.locator("[data-shell-project-state]").textContent();
      const trigger = confirmIconCaller(page, a);
      const dialog = documentDialog(page);

      await trigger.click();
      await dialog.getByRole("button", { name: CONFIRM_FIXTURE.safeChoiceLabel, exact: true }).click();
      let journal = readNodeJournal();
      assert.equal(cancelDispatchCount(journal, CONFIRM_FIXTURE.requestId), 1, "отмена кнопкой — onCancel");
      assert.equal(journal.filter((e) => e.kind === "choice").length, 0, "отмена без onChoice");
      assert.equal(await a.locator("[data-shell-project-state]").textContent(), projectBefore);

      await trigger.click();
      await dialog.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      journal = readNodeJournal();
      assert.equal(cancelDispatchCount(journal, CONFIRM_FIXTURE.requestId), 2, "Esc — второй onCancel");
      assert.equal(journal.filter((e) => e.kind === "choice").length, 0, "отмена Esc без onChoice");

      await trigger.click();
      await dialog.waitFor({ state: "visible" });

      const callerRow = a.locator("[data-shell-project-row], [data-shell-caller-row]").first();
      assert.equal(await callerRow.count(), 1, "вызывающая строка должна быть в разметке до удаления");
      const focusAnchor = await page.evaluate((requestId) => {
        const caller = document.querySelector(`#host-a [data-shell-caller="${requestId}"]`);
        const row = caller?.closest("[data-shell-project-row], [data-shell-caller-row]");
        if (!row) throw new Error("не найдена вызывающая строка confirm");
        const parent = row.parentElement;
        if (!parent) throw new Error("нет предка вызывающей строки");
        const neighbor = [...parent.querySelectorAll("button, a[href]")].find(
          (el) => !row.contains(el) && !el.hidden && !el.disabled,
        );
        const parentMarker = `uh05-focus-parent-${requestId}`;
        parent.setAttribute("data-uh05-focus-parent", parentMarker);
        window.__flUH05FocusContext = {
          parentMarker,
          neighborLabel: neighbor?.getAttribute("aria-label") ?? neighbor?.textContent?.trim() ?? null,
        };
        row.remove();
        return window.__flUH05FocusContext;
      }, CONFIRM_FIXTURE.requestId);
      assert.equal(await callerRow.count(), 0, "вызывающая строка удалена при открытом диалоге");

      await dialog.getByRole("button", { name: CONFIRM_FIXTURE.safeChoiceLabel, exact: true }).click();
      journal = readNodeJournal();
      assert.equal(cancelDispatchCount(journal, CONFIRM_FIXTURE.requestId), 3, "отмена после утери строки — onCancel");
      assert.equal(journal.filter((e) => e.kind === "choice").length, 0, "onChoice не было");
      assert.equal(await a.locator("[data-shell-project-state]").textContent(), projectBefore);

      const focusOk = await page.evaluate(() => {
        const ctx = window.__flUH05FocusContext;
        const el = document.activeElement;
        if (!el || el === document.body) return false;
        const label = el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "";
        const parent = document.querySelector(`[data-uh05-focus-parent="${ctx.parentMarker}"]`);
        if (parent?.contains(el)) return true;
        return Boolean(ctx.neighborLabel && label === ctx.neighborLabel);
      });
      assert.equal(focusOk, true, "фокус у предка или соседа после утери строки");
      assert.ok(focusAnchor?.parentMarker, "контекст предка зафиксирован до удаления строки");
    } finally {
      choiceAutoResolve.enabled = false;
      drainHeldChoices();
    }
  });
});

test("UH-06", async (t) => {
  await withUiServer(t, async ({ page, origin }) => {
    try {
    await openCatalogDocument(page, origin);
    await mountDualShell(page, buildInitialPublication());

    const a = hostA(page);
    const dialog = documentDialog(page);
    choiceAutoResolve.enabled = false;

    for (const choice of CHOOSE_FIXTURE.choices) {
      const before = settledCount(readNodeJournal());
      await a.getByRole("button", { name: CHOOSE_FIXTURE.callerLabel }).click();
      const option = dialog.getByRole("button", { name: choice.label })
        .or(dialog.getByRole("radio", { name: choice.label }));
      await option.click();

      const pending = readNodeJournal();
      const last = pending.at(-1);
      assert.equal(last?.kind, "choice");
      assert.equal(last?.requestId, CHOOSE_FIXTURE.requestId);
      assert.equal(last?.choiceId, choice.id);
      assert.equal(choiceDispatchCount(pending, CHOOSE_FIXTURE.requestId, choice.id), 1, "ровно один onChoice");
      assert.equal(pending.filter((e) => e.kind === "choice-repeat").length, 0, "повтор не вызывает второй onChoice");
      assert.equal(settledCount(pending), before, "до ответа владельца нет выполненной записи");

      await option.press("Enter");
      assert.equal(choiceDispatchCount(readNodeJournal(), CHOOSE_FIXTURE.requestId, choice.id), 1);
      assert.equal(settledCount(readNodeJournal()), before, "повтор Enter без принятой команды");
      await option.tap();
      assert.equal(choiceDispatchCount(readNodeJournal(), CHOOSE_FIXTURE.requestId, choice.id), 1);
      assert.equal(settledCount(readNodeJournal()), before, "повторное касание без записи");
      await option.click();
      assert.equal(choiceDispatchCount(readNodeJournal(), CHOOSE_FIXTURE.requestId, choice.id), 1);
      assert.equal(settledCount(readNodeJournal()), before, "повторный щелчок без записи");

      await ownerResolveChoice(page, "recipient-a", CHOOSE_FIXTURE.requestId, { ok: true, value: { choiceId: choice.id } });
      assert.equal(settledCount(readNodeJournal()), before + 1, "один ownerResolve — одна выполненная запись");

      if (await documentDialog(page).isVisible()) {
        await page.keyboard.press("Escape");
      }
    }
    } finally {
      choiceAutoResolve.enabled = false;
      drainHeldChoices();
    }
  });
});

test("UH-07", async (t) => {
  await withUiServer(t, async ({ page, origin }) => {
    try {
    await openCatalogDocument(page, origin);
    const requestA = `${CHOOSE_FIXTURE.requestId}-a`;
    const requestB = CHOOSE_FIXTURE.requestId;
    const requestC = `${CHOOSE_FIXTURE.requestId}-reopen`;
    const choices = CHOOSE_FIXTURE.choices;
    const baseModel = buildInitialPublication({
      choose: {
        ...CHOOSE_FIXTURE,
        requestId: requestA,
        choices: choices.map((c) => ({ ...c })),
      },
    });
    await mountDualShell(page, baseModel);

    const a = hostA(page);
    const dialog = documentDialog(page);
    choiceAutoResolve.enabled = false;

    await a.getByRole("button", { name: CHOOSE_FIXTURE.callerLabel }).click();
    await dialog.waitFor({ state: "visible" });
    const firstChoice = choices[0];
    const secondChoice = choices[1];
    const thirdChoice = choices[2];

    await chooseOption(dialog, firstChoice).click();
    assert.ok(hasHeldChoice("recipient-a", requestA));
    assert.equal(choiceDispatchCount(readNodeJournal(), requestA, firstChoice.id), 1);
    assertChooseMarks(await readChooseMarks(dialog, choices), choices, firstChoice.id, "в A отмечен выбранный вариант");

    const pubB = buildChoosePublication(baseModel, requestB);
    assert.equal(pubB.activeDialog.selectedChoiceId, undefined, "публикация B не подставляет выбор пользователя");
    await ownerUpdate(page, "a", pubB);
    assert.equal(await dialog.getByRole("heading").textContent(), CHOOSE_FIXTURE.title);
    assertChooseMarks(await readChooseMarks(dialog, choices), choices, null, "в B нет отметки из A");

    await ownerResolveChoice(page, "recipient-a", requestA, { ok: true, value: { stale: true } });
    assert.ok(await dialog.isVisible(), "запоздалый успех A не закрывает окно B");
    assert.equal(await dialog.getByRole("heading").textContent(), CHOOSE_FIXTURE.title);
    assertChooseMarks(await readChooseMarks(dialog, choices), choices, null, "поздний успех A не переносит отметку в B");

    await chooseOption(dialog, secondChoice).click();
    assert.ok(hasHeldChoice("recipient-a", requestB), "выбор пользователя на B удерживает onChoice");
    assert.equal(choiceDispatchCount(readNodeJournal(), requestB, secondChoice.id), 1);
    const heldMarks = await readChooseMarks(dialog, choices);
    assertChooseMarks(heldMarks, choices, secondChoice.id, "при удержанном ответе B отмечен только выбранный вариант");

    try {
      await chooseOption(dialog, thirdChoice).click({ force: true });
    } catch {
      // попытка смены могла быть отклонена недоступным контролом
    }
    assert.equal(choiceDispatchCount(readNodeJournal(), requestB, secondChoice.id), 1, "смена при удержании не вызывает обработчик повторно");
    assert.equal(choiceDispatchCount(readNodeJournal(), requestB), 1, "пока ответ B удержан, нового onChoice нет");
    assert.equal(readNodeJournal().filter((e) => e.kind === "choice-repeat").length, 0);
    assertChooseMarks(
      await readChooseMarks(dialog, choices),
      choices,
      secondChoice.id,
      "пока ответ B удержан, попытка смены не меняет отметку",
    );

    const fault = {
      code: FAILURE_FIXTURE.reason,
      retryable: true,
      detail: FAILURE_FIXTURE.description,
    };
    await ownerResolveChoice(page, "recipient-a", requestB, { ok: false, error: fault });
    await waitDialogShowsFault(page, fault);
    assert.ok(await dialog.isVisible(), "после отказа окно B остаётся открытым");
    const afterFaultMarks = await readChooseMarks(dialog, choices);
    assert.ok(
      afterFaultMarks.faultText.includes(fault.code) || afterFaultMarks.faultText.includes(fault.detail),
      "причина отказа доступна",
    );
    assertChooseMarks(afterFaultMarks, choices, secondChoice.id, "после отказа отмечен только выбранный в B вариант");

    const journalAfterFault = readNodeJournal();
    const unmarkedCopy = await readChooseMarksFromUnmarkedCopy(dialog, choices);
    assert.ok(
      unmarkedCopy.faultText.includes(fault.code) || unmarkedCopy.faultText.includes(fault.detail),
      "контрольная копия сохраняет текст ошибки",
    );
    assert.deepEqual(readNodeJournal(), journalAfterFault, "контрольная копия не меняет журнал");
    for (const mark of unmarkedCopy.marks) {
      assert.equal(mark.found, true, `контроль потери отметки: в копии найден вариант ${mark.id}`);
    }
    let lostMarkDetected = false;
    try {
      assertChooseMarks(unmarkedCopy, choices, secondChoice.id, "контроль потери отметки");
    } catch (error) {
      if (error?.code !== "ERR_ASSERTION") throw error;
      lostMarkDetected = true;
    }
    assert.equal(lostMarkDetected, true, "проверка выявляет потерю выбора при сохранённых тексте ошибки и журнале");
    assert.deepEqual(markedChoiceIds(unmarkedCopy, "accessibleSelected"), [], "в копии нет доступной отметки");
    assert.deepEqual(markedChoiceIds(unmarkedCopy, "visuallyMarked"), [], "в копии нет видимой отметки");
    assertChooseMarks(await readChooseMarks(dialog, choices), choices, secondChoice.id, "живая отметка B не снята контролем");

    await chooseOption(dialog, thirdChoice).click();
    const lastChoice = readNodeJournal().filter((e) => e.kind === "choice").at(-1);
    assert.equal(lastChoice?.requestId, requestB, "новый выбор после отказа связан только с requestId B");
    assert.equal(lastChoice?.choiceId, thirdChoice.id);
    assert.equal(choiceDispatchCount(readNodeJournal(), requestB, thirdChoice.id), 1, "после отказа новый выбор вызывает onChoice ровно один раз");
    assert.equal(choiceDispatchCount(readNodeJournal(), requestA, thirdChoice.id), 0, "новый выбор не уходит в запрос A");
    assertChooseMarks(await readChooseMarks(dialog, choices), choices, thirdChoice.id, "после отказа отмечен новый вариант B");
    await ownerResolveChoice(page, "recipient-a", requestB, { ok: true, value: { choiceId: thirdChoice.id } });

    const pubC = buildChoosePublication({ ...baseModel, version: pubB.version }, requestC);
    assert.equal(pubC.activeDialog.selectedChoiceId, undefined, "публикация повторного открытия не подставляет выбор");
    await ownerUpdate(page, "a", pubC);
    if (!(await dialog.isVisible())) {
      await a.getByRole("button", { name: CHOOSE_FIXTURE.callerLabel }).click();
    }
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.getByRole("heading").textContent(), CHOOSE_FIXTURE.title);
    assertChooseMarks(await readChooseMarks(dialog, choices), choices, null, "при повторном открытии отметки из B нет");
    } finally {
      choiceAutoResolve.enabled = false;
      drainHeldChoices();
    }
  });
});

test("UH-08", async (t) => {
  await withUiServer(t, async ({ page, origin, request, networkErrors }) => {
    for (const prefix of CATALOG_PREFIXES) {
      const response = await page.goto(`${origin}${prefix}index.html`);
      assert.equal(response?.status(), 200, prefix);
      await page.waitForFunction(() => document.documentElement.dataset.uiReady === "true");
    }

    for (const probe of FORBIDDEN_PROBE_PATHS) {
      for (const prefix of ["", "/factorio-ide"]) {
        const url = `${origin}${prefix}${probe}`;
        const response = await request.get(url);
        assert.ok(
          response.status() === 403 || response.status() === 404,
          `посторонний ресурс недоступен ${url}: HTTP ${response.status()}`,
        );
      }
    }

    for (const uiPrefix of SRC_UI_PREFIXES) {
      const url = `${origin}${uiPrefix}index.js`;
      const response = await request.get(url);
      assert.equal(
        response.status(),
        200,
        `разрешённый вход src/ui должен отдаваться HTTP 200: ${url} (фактически ${response.status()})`,
      );
    }

    const testLeak = await request.get(`${origin}/test/ui-component/ui/shell.test.mjs`);
    assert.equal(testLeak.status(), 404, "тестовые исходники /test/ не раздаются сервером каталога");
    for (const probe of FORBIDDEN_UI_TESTS_PATHS) {
      const response = await request.get(`${origin}${probe}`);
      assert.ok(
        response.status() === 403 || response.status() === 404,
        `ui/tests недоступен через каталог ${probe}: HTTP ${response.status()}`,
      );
    }
    assert.equal(networkErrors.some((line) => line.startsWith("worker")), false, "Worker не создаётся");
  });
});

test("UH-09", async (t) => {
  await withUiServer(t, async ({ page, origin, networkErrors }) => {
    try {
      await openCatalogDocument(page, origin);
      await mountDualShell(page, buildInitialPublication());
      const isolatedShellModuleUrl = await readIsolatedModuleUrl(page);
      assert.ok(isolatedShellModuleUrl.includes("/src/ui/index.js"), isolatedShellModuleUrl);

      choiceAutoResolve.enabled = true;
      for (const catalogPath of ["/ui/index.html", "/factorio-ide/ui/index.html"]) {
        await page.goto(`${origin}${catalogPath}`);
        await page.waitForFunction(() => document.documentElement.dataset.uiReady === "true");

        const section = page.locator('[data-ui="shell"]');
        assert.equal(await section.count(), 1, "в каталоге должна быть точка shell (иначе RED до 0200)");

        const scenario = section.locator("[data-shell-scenario]").first();
        const scenarioMeta = await scenario.evaluate((node) => {
          const requestId = node.dataset.requestId ?? node.getAttribute("data-request-id");
          const choiceId = node.dataset.choiceId ?? node.getAttribute("data-choice-id");
          if (!requestId || !choiceId) {
            throw new Error("сценарий каталога: нужны data-request-id и data-choice-id");
          }
          return { requestId, choiceId };
        });
        await scenario.click();
        const entriesBeforeApply = await page.evaluate(
          () => performance.getEntriesByType("resource").map((e) => e.name),
        );
        await section.locator("[data-shell-apply]").click();
        const catalogLoadedModuleUrl = await page.evaluate((before) => {
          const fresh = performance
            .getEntriesByType("resource")
            .filter((e) => e.name.includes("/src/ui/index.js") && !before.includes(e.name));
          const all = performance.getEntriesByType("resource").filter((e) => e.name.includes("/src/ui/index.js"));
          return (fresh.at(-1) ?? all.at(-1))?.name ?? null;
        }, entriesBeforeApply);
        const declaredModuleUrl = await section.evaluate((node) => node.dataset.moduleUrl ?? null);
        const catalogModuleUrl = catalogLoadedModuleUrl ?? declaredModuleUrl;
        assert.ok(catalogModuleUrl?.includes("/src/ui/index.js"), "каталог загружает тот же публичный модуль");
        assert.equal(
          moduleEntryPathname(catalogModuleUrl),
          moduleEntryPathname(isolatedShellModuleUrl),
          "изолированный стенд и каталог используют один адрес входа с учётом префикса",
        );
        const expectedLog = formatCatalogChoiceActionLog(scenarioMeta);
        const logText = await section.locator("[data-catalog-action-log]").textContent();
        assert.equal(logText?.trim(), expectedLog, "журнал каталога совпадает с действием сценария");

        await section.locator("[data-shell-reset]").click();
        assert.equal(await section.locator("[data-shell-title]").textContent(), SHELL_MODEL.title,
          "после сброса исходный вид");
      }

      const moduleLoads = await page.evaluate(() =>
        performance.getEntriesByType("resource")
          .filter((entry) => entry.name.includes("/src/ui/index.js"))
          .map((entry) => entry.name));
      assert.equal(new Set(moduleLoads).size <= 1, true, "нет второй реализации модуля");
      assert.deepEqual(networkErrors.filter((line) => line.includes("worker")), []);
    } finally {
      choiceAutoResolve.enabled = false;
      drainHeldChoices();
    }
  });
});
/** Открывает общий выбор и подтверждает пункт. Нативный select на страницах не используется. */

export async function chooseSelectIn(box, value) {
  await box.locator(".fl-selectbox__control").click();
  await box.locator(`[role="option"][data-value="${value}"]`).click();
}

export async function chooseSelect(page, id, value) {
  await chooseSelectIn(page.locator(`#${id}`), value);
}

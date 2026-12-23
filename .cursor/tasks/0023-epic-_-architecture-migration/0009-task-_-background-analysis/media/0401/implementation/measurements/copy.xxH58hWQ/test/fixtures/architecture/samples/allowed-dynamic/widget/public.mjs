const locale = "ru";
export async function loadLocaleBundle() {
  return import(`../locales/${locale}.mjs`);
}
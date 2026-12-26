/** Именованные входы оболочки и диалогов (только данные, без логики продукта). */

export const SKIP_LINK_LABEL = "Перейти к содержимому";

export const SHELL_MODEL = {
  title: "Проект «Станции»",
  status: "Готово к редактированию",
  skipLinkTarget: "shell-main",
  menuSummaryLabel: "Меню",
};

export const CONFIRM_FIXTURE = {
  requestId: "confirm-leave-draft-7b2c",
  /** Кнопка-значок: доступное имя совпадает с подписью сценария. */
  callerLabel: "Покинуть черновик",
  callerDescription: "Значок предупреждения в строке проекта",
  title: "Уйти без сохранения?",
  description: "Несохранённый текст будет потерян.",
  safeChoiceLabel: "Отмена",
  dangerChoiceLabel: "Уйти",
  dialogCloseLabel: "Закрыть диалог",
};

export const CHOOSE_FIXTURE = {
  requestId: "choose-slot-91aa",
  callerLabel: "Выбрать носитель",
  callerDescription: "Строка проекта с вариантами сохранения",
  title: "Куда сохранить копию?",
  description: "Подтвердите выбор. Повтор не должен записывать действие дважды.",
  choices: [
    { id: "local", label: "Локально" },
    { id: "drive", label: "Облако" },
    { id: "skip", label: "Пропустить" },
  ],
};

export const FAILURE_FIXTURE = {
  requestId: "failure-save-4d01",
  callerLabel: "Сохранить схему",
  title: "Сохранение недоступно",
  description: "Носитель отклонил запись.",
  reason: "quota-exceeded",
  observerNote: "Наблюдатель фиксирует причину и возвращает к вводу без побочного эффекта.",
};

export const XSS_TITLE = '<img src=x onerror="confirm(1)"> «кавычки» & амперсанд';
export const XSS_STATUS = 'Статус <script>alert(1)</script> "тест"';

/** Формат журнала каталога shell (0200): точное действие после apply. */
export function formatCatalogChoiceActionLog({ requestId, choiceId }) {
  return `onChoice requestId=${requestId} choiceId=${choiceId}`;
}

/** Начальная публикация для mount(model) — сценарии confirm/choose вшиты в модель. */
export function buildInitialPublication(overrides = {}) {
  return {
    version: 1,
    ...SHELL_MODEL,
    projectState: "draft-unsaved",
    confirm: { ...CONFIRM_FIXTURE },
    choose: { ...CHOOSE_FIXTURE, choices: CHOOSE_FIXTURE.choices.map((c) => ({ ...c })) },
    ...overrides,
  };
}

/** Публикация выбора для update(publication) — новый запрос B при удержанном A. */
export function buildChoosePublication(base, requestId, extra = {}) {
  const version = (base.version ?? 1) + 1;
  return {
    ...base,
    version,
    activeDialog: {
      type: "choose",
      requestId,
      title: CHOOSE_FIXTURE.title,
      description: CHOOSE_FIXTURE.description,
      choices: CHOOSE_FIXTURE.choices.map((c) => ({ ...c })),
      ...extra,
    },
  };
}
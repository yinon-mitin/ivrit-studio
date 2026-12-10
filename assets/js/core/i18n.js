// Interface strings in English and Russian. Pure, no DOM.

export const LANGS = ['en', 'ru'];

/** @type {Record<string, { en: string, ru: string }>} */
export const STRINGS = {
  contents: { en: 'Contents', ru: 'Содержание' },
  parts: { en: 'Parts', ru: 'Части' },
  onThisPage: { en: 'On this page', ru: 'На этой странице' },
  columnHebrew: { en: 'Hebrew', ru: 'Иврит' },
  columnSound: { en: 'Sound', ru: 'Звук' },
  columnName: { en: 'Name', ru: 'Название' },
  formSingular: { en: 'Singular', ru: 'Ед. ч.' },
  formPlural: { en: 'Plural', ru: 'Мн. ч.' },
  formMasculine: { en: 'Masc.', ru: 'М. р.' },
  formFeminine: { en: 'Fem.', ru: 'Ж. р.' },
  tagMasculine: { en: 'm.', ru: 'м.' },
  tagFeminine: { en: 'f.', ru: 'ж.' },
  search: { en: 'Search', ru: 'Поиск' },
  hide: { en: 'Hide translations', ru: 'Скрыть перевод' },
  speak: { en: 'Listen: {word}', ru: 'Прослушать: {word}' },
  reveal: { en: 'Show translation', ru: 'Показать перевод' },
  pagePosition: { en: 'Page position', ru: 'Положение на странице' },
  sections: { en: 'Sections', ru: 'Разделы' },
  searchLabel: { en: 'Search Hebrew, reading or translation', ru: 'Поиск по ивриту, чтению или переводу' },
  searchPlaceholder: { en: 'Search…', ru: 'Поиск…' },
  searchFor: { en: '{count} for “{query}”', ru: '{count} по запросу «{query}»' },
  searchNone: { en: 'Nothing found for “{query}”.', ru: 'По запросу «{query}» ничего не найдено.' },
  searchOpen: { en: 'Open in {part}', ru: 'Открыть в разделе «{part}»' },
  theme: { en: 'Theme: {value}', ru: 'Тема: {value}' },
  themeSystem: { en: 'Auto', ru: 'Авто' },
  themeLight: { en: 'Light', ru: 'Светлая' },
  themeDark: { en: 'Dark', ru: 'Тёмная' },
  language: { en: 'Language of the site and translations', ru: 'Язык сайта и переводов' },
  nikud: { en: 'Nikud', ru: 'Огласовки' },
  installLabel: { en: 'Install the app', ru: 'Установка приложения' },
  installText: { en: 'Install Ivrit Studio on your phone for quick access.', ru: 'Установите Ivrit Studio на телефон для быстрого доступа.' },
  installIos: { en: 'To install: tap Share, then “Add to Home Screen”.', ru: 'Чтобы установить: нажмите «Поделиться», затем «На экран “Домой”».' },
  installAction: { en: 'Install', ru: 'Установить' },
  installLater: { en: 'Not now', ru: 'Не сейчас' },
  installGotIt: { en: 'Got it', ru: 'Понятно' },
  backToTop: { en: 'Back to top', ru: 'Наверх' },
  sourceOnGithub: { en: 'Source on GitHub', ru: 'Исходный код на GitHub' },
  reviewTitle: { en: 'Dictionary review', ru: 'Проверка словаря' },
  reviewIntro: {
    en: 'Check the Hebrew of every entry, with and without nikud. Entries already verified count as checked; new and changed ones are gathered in the button below. Marks are kept in this browser; when you are done, export them and send the file.',
    ru: 'Проверьте иврит каждой записи с огласовками и без них. Уже проверенные записи засчитаны; новые и изменённые собраны под кнопкой ниже. Отметки хранятся в этом браузере; закончив, экспортируйте их и пришлите файл.',
  },
  reviewTotals: { en: '{done} of {total} checked · {fix} to fix', ru: 'Проверено {done} из {total} · на правку: {fix}' },
  reviewSectionCounts: { en: '{ok} correct · {fix} to fix · {left} left', ru: 'верно: {ok} · на правку: {fix} · осталось: {left}' },
  reviewExport: { en: 'Export marks', ru: 'Экспорт отметок' },
  reviewAllSections: { en: 'All sections', ru: 'Все разделы' },
  reviewNextSection: { en: 'Next section', ru: 'Следующий раздел' },
  reviewPosition: { en: '{n} of {total}', ru: '{n} из {total}' },
  reviewWithNikud: { en: 'With nikud', ru: 'С огласовками' },
  reviewWithoutNikud: { en: 'Without nikud', ru: 'Без огласовок' },
  reviewOk: { en: 'Correct', ru: 'Верно' },
  reviewFix: { en: 'Needs a fix', ru: 'Нужна правка' },
  reviewComment: { en: 'What to fix', ru: 'Что исправить' },
  reviewPrevious: { en: 'Previous', ru: 'Назад' },
  reviewNext: { en: 'Next', ru: 'Дальше' },
  reviewKeys: { en: 'Keys: 1 correct · 2 needs a fix · ← → move', ru: 'Клавиши: 1 верно · 2 нужна правка · ← → перейти' },
  reviewMarkedOk: { en: 'Marked correct', ru: 'Отмечено: верно' },
  reviewMarkedFix: { en: 'Marked: needs a fix', ru: 'Отмечено: нужна правка' },
  reviewUnmarked: { en: 'Not checked yet', ru: 'Ещё не проверено' },
  reviewDone: { en: 'Every entry of this section is checked.', ru: 'Все записи этого раздела проверены.' },
  reviewChangedCount: { en: '{changed} to check again', ru: 'проверить снова: {changed}' },
  reviewChanged: { en: 'Changed since your mark: please check it again.', ru: 'Изменено после вашей отметки: проверьте снова.' },
  reviewYourComment: { en: 'Your comment: {comment}', ru: 'Ваш комментарий: {comment}' },
  reviewCommentHint: { en: 'Write what is wrong: a fix without a comment is hard to find.', ru: 'Напишите, что не так: правку без комментария трудно найти.' },
  reviewClear: { en: 'Remove mark', ru: 'Снять отметку' },
  reviewMarkRest: { en: 'Mark the remaining {n} correct', ru: 'Отметить оставшиеся ({n}) как верные' },
  reviewVerified: { en: 'Already verified', ru: 'Уже проверено' },
  reviewAllChecked: { en: 'Nothing new to check: every entry is checked or marked.', ru: 'Нового для проверки нет: все записи проверены или отмечены.' },
  reviewImport: { en: 'Load a report', ru: 'Загрузить отчёт' },
  reviewImported: { en: 'Report loaded: {n} marks added.', ru: 'Отчёт загружен, добавлено отметок: {n}.' },
  reviewImportError: { en: 'This file is not a review report.', ru: 'Этот файл не отчёт проверки.' },
  reviewQueue: { en: 'Check what changed and what is new ({n})', ru: 'Проверить изменённое и новое ({n})' },
  reviewQueueTitle: { en: 'Changed and new', ru: 'Изменённое и новое' },
  reviewConfirmSeen: { en: 'Mark the {n} entries seen last time without a mark as correct', ru: 'Отметить верными записи, просмотренные в прошлый раз без отметки ({n})' },
  reviewSectionEnd: { en: 'End of the section: {n} not checked yet.', ru: 'Конец раздела: не проверено записей: {n}.' },
  loadError: { en: 'Could not load: {detail}', ru: 'Не удалось загрузить: {detail}' },
};

/**
 * An interface string with `{name}` placeholders filled; the key itself when it is unknown.
 * @param {string} key
 * @param {'en' | 'ru'} lang
 * @param {Record<string, string>} [params]
 * @returns {string}
 */
export function t(key, lang, params = {}) {
  const text = STRINGS[key]?.[lang];
  if (text === undefined) return key;
  return text.replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match);
}

/**
 * A `{ en, ru }` text from the data in the given language, falling back to English.
 * @param {{ en: string, ru?: string }} text
 * @param {'en' | 'ru'} lang
 * @returns {string}
 */
export function localized(text, lang) {
  return text[lang] ?? text.en;
}

/** Counted nouns by plural category (Intl.PluralRules). */
const NOUNS = {
  entry: {
    en: { one: 'entry', other: 'entries' },
    ru: { one: 'запись', few: 'записи', many: 'записей', other: 'записи' },
  },
  result: {
    en: { one: 'result', other: 'results' },
    ru: { one: 'результат', few: 'результата', many: 'результатов', other: 'результата' },
  },
};

/**
 * @param {number} count
 * @param {keyof NOUNS} noun
 * @param {'en' | 'ru'} lang
 * @returns {string}
 */
function countNoun(count, noun, lang) {
  const forms = NOUNS[noun][lang];
  return `${count} ${forms[new Intl.PluralRules(lang).select(count)] ?? forms.other}`;
}

/**
 * "31 entries" / "31 запись", with the language's plural rules.
 * @param {number} count
 * @param {'en' | 'ru'} lang
 * @returns {string}
 */
export const countEntries = (count, lang) => countNoun(count, 'entry', lang);

/**
 * "5 results" / "5 результатов", with the language's plural rules.
 * @param {number} count
 * @param {'en' | 'ru'} lang
 * @returns {string}
 */
export const countResults = (count, lang) => countNoun(count, 'result', lang);

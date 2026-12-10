// The teacher's review screen (SPEC Review), opened at #/review. A list of sections with their progress,
// and per section one card per entry: the Hebrew with and without nikud, the reading and translations,
// "Correct" / "Needs a fix" with a comment. Marks live in this browser (storage.js); "Export marks"
// saves them as a file. What is stored and exported is decided by core/review.js; this file draws.
import { loadSection } from '../loader.js';
import { t, localized, countEntries } from '../core/i18n.js';
import {
  parseReviewState, markEntry, clearMark, markStatus, entryLines, sectionProgress, nextUnmarked, markRestOk, buildExport, exportFileName,
  markSeen, entriesToCheck, seenUnmarked, confirmSeen, importReview,
} from '../core/review.js';
import { REVIEW_QUEUE } from '../core/content.js';
import { readItem, writeItem } from '../storage.js';
import { el, hebrew, downloadFile } from '../views/dom.js';

const KEY = 'ivrit-studio:review';
const FORM_LABELS = { ms: 'formMasculine', fs: 'formFeminine', mp: 'formMasculine', fp: 'formFeminine' };
const PLURAL_FORMS = new Set(['mp', 'fp']);

/** Adds the stylesheet of this screen once; resolves when it has loaded (or failed: the screen still works, plainly). */
function loadStyles() {
  if (document.getElementById('review-css')) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.id = 'review-css';
    link.rel = 'stylesheet';
    link.href = 'assets/css/review.css';
    link.addEventListener('load', resolve);
    link.addEventListener('error', resolve);
    document.head.append(link);
  });
}

/**
 * @param {{ parts: Array<{ sections: string[] }> }} index
 * @param {{ section: string | null, queue?: true }} route
 * @param {{ lang: 'en' | 'ru' }} options
 * @returns {Promise<HTMLElement>}
 */
export async function renderReview(index, route, { lang }) {
  const [sections] = await Promise.all([Promise.all(index.parts.flatMap((part) => part.sections).map(loadSection)), loadStyles()]);
  let state = parseReviewState(readItem(KEY));
  const save = (next) => {
    state = next;
    writeItem(KEY, JSON.stringify(state));
  };
  const exportMarks = () => downloadFile(exportFileName(Date.now()), `${JSON.stringify(buildExport(state, sections, Date.now()), null, 2)}\n`, 'application/json');
  const context = { lang, getState: () => state, save, exportMarks };
  if (route.queue) {
    // A later round: the entries changed since their mark and the new ones, from every section.
    const queue = entriesToCheck(sections, state);
    const view = { id: REVIEW_QUEUE, title: { en: t('reviewQueueTitle', 'en'), ru: t('reviewQueueTitle', 'ru') }, items: queue.map(({ item }) => item) };
    return renderCards(view, sections, { ...context, sectionOf: new Map(queue.map(({ section, item }) => [item.id, section])) });
  }
  const section = sections.find((s) => s.id === route.section);
  return section ? renderCards(section, sections, context) : renderList(sections, context);
}

/** @param {string} label @param {() => void} onClick @param {string} [className] */
function button(label, onClick, className = 'control') {
  const node = /** @type {HTMLButtonElement} */ (el('button', className, label));
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** "3 correct · 1 to fix · 5 left", with "· 2 to check again" when some entries changed since their mark. */
function countsText(progress, lang) {
  const counts = t('reviewSectionCounts', lang, { ok: progress.ok, fix: progress.fix, left: progress.left });
  return progress.changed > 0 ? `${counts} · ${t('reviewChangedCount', lang, { changed: progress.changed })}` : counts;
}

/**
 * What a later round starts from: loading an earlier report, the queue of changed and new entries,
 * and confirming at once what was seen before without a mark.
 */
function renderRound(sections, { lang, getState, save, refill }) {
  const round = el('div', 'review-round');
  const status = el('p', 'review-round-status');
  status.setAttribute('role', 'status');
  const input = /** @type {HTMLInputElement} */ (el('input', ''));
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    let message;
    try {
      const { state, marks } = importReview(getState(), JSON.parse(await file.text()), sections);
      save(state);
      message = t('reviewImported', lang, { n: marks });
    } catch {
      message = t('reviewImportError', lang);
    }
    refill(message);
  });
  // What is new or changed comes first: the main way in once most entries are checked.
  const todo = el('div', 'review-todo');
  const queue = entriesToCheck(sections, getState()).length;
  if (queue > 0) {
    const link = el('a', 'control review-queue', t('reviewQueue', lang, { n: queue }));
    link.href = `#/review/${REVIEW_QUEUE}`;
    todo.append(link);
  } else {
    todo.append(el('p', 'review-all-checked', t('reviewAllChecked', lang)));
  }
  const actions = el('div', 'review-actions');
  actions.append(button(t('reviewImport', lang), () => input.click()), input);
  const seen = seenUnmarked(sections, getState()).length;
  if (seen > 0) {
    actions.append(button(t('reviewConfirmSeen', lang, { n: seen }), () => {
      save(confirmSeen(sections, getState(), Date.now()));
      refill(t('reviewMarkedOk', lang));
    }, 'control review-confirm-seen'));
  }
  round.append(todo, actions, status);
  return { round, status };
}

/** The list of sections: how far each is, the later round and the export. */
function renderList(sections, context) {
  const screen = el('section', 'review');
  screen.dataset.screen = 'review';
  /** Draws the list again (after a report is loaded or entries confirmed), saying what happened. */
  const refill = (message) => {
    screen.replaceChildren(...fillList(sections, { ...context, refill }).childNodes);
    const status = screen.querySelector('.review-round-status');
    if (status) status.textContent = message;
    screen.querySelector('.review-round .control')?.focus();
  };
  screen.append(...fillList(sections, { ...context, refill }).childNodes);
  return screen;
}

/** The content of the list screen, in a throwaway element. */
function fillList(sections, { lang, getState, save, exportMarks, refill }) {
  const screen = el('div', '');
  const totals = { total: 0, ok: 0, fix: 0, changed: 0, left: 0 };
  const list = el('ol', 'review-sections');
  for (const section of sections) {
    const progress = sectionProgress(section.items, getState());
    for (const key of Object.keys(totals)) totals[key] += progress[key];
    const link = el('a', 'review-section');
    link.href = `#/review/${section.id}`;
    link.dataset.section = section.id;
    if (progress.left + progress.changed === 0) link.dataset.done = '';
    const bar = el('span', 'review-bar');
    bar.setAttribute('aria-hidden', 'true');
    bar.style.setProperty('--ok', `${(progress.ok / progress.total) * 100}%`);
    bar.style.setProperty('--fix', `${(progress.fix / progress.total) * 100}%`);
    link.append(
      el('span', 'review-section-title', localized(section.title, lang)),
      el('span', 'review-section-size', countEntries(progress.total, lang)),
      el('span', 'review-section-counts', countsText(progress, lang)),
      bar,
    );
    const item = el('li', '');
    item.append(link);
    list.append(item);
  }
  const done = totals.ok + totals.fix;
  const changed = totals.changed > 0 ? ` · ${t('reviewChangedCount', lang, { changed: totals.changed })}` : '';
  const summary = el('p', 'review-totals', `${t('reviewTotals', lang, { done, total: totals.total, fix: totals.fix })}${changed}`);
  summary.dataset.totals = '';
  const head = el('div', 'review-head');
  head.append(el('h2', 'review-title', t('reviewTitle', lang)), el('p', 'review-intro', t('reviewIntro', lang)), summary, button(t('reviewExport', lang), exportMarks, 'control review-export'));
  screen.append(head, renderRound(sections, { lang, getState, save, refill }).round, list);
  return screen;
}

/** One Hebrew spelling of the entry, with and without nikud; a related word with its meaning. */
function renderLine(line, lang) {
  const row = el('div', 'review-line');
  row.dataset.kind = line.kind;
  if (line.label || line.meaning) {
    const labels = { form: FORM_LABELS[line.label] && `${t(FORM_LABELS[line.label], lang)}${PLURAL_FORMS.has(line.label) ? ' ×' : ''}`, variant: line.label === 'f' ? t('tagFeminine', lang) : t('tagMasculine', lang), related: line.label };
    const label = el('span', 'review-line-label', labels[line.kind] ?? line.label);
    if (line.meaning) {
      const ru = el('span', '', line.meaning.ru);
      ru.lang = 'ru';
      label.append(`${line.label ? ' · ' : ''}${line.meaning.en} · `, ru);
    }
    row.append(label);
  }
  const withNikud = el('div', 'review-cell');
  withNikud.append(el('span', 'review-cap', t('reviewWithNikud', lang)), hebrew('span', 'review-he', line.he));
  const without = el('div', 'review-cell');
  without.append(el('span', 'review-cap', t('reviewWithoutNikud', lang)), hebrew('span', 'review-he', line.plain));
  row.append(withNikud, without);
  return row;
}

/**
 * The cards of one section (or of the queue of a later round: then `sectionOf` names each entry's
 * section), one entry at a time.
 */
function renderCards(section, sections, { lang, getState, save, exportMarks, sectionOf }) {
  const items = section.items;
  const screen = el('section', 'review');
  screen.dataset.screen = 'review-section';
  screen.dataset.section = section.id;
  const first = nextUnmarked(items, getState(), -1);
  let index = first === -1 ? 0 : first;

  const body = el('div', 'review-body');
  const status = el('p', 'visually-hidden');
  status.setAttribute('role', 'status');
  const back = el('a', 'review-back', `← ${t('reviewAllSections', lang)}`);
  back.href = '#/review';
  const head = el('div', 'review-head');
  head.append(back, el('h2', 'review-title', localized(section.title, lang)));
  screen.append(head, body, el('p', 'review-keys', t('reviewKeys', lang)), status);

  /**
   * Marks the current entry. The same verdict again takes the mark back, unless it has a comment:
   * then it only means "done here" and moves on, so a comment is never lost by a second press.
   */
  function mark(verdict) {
    const item = items[index];
    const current = getState().marks[item.id];
    if (markStatus(current, item) === verdict) {
      if (current?.comment) {
        go(index + 1);
        return;
      }
      save(clearMark(getState(), item.id));
      draw();
      return;
    }
    save(markEntry(getState(), item, verdict, current?.comment ?? '', Date.now()));
    if (verdict === 'ok') go(index + 1);
    else {
      draw();
      body.querySelector('textarea')?.focus();
    }
  }

  function go(to) {
    index = Math.max(0, Math.min(items.length, to));
    draw();
  }

  function drawDone() {
    const progress = sectionProgress(items, getState());
    const next = sectionOf ? null : sections[sections.indexOf(section) + 1];
    const open = progress.left + progress.changed;
    const message = open > 0 ? t('reviewSectionEnd', lang, { n: open }) : t('reviewDone', lang);
    const done = el('div', 'review-done');
    done.append(el('p', '', message), el('p', 'review-section-counts', countsText(progress, lang)));
    const actions = el('div', 'review-actions');
    if (progress.left > 0) {
      actions.append(button(t('reviewMarkRest', lang, { n: progress.left }), () => {
        save(markRestOk(items, getState(), Date.now()));
        drawDone();
        body.querySelector('button')?.focus();
      }, 'control review-rest'));
    }
    actions.append(button(t('reviewPrevious', lang), () => go(items.length - 1)));
    const all = el('a', 'control', t('reviewAllSections', lang));
    all.href = '#/review';
    actions.append(all);
    if (next) {
      const link = el('a', 'control', t('reviewNextSection', lang));
      link.href = `#/review/${next.id}`;
      actions.append(link);
    }
    actions.append(button(t('reviewExport', lang), exportMarks));
    done.append(actions);
    body.replaceChildren(done);
    status.textContent = message;
  }

  function draw() {
    if (index >= items.length) {
      drawDone();
      return;
    }
    const item = items[index];
    if (!getState().seen.includes(item.id)) save(markSeen(getState(), item.id));
    const current = getState().marks[item.id];
    const state = markStatus(current, item);
    const card = el('article', 'review-card');
    card.dataset.verdict = state;
    const progress = sectionProgress(items, getState());
    const position = el('p', 'review-position', t('reviewPosition', lang, { n: index + 1, total: items.length }));
    position.dataset.position = '';
    const counts = el('span', 'review-section-counts', countsText(progress, lang));
    const where = el('div', 'review-where');
    where.append(position, counts);
    if (sectionOf) where.append(el('span', 'review-from', localized(sectionOf.get(item.id).title, lang)));

    const lines = el('div', 'review-lines');
    lines.append(...entryLines(item).map((line) => renderLine(line, lang)));

    const meaning = el('p', 'review-meaning');
    meaning.append(el('span', 'review-translit', item.translit), ` · ${item.en} · `, el('span', '', item.ru));
    const verdicts = el('div', 'review-verdicts');
    const ok = button(t('reviewOk', lang), () => mark('ok'), 'control review-ok');
    ok.setAttribute('aria-pressed', String(state === 'ok'));
    const fix = button(t('reviewFix', lang), () => mark('fix'), 'control review-fix');
    fix.setAttribute('aria-pressed', String(state === 'fix'));
    verdicts.append(ok, fix);
    card.append(where);
    if (state === 'verified') card.append(el('p', 'review-verified', `✓ ${t('reviewVerified', lang)}`));
    if (state === 'changed') {
      const changed = el('div', 'review-changed');
      changed.append(el('p', '', t('reviewChanged', lang)));
      if (current.comment) changed.append(el('p', 'review-old-comment', t('reviewYourComment', lang, { comment: current.comment })));
      card.append(changed);
    }
    card.append(lines, meaning);
    if (item.note) card.append(el('p', 'review-note', localized(item.note, lang)));
    card.append(verdicts);
    if (state === 'fix') {
      const label = el('label', 'review-comment');
      label.append(el('span', '', t('reviewComment', lang)));
      const field = /** @type {HTMLTextAreaElement} */ (el('textarea', ''));
      field.rows = 3;
      field.value = current.comment;
      const hint = el('p', 'review-hint', t('reviewCommentHint', lang));
      hint.hidden = field.value.trim() !== '';
      field.addEventListener('input', () => {
        save(markEntry(getState(), item, 'fix', field.value, Date.now()));
        hint.hidden = field.value.trim() !== '';
      });
      // Ctrl+Enter: done with the comment, next entry.
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          go(index + 1);
        }
      });
      label.append(field);
      card.append(label, hint);
    } else if (state === 'ok' && current.comment) {
      card.append(el('p', 'review-old-comment', t('reviewYourComment', lang, { comment: current.comment })));
    }
    const nav = el('div', 'review-actions');
    const previous = button(t('reviewPrevious', lang), () => go(index - 1));
    previous.disabled = index === 0;
    nav.append(previous, button(t('reviewNext', lang), () => go(index + 1)));
    if (current) nav.append(button(t('reviewClear', lang), () => {
      save(clearMark(getState(), item.id));
      draw();
    }, 'control review-clear'));
    card.append(nav);
    body.replaceChildren(card);
    const said = { ok: 'reviewMarkedOk', fix: 'reviewMarkedFix', changed: 'reviewChanged', none: 'reviewUnmarked', verified: 'reviewVerified' };
    status.textContent = t(said[state], lang);
  }

  /** 1 / 2 mark; ← / → move to the previous / next entry (the buttons sit in that order, left to right). */
  function onKey(event) {
    if (!screen.isConnected) {
      document.removeEventListener('keydown', onKey);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
    if (index >= items.length) return;
    if (event.key === '1') mark('ok');
    else if (event.key === '2') mark('fix');
    else if (event.key === 'ArrowLeft') go(index - 1);
    else if (event.key === 'ArrowRight') go(index + 1);
    else return;
    event.preventDefault();
  }
  document.addEventListener('keydown', onKey);
  draw();
  return screen;
}

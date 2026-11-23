// The teacher's review screen (SPEC Review), opened at #/review. A list of sections with their progress,
// and per section one card per entry: the Hebrew with and without nikud, the reading and translations,
// "Correct" / "Needs a fix" with a comment. Marks live in this browser (storage.js); "Export marks"
// saves them as a file. What is stored and exported is decided by core/review.js; this file draws.
import { loadSection } from '../loader.js';
import { t, localized, countEntries } from '../core/i18n.js';
import {
  parseReviewState, setMark, clearMark, entryLines, sectionProgress, nextUnmarked, buildExport, exportFileName,
} from '../core/review.js';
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
 * @param {{ section: string | null }} route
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
  const section = sections.find((s) => s.id === route.section);
  return section
    ? renderCards(section, sections, { lang, getState: () => state, save, exportMarks })
    : renderList(sections, { lang, getState: () => state, exportMarks });
}

/** @param {string} label @param {() => void} onClick @param {string} [className] */
function button(label, onClick, className = 'control') {
  const node = /** @type {HTMLButtonElement} */ (el('button', className, label));
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** The list of sections: how far each is, and the export. */
function renderList(sections, { lang, getState, exportMarks }) {
  const screen = el('section', 'review');
  screen.dataset.screen = 'review';
  const totals = { total: 0, ok: 0, fix: 0, left: 0 };
  const list = el('ol', 'review-sections');
  for (const section of sections) {
    const progress = sectionProgress(section.items, getState());
    for (const key of Object.keys(totals)) totals[key] += progress[key];
    const link = el('a', 'review-section');
    link.href = `#/review/${section.id}`;
    link.dataset.section = section.id;
    const bar = el('span', 'review-bar');
    bar.setAttribute('aria-hidden', 'true');
    bar.style.setProperty('--ok', `${(progress.ok / progress.total) * 100}%`);
    bar.style.setProperty('--fix', `${(progress.fix / progress.total) * 100}%`);
    link.append(
      el('span', 'review-section-title', localized(section.title, lang)),
      el('span', 'review-section-size', countEntries(progress.total, lang)),
      el('span', 'review-section-counts', t('reviewSectionCounts', lang, { ok: progress.ok, fix: progress.fix, left: progress.left })),
      bar,
    );
    const item = el('li', '');
    item.append(link);
    list.append(item);
  }
  const done = totals.ok + totals.fix;
  const summary = el('p', 'review-totals', t('reviewTotals', lang, { done, total: totals.total, fix: totals.fix }));
  summary.dataset.totals = '';
  const head = el('div', 'review-head');
  head.append(el('h2', 'review-title', t('reviewTitle', lang)), el('p', 'review-intro', t('reviewIntro', lang)), summary, button(t('reviewExport', lang), exportMarks, 'control review-export'));
  screen.append(head, list);
  return screen;
}

/** One Hebrew spelling of the entry, with and without nikud. */
function renderLine(line, lang) {
  const row = el('div', 'review-line');
  row.dataset.kind = line.kind;
  if (line.label) {
    const labels = { form: FORM_LABELS[line.label] && `${t(FORM_LABELS[line.label], lang)}${PLURAL_FORMS.has(line.label) ? ' ×' : ''}`, variant: line.label === 'f' ? t('tagFeminine', lang) : t('tagMasculine', lang), related: line.label };
    row.append(el('span', 'review-line-label', labels[line.kind] ?? line.label));
  }
  const withNikud = el('div', 'review-cell');
  withNikud.append(el('span', 'review-cap', t('reviewWithNikud', lang)), hebrew('span', 'review-he', line.he));
  const without = el('div', 'review-cell');
  without.append(el('span', 'review-cap', t('reviewWithoutNikud', lang)), hebrew('span', 'review-he', line.plain));
  row.append(withNikud, without);
  return row;
}

/** The cards of one section, one entry at a time. */
function renderCards(section, sections, { lang, getState, save, exportMarks }) {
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

  /** Marks the current entry; the same verdict again takes the mark back. */
  function mark(verdict) {
    const item = items[index];
    const current = getState().marks[item.id];
    save(current?.verdict === verdict ? clearMark(getState(), item.id) : setMark(getState(), item.id, verdict, current?.comment ?? '', Date.now()));
    const after = getState().marks[item.id]?.verdict;
    if (after === 'ok') go(index + 1);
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
    const next = sections[sections.indexOf(section) + 1];
    const done = el('div', 'review-done');
    done.append(el('p', '', t('reviewDone', lang)), el('p', 'review-section-counts', t('reviewSectionCounts', lang, { ok: progress.ok, fix: progress.fix, left: progress.left })));
    const actions = el('div', 'review-actions');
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
    status.textContent = t('reviewDone', lang);
  }

  function draw() {
    if (index >= items.length) {
      drawDone();
      return;
    }
    const item = items[index];
    const current = getState().marks[item.id];
    const card = el('article', 'review-card');
    card.dataset.verdict = current?.verdict ?? 'none';
    const progress = sectionProgress(items, getState());
    const position = el('p', 'review-position', t('reviewPosition', lang, { n: index + 1, total: items.length }));
    position.dataset.position = '';
    const counts = el('span', 'review-section-counts', t('reviewSectionCounts', lang, { ok: progress.ok, fix: progress.fix, left: progress.left }));
    const where = el('div', 'review-where');
    where.append(position, counts);

    const lines = el('div', 'review-lines');
    lines.append(...entryLines(item).map((line) => renderLine(line, lang)));

    const meaning = el('p', 'review-meaning');
    meaning.append(el('span', 'review-translit', item.translit), ` · ${item.en} · `, el('span', '', item.ru));
    const verdicts = el('div', 'review-verdicts');
    const ok = button(t('reviewOk', lang), () => mark('ok'), 'control review-ok');
    ok.setAttribute('aria-pressed', String(current?.verdict === 'ok'));
    const fix = button(t('reviewFix', lang), () => mark('fix'), 'control review-fix');
    fix.setAttribute('aria-pressed', String(current?.verdict === 'fix'));
    verdicts.append(ok, fix);
    card.append(where, lines, meaning);
    if (item.note) card.append(el('p', 'review-note', localized(item.note, lang)));
    card.append(verdicts);
    if (current?.verdict === 'fix') {
      const label = el('label', 'review-comment');
      label.append(el('span', '', t('reviewComment', lang)));
      const field = /** @type {HTMLTextAreaElement} */ (el('textarea', ''));
      field.rows = 3;
      field.value = current.comment;
      field.addEventListener('input', () => save(setMark(getState(), item.id, 'fix', field.value, Date.now())));
      // Ctrl+Enter: done with the comment, next entry.
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          go(index + 1);
        }
      });
      label.append(field);
      card.append(label);
    }
    const nav = el('div', 'review-actions');
    const previous = button(t('reviewPrevious', lang), () => go(index - 1));
    previous.disabled = index === 0;
    nav.append(previous, button(t('reviewNext', lang), () => go(index + 1)));
    card.append(nav);
    body.replaceChildren(card);
    status.textContent = current ? t(current.verdict === 'ok' ? 'reviewMarkedOk' : 'reviewMarkedFix', lang) : t('reviewUnmarked', lang);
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

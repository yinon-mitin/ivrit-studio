// The teacher's review of the dictionary (SPEC Review): what she marks, and the file she exports. Pure, no DOM.
import { stripNikud } from './hebrew.js';

export const REVIEW_VERDICTS = ['ok', 'fix'];

/** @typedef {{ verdict: 'ok' | 'fix', comment: string, at: number }} Mark */
/** @typedef {{ version: 1, marks: Record<string, Mark> }} ReviewState */

/** @returns {ReviewState} */
export const defaultReviewState = () => ({ version: 1, marks: {} });

/**
 * The review from its stored JSON. Broken values fall back to an empty review, invalid marks are
 * dropped one by one, so a bad stored value never loses the good ones; unknown fields are dropped.
 * @param {string | null} stored
 * @returns {ReviewState}
 */
export function parseReviewState(stored) {
  let value;
  try {
    value = JSON.parse(stored ?? 'null');
  } catch {
    return defaultReviewState();
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return defaultReviewState();
  const marks = {};
  const raw = typeof value.marks === 'object' && value.marks !== null ? value.marks : {};
  for (const [id, mark] of Object.entries(raw)) {
    if (typeof mark !== 'object' || mark === null || !REVIEW_VERDICTS.includes(mark.verdict)) continue;
    marks[id] = {
      verdict: mark.verdict,
      comment: typeof mark.comment === 'string' ? mark.comment : '',
      at: Number.isFinite(mark.at) && mark.at >= 0 ? mark.at : 0,
    };
  }
  return { version: 1, marks };
}

/**
 * The review with a verdict for an entry; only a "fix" keeps its (trimmed) comment.
 * @param {ReviewState} state
 * @param {string} id
 * @param {'ok' | 'fix'} verdict
 * @param {string} comment
 * @param {number} now
 * @returns {ReviewState}
 */
export function setMark(state, id, verdict, comment, now) {
  if (!REVIEW_VERDICTS.includes(verdict)) throw new Error(`unknown verdict: ${verdict}`);
  return {
    ...state,
    marks: { ...state.marks, [id]: { verdict, comment: verdict === 'fix' ? comment.trim() : '', at: now } },
  };
}

/**
 * @param {ReviewState} state
 * @param {string} id
 * @returns {ReviewState}
 */
export function clearMark(state, id) {
  const { [id]: removed, ...marks } = state.marks;
  return { ...state, marks };
}

/**
 * Every Hebrew spelling an entry has, each with and without nikud: the entry itself, then its forms,
 * related words and variants that are not the same word as one before. The teacher judges the entry
 * as a whole, so all of them are shown on one card.
 * @param {{ he: string, plain?: string, forms?: Record<string, string>, related?: Array<{ he: string, plain?: string, translit?: string }>,
 *   variants?: Array<{ gender: string, he: string, plain?: string }> }} item
 * @returns {Array<{ kind: 'main' | 'form' | 'related' | 'variant', label: string, he: string, plain: string }>}
 */
export function entryLines(item) {
  const lines = [{ kind: 'main', label: '', he: item.he, plain: item.plain ?? stripNikud(item.he) }];
  const seen = new Set([item.he]);
  const add = (kind, label, he, plain) => {
    if (seen.has(he)) return;
    seen.add(he);
    lines.push({ kind, label, he, plain: plain ?? stripNikud(he) });
  };
  for (const [key, he] of Object.entries(item.forms ?? {})) add('form', key, he);
  for (const word of item.related ?? []) add('related', word.translit ?? '', word.he, word.plain);
  for (const variant of item.variants ?? []) add('variant', variant.gender, variant.he, variant.plain);
  return lines;
}

/**
 * @param {Array<{ id: string }>} items entries of one section
 * @param {ReviewState} state
 * @returns {{ total: number, ok: number, fix: number, left: number }}
 */
export function sectionProgress(items, state) {
  let ok = 0;
  let fix = 0;
  for (const item of items) {
    const verdict = state.marks[item.id]?.verdict;
    if (verdict === 'ok') ok += 1;
    else if (verdict === 'fix') fix += 1;
  }
  return { total: items.length, ok, fix, left: items.length - ok - fix };
}

/**
 * The index of the first entry without a mark after `from`, wrapping round to the start; -1 when all are marked.
 * @param {Array<{ id: string }>} items
 * @param {ReviewState} state
 * @param {number} from
 * @returns {number}
 */
export function nextUnmarked(items, state, from) {
  for (let step = 1; step <= items.length; step += 1) {
    const index = (from + step + items.length) % items.length;
    if (state.marks[items[index].id] === undefined) return index;
  }
  return -1;
}

/**
 * The file the teacher sends back: every marked entry that still exists, in data order.
 * @param {ReviewState} state
 * @param {Array<{ id: string, items: Array<{ id: string, he: string }> }>} sections in contents order
 * @param {number} now
 */
export function buildExport(state, sections, now) {
  const marks = [];
  const summary = { total: 0, ok: 0, fix: 0, left: 0 };
  for (const section of sections) {
    const progress = sectionProgress(section.items, state);
    for (const key of Object.keys(summary)) summary[key] += progress[key];
    for (const item of section.items) {
      const mark = state.marks[item.id];
      if (mark) marks.push({ id: item.id, section: section.id, he: item.he, verdict: mark.verdict, comment: mark.comment, at: mark.at });
    }
  }
  return { app: 'ivrit-studio', kind: 'review', version: 1, exportedAt: new Date(now).toISOString(), summary, marks };
}

/**
 * @param {number} now
 * @returns {string}
 */
export const exportFileName = (now) => `ivrit-review-${new Date(now).toISOString().slice(0, 10)}.json`;

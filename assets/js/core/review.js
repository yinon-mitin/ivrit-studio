// The teacher's review of the dictionary (SPEC Review): what she marks, and the file she exports. Pure, no DOM.
import { stripNikud } from './hebrew.js';

export const REVIEW_VERDICTS = ['ok', 'fix'];

/** @typedef {{ verdict: 'ok' | 'fix', comment: string, at: number, fp?: string }} Mark fp: the entry as it was marked */
/** @typedef {{ version: 1, marks: Record<string, Mark>, seen: string[] }} ReviewState seen: entries whose card was shown */
/** @typedef {'none' | 'verified' | 'ok' | 'fix' | 'changed'} MarkStatus */

/** @returns {ReviewState} */
export const defaultReviewState = () => ({ version: 1, marks: {}, seen: [] });

/**
 * One mark from storage or a file, or null when it is not one; unknown fields are dropped.
 * @param {any} mark
 * @returns {Mark | null}
 */
function parseMark(mark) {
  if (typeof mark !== 'object' || mark === null || !REVIEW_VERDICTS.includes(mark.verdict)) return null;
  return {
    verdict: mark.verdict,
    comment: typeof mark.comment === 'string' ? mark.comment : '',
    at: Number.isFinite(mark.at) && mark.at >= 0 ? mark.at : 0,
    ...(typeof mark.fp === 'string' ? { fp: mark.fp } : {}),
  };
}

/** @param {unknown} seen @returns {string[]} the string ids, once each */
const parseSeen = (seen) => (Array.isArray(seen) ? [...new Set(seen.filter((id) => typeof id === 'string'))] : []);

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
    const parsed = parseMark(mark);
    if (parsed) marks[id] = parsed;
  }
  return { version: 1, marks, seen: parseSeen(value.seen) };
}

/**
 * A short fingerprint of everything the teacher sees of an entry (FNV-1a of its content), so a mark
 * can tell whether the entry has changed since it was made.
 * @param {{ he: string, plain?: string, translit?: string, en?: string, ru?: string, note?: unknown, forms?: unknown,
 *   formsPlain?: unknown, related?: unknown, variants?: unknown }} item
 * @returns {string}
 */
export function entryFingerprint(item) {
  const text = JSON.stringify([item.he, item.plain, item.translit, item.en, item.ru, item.note, item.forms, item.formsPlain, item.related, item.variants]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Where an entry stands: unmarked ("verified" when the data says it is, else "none"), marked and
 * unchanged since, or changed since it was marked (to check again). The teacher's own mark comes
 * first. A mark from before fingerprints counts as unchanged when it is "ok", and as changed when it
 * is "fix": the fixes of that first review are what the data was then changed for.
 * @param {Mark | undefined} mark
 * @param {{ he: string, verified?: boolean }} item
 * @returns {MarkStatus}
 */
export function markStatus(mark, item) {
  if (!mark) return item.verified === true ? 'verified' : 'none';
  if (mark.fp === undefined) return mark.verdict === 'fix' ? 'changed' : 'ok';
  return mark.fp === entryFingerprint(item) ? mark.verdict : 'changed';
}

/**
 * The review with a verdict for an entry; the comment (trimmed) stays with either verdict.
 * @param {ReviewState} state
 * @param {string} id
 * @param {'ok' | 'fix'} verdict
 * @param {string} comment
 * @param {number} now
 * @param {string} [fp] the entry's fingerprint as it is now (`entryFingerprint`)
 * @returns {ReviewState}
 */
export function setMark(state, id, verdict, comment, now, fp) {
  if (!REVIEW_VERDICTS.includes(verdict)) throw new Error(`unknown verdict: ${verdict}`);
  return {
    ...state,
    marks: { ...state.marks, [id]: { verdict, comment: comment.trim(), at: now, ...(fp === undefined ? {} : { fp }) } },
  };
}

/**
 * `setMark` for an entry as it is now, so the mark remembers what was checked.
 * @param {ReviewState} state
 * @param {{ id: string, he: string }} item
 * @param {'ok' | 'fix'} verdict
 * @param {string} comment
 * @param {number} now
 * @returns {ReviewState}
 */
export const markEntry = (state, item, verdict, comment, now) => setMark(state, item.id, verdict, comment, now, entryFingerprint(item));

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
 * as a whole, so all of them are shown on one card; a related word brings its meaning.
 * @param {{ he: string, plain?: string, forms?: Record<string, string>, formsPlain?: Record<string, string>,
 *   related?: Array<{ he: string, plain?: string, translit?: string, en?: string, ru?: string }>,
 *   variants?: Array<{ gender: string, he: string, plain?: string }> }} item
 * @returns {Array<{ kind: 'main' | 'form' | 'related' | 'variant', label: string, he: string, plain: string, meaning?: { en: string, ru: string } }>}
 */
export function entryLines(item) {
  const lines = [{ kind: 'main', label: '', he: item.he, plain: item.plain ?? stripNikud(item.he) }];
  const seen = new Set([item.he]);
  const add = (kind, label, he, plain, meaning) => {
    if (seen.has(he)) return;
    seen.add(he);
    lines.push({ kind, label, he, plain: plain ?? stripNikud(he), ...(meaning ? { meaning } : {}) });
  };
  for (const [key, he] of Object.entries(item.forms ?? {})) add('form', key, he, item.formsPlain?.[key]);
  for (const word of item.related ?? []) {
    add('related', word.translit ?? '', word.he, word.plain, word.en && word.ru ? { en: word.en, ru: word.ru } : undefined);
  }
  for (const variant of item.variants ?? []) add('variant', variant.gender, variant.he, variant.plain);
  return lines;
}

/**
 * How far a section is; an entry verified in the data counts as correct.
 * @param {Array<{ id: string, he: string, verified?: boolean }>} items entries of one section
 * @param {ReviewState} state
 * @returns {{ total: number, ok: number, fix: number, changed: number, left: number }}
 */
export function sectionProgress(items, state) {
  const counts = { total: items.length, ok: 0, fix: 0, changed: 0, left: 0 };
  const key = { none: 'left', verified: 'ok' };
  for (const item of items) {
    const status = markStatus(state.marks[item.id], item);
    counts[key[status] ?? status] += 1;
  }
  return counts;
}

/**
 * The index of the first entry after `from` to check: unmarked, or changed since it was marked (its
 * mark no longer holds); wrapping round to the start; -1 when there is none.
 * @param {Array<{ id: string, he: string }>} items
 * @param {ReviewState} state
 * @param {number} from
 * @returns {number}
 */
export function nextUnmarked(items, state, from) {
  for (let step = 1; step <= items.length; step += 1) {
    const index = (from + step + items.length) % items.length;
    const status = markStatus(state.marks[items[index].id], items[index]);
    if (status === 'none' || status === 'changed') return index;
  }
  return -1;
}

/**
 * Marks every entry of a section that has no mark yet and is not verified as correct, at once; fixes
 * and entries changed since they were marked keep their marks, since those need a look of their own.
 * @param {Array<{ id: string, he: string }>} items
 * @param {ReviewState} state
 * @param {number} now
 * @returns {ReviewState}
 */
export function markRestOk(items, state, now) {
  return items.reduce((next, item) => (markStatus(next.marks[item.id], item) === 'none' ? markEntry(next, item, 'ok', '', now) : next), state);
}

/**
 * The file the teacher sends back: every marked entry that still exists, in data order.
 * @param {ReviewState} state
 * @param {Array<{ id: string, items: Array<{ id: string, he: string }> }>} sections in contents order
 * @param {number} now
 */
export function buildExport(state, sections, now) {
  const marks = [];
  const summary = { total: 0, ok: 0, fix: 0, changed: 0, left: 0 };
  for (const section of sections) {
    const progress = sectionProgress(section.items, state);
    for (const key of Object.keys(summary)) summary[key] += progress[key];
    for (const item of section.items) {
      const mark = state.marks[item.id];
      if (!mark) continue;
      const { verdict, comment, at, fp } = mark;
      marks.push({ id: item.id, section: section.id, he: item.he, verdict, status: markStatus(mark, item), comment, at, ...(fp ? { fp } : {}) });
    }
  }
  const seen = new Set(state.seen ?? []);
  const seenIds = sections.flatMap((section) => section.items).filter((item) => seen.has(item.id)).map((item) => item.id);
  return { app: 'ivrit-studio', kind: 'review', version: 2, exportedAt: new Date(now).toISOString(), summary, marks, seen: seenIds };
}

/**
 * The entries a review file confirms as correct as they are now: its "ok" marks whose entry has not
 * changed since (version 2: the same fingerprint; version 1, which has none: the same Hebrew).
 * @param {any} file a parsed export
 * @param {Array<{ items: Array<{ id: string, he: string }> }>} sections
 * @returns {string[]} in data order
 */
export function verifiableIds(file, sections) {
  checkReviewFile(file);
  const marks = new Map(file.marks.map((mark) => [mark.id, mark]));
  const unchanged = (mark, item) => (file.version === 2 ? mark.fp === entryFingerprint(item) : mark.he === item.he);
  return sections.flatMap((section) => section.items)
    .filter((item) => marks.get(item.id)?.verdict === 'ok' && unchanged(marks.get(item.id), item))
    .map((item) => item.id);
}

/** Throws unless the value is a review file this version reads. @param {any} file */
function checkReviewFile(file) {
  if (file?.app !== 'ivrit-studio' || file?.kind !== 'review' || !Array.isArray(file?.marks)) throw new Error('not an ivrit-studio review file');
  if (file.version !== 1 && file.version !== 2) throw new Error(`unknown review file version: ${file.version}`);
}

/**
 * The review with an entry recorded as seen (its card was shown); the same state when it already was.
 * @param {ReviewState} state
 * @param {string} id
 * @returns {ReviewState}
 */
export function markSeen(state, id) {
  const seen = state.seen ?? [];
  return seen.includes(id) ? state : { ...state, seen: [...seen, id] };
}

/**
 * What a later round has to look at, across all sections in data order: entries changed since their
 * mark, and entries never seen (new ones) that are not verified yet. Each with its section.
 * @template {{ id: string, he: string, verified?: boolean }} T
 * @param {Array<{ id: string, items: T[] }>} sections
 * @param {ReviewState} state
 * @returns {Array<{ section: { id: string, items: T[] }, item: T }>}
 */
export function entriesToCheck(sections, state) {
  const seen = new Set(state.seen ?? []);
  return sections.flatMap((section) => section.items
    .filter((item) => {
      const status = markStatus(state.marks[item.id], item);
      return status === 'changed' || (status === 'none' && !seen.has(item.id));
    })
    .map((item) => ({ section, item })));
}

/**
 * Entries seen before (in an earlier round) that have no mark and are not verified.
 * @template {{ id: string, he: string, verified?: boolean }} T
 * @param {Array<{ items: T[] }>} sections
 * @param {ReviewState} state
 * @returns {T[]}
 */
export function seenUnmarked(sections, state) {
  const seen = new Set(state.seen ?? []);
  return sections.flatMap((section) => section.items).filter((item) => seen.has(item.id) && markStatus(state.marks[item.id], item) === 'none');
}

/**
 * Marks every entry seen before without a mark as correct: the teacher's "what I saw and did not
 * mark is fine", said once instead of entry by entry.
 * @param {Array<{ items: Array<{ id: string, he: string }> }>} sections
 * @param {ReviewState} state
 * @param {number} now
 * @returns {ReviewState}
 */
export function confirmSeen(sections, state, now) {
  return seenUnmarked(sections, state).reduce((next, item) => markEntry(next, item, 'ok', '', now), state);
}

/**
 * The review with an earlier report added: its marks and seen entries for entries that still exist.
 * Where both have a mark, the newer one stays. Invalid marks are dropped one by one.
 * @param {ReviewState} state
 * @param {any} file a parsed export, version 1 or 2
 * @param {Array<{ items: Array<{ id: string }> }>} sections
 * @returns {{ state: ReviewState, marks: number }} marks: how many were taken from the file
 */
export function importReview(state, file, sections) {
  checkReviewFile(file);
  const ids = new Set(sections.flatMap((section) => section.items).map((item) => item.id));
  const marks = { ...state.marks };
  let taken = 0;
  for (const raw of file.marks) {
    const mark = parseMark(raw);
    if (!mark || !ids.has(raw.id) || (marks[raw.id] && marks[raw.id].at >= mark.at)) continue;
    marks[raw.id] = mark;
    taken += 1;
  }
  const seen = [...new Set([...(state.seen ?? []), ...parseSeen(file.seen).filter((id) => ids.has(id))])];
  return { state: { ...state, marks, seen }, marks: taken };
}

/**
 * @param {number} now
 * @returns {string}
 */
export const exportFileName = (now) => `ivrit-review-${new Date(now).toISOString().slice(0, 10)}.json`;

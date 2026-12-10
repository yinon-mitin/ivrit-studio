import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultReviewState, parseReviewState, setMark, clearMark, entryLines, sectionProgress, nextUnmarked, buildExport, exportFileName,
  entryFingerprint, markStatus, markEntry, markRestOk, verifiableIds, markSeen, entriesToCheck, seenUnmarked, confirmSeen, importReview,
} from '../../assets/js/core/review.js';

const NOW = Date.UTC(2026, 10, 24, 9, 30);
const entry = (id, extra = {}) => ({ id, he: 'א', translit: id, en: id, ru: id, ...extra });
const items = [entry('s.a'), entry('s.b'), entry('s.c'), entry('s.d')];
const [a, b, c, d] = items;

describe('parseReviewState', () => {
  it('starts empty when nothing is stored or the value is broken', () => {
    for (const stored of [null, '', 'not json', '[]', '5', 'null']) {
      assert.deepEqual(parseReviewState(stored), defaultReviewState(), String(stored));
    }
  });

  it('keeps valid marks and drops invalid ones field by field', () => {
    const stored = JSON.stringify({
      version: 1,
      marks: {
        'a.ok': { verdict: 'ok', comment: '', at: 5 },
        'a.fix': { verdict: 'fix', comment: 'dagesh', at: 6 },
        'a.bad-verdict': { verdict: 'maybe', comment: '', at: 7 },
        'a.no-at': { verdict: 'ok' },
        'a.not-object': 3,
      },
      extra: true,
    });
    const state = parseReviewState(stored);
    assert.deepEqual(Object.keys(state.marks).sort(), ['a.fix', 'a.no-at', 'a.ok']);
    assert.deepEqual(state.marks['a.fix'], { verdict: 'fix', comment: 'dagesh', at: 6 });
    assert.deepEqual(state.marks['a.no-at'], { verdict: 'ok', comment: '', at: 0 });
    assert.equal('extra' in state, false);
  });
});

describe('parseReviewState with fingerprints', () => {
  it('keeps a fingerprint that is a string and drops one that is not', () => {
    const state = parseReviewState(JSON.stringify({ marks: {
      'a.fp': { verdict: 'ok', comment: '', at: 8, fp: 'abc' },
      'a.bad-fp': { verdict: 'ok', comment: '', at: 9, fp: 7 },
    } }));
    assert.deepEqual(state.marks['a.fp'], { verdict: 'ok', comment: '', at: 8, fp: 'abc' });
    assert.deepEqual(state.marks['a.bad-fp'], { verdict: 'ok', comment: '', at: 9 });
  });
});

describe('setMark and clearMark', () => {
  it('records a verdict with the time, without changing the old state', () => {
    const before = defaultReviewState();
    const after = setMark(before, 's.a', 'ok', '', NOW);
    assert.deepEqual(after.marks['s.a'], { verdict: 'ok', comment: '', at: NOW });
    assert.deepEqual(before.marks, {});
  });

  it('keeps a trimmed comment for either verdict, so switching a fix to correct loses nothing', () => {
    assert.equal(setMark(defaultReviewState(), 's.a', 'fix', '  kamats, not patakh  ', NOW).marks['s.a'].comment, 'kamats, not patakh');
    assert.equal(setMark(defaultReviewState(), 's.a', 'ok', ' also: X ', NOW).marks['s.a'].comment, 'also: X');
  });

  it('replaces an earlier verdict', () => {
    const fixed = setMark(defaultReviewState(), 's.a', 'fix', 'x', NOW);
    assert.equal(setMark(fixed, 's.a', 'ok', '', NOW + 1).marks['s.a'].verdict, 'ok');
  });

  it('refuses an unknown verdict', () => {
    assert.throws(() => setMark(defaultReviewState(), 's.a', 'maybe', '', NOW), /verdict/);
  });

  it('clears a mark', () => {
    const state = setMark(defaultReviewState(), 's.a', 'ok', '', NOW);
    assert.deepEqual(clearMark(state, 's.a').marks, {});
  });

  it('marks an entry with the fingerprint of what was checked', () => {
    assert.deepEqual(markEntry(defaultReviewState(), a, 'ok', '', NOW).marks['s.a'], { verdict: 'ok', comment: '', at: NOW, fp: entryFingerprint(a) });
  });
});

describe('entryFingerprint', () => {
  it('is the same for the same content and changes with anything the teacher sees', () => {
    const base = entry('s.a', { he: 'מִטָּה', related: [{ he: 'מִטּוֹת', translit: 'Mitot' }] });
    assert.equal(entryFingerprint(base), entryFingerprint({ ...base }));
    assert.match(entryFingerprint(base), /^[0-9a-f]{8}$/);
    for (const change of [{ he: 'מִיטָּה' }, { plain: 'מיטה' }, { translit: 'x' }, { en: 'x' }, { ru: 'x' }, { note: { en: 'x', ru: 'x' } },
      { forms: { ms: 'א' } }, { formsPlain: { ms: 'א' } }, { related: [] }, { variants: [{ gender: 'm', he: 'א' }] }]) {
      assert.notEqual(entryFingerprint({ ...base, ...change }), entryFingerprint(base), JSON.stringify(change));
    }
  });

  it('ignores what is not the entry itself: its group, emoji, swatch and verified flag', () => {
    assert.equal(entryFingerprint({ ...a, group: 'g', emoji: '🐝', swatch: '#fff', verified: true }), entryFingerprint(a));
  });
});

describe('markStatus', () => {
  it('gives the verdict while the entry is as it was marked, and "changed" once it is not', () => {
    const state = markEntry(markEntry(defaultReviewState(), a, 'ok', '', NOW), b, 'fix', 'x', NOW);
    assert.equal(markStatus(state.marks['s.a'], a), 'ok');
    assert.equal(markStatus(state.marks['s.b'], b), 'fix');
    assert.equal(markStatus(state.marks['s.a'], { ...a, he: 'ב' }), 'changed');
    assert.equal(markStatus(state.marks['s.b'], { ...b, en: 'other' }), 'changed');
    assert.equal(markStatus(undefined, a), 'none');
  });

  it('takes a mark from before fingerprints: a fix was answered by a change, an ok stays ok', () => {
    assert.equal(markStatus({ verdict: 'fix', comment: 'x', at: 1 }, a), 'changed');
    assert.equal(markStatus({ verdict: 'ok', comment: '', at: 1 }, a), 'ok');
  });
});

describe('entryLines', () => {
  it('gives the entry itself, with nikud and without (plain, else the stripped he)', () => {
    assert.deepEqual(entryLines({ he: 'צָרְפַת', translit: 'Tsarfat' }), [{ kind: 'main', label: '', he: 'צָרְפַת', plain: 'צרפת' }]);
    assert.equal(entryLines({ he: 'אֶפְשָׁר', plain: 'אפשר' })[0].plain, 'אפשר');
  });

  it('adds the forms, related words and variants that differ from the entry, each once', () => {
    const lines = entryLines({
      he: 'כּוֹתֵב',
      forms: { ms: 'כּוֹתֵב', fs: 'כּוֹתֶבֶת' },
      related: [{ he: 'כּוֹתֶבֶת', translit: 'Kotevet' }, { he: 'לִכְתֹּב', translit: 'Likhtov' }],
      variants: [{ gender: 'm', he: 'כּוֹתֵב' }, { gender: 'f', he: 'כּוֹתֶבֶת' }],
    });
    assert.deepEqual(lines.map((line) => [line.kind, line.label, line.he]), [
      ['main', '', 'כּוֹתֵב'],
      ['form', 'fs', 'כּוֹתֶבֶת'],
      ['related', 'Likhtov', 'לִכְתֹּב'],
    ]);
  });

  it('uses the plain spelling of a related word or form when it has one', () => {
    const lines = entryLines({ he: 'א', related: [{ he: 'שָׁלוֹם', plain: 'שלום', translit: 'Shalom' }] });
    assert.equal(lines[1].plain, 'שלום');
    const forms = entryLines({ he: 'אָדֹם', forms: { ms: 'אָדֹם', fs: 'אֲדֻמָּה' }, formsPlain: { fs: 'אדומה' } });
    assert.equal(forms[1].plain, 'אדומה');
  });

  it('gives a related word its meaning in both languages, when it has one', () => {
    const lines = entryLines({ he: 'בַּעַל', related: [{ he: 'אִשָּׁה', translit: 'Isha', en: 'wife', ru: 'жена' }, { he: 'א', translit: 'A' }] });
    assert.deepEqual(lines[1].meaning, { en: 'wife', ru: 'жена' });
    assert.equal(lines[2].meaning, undefined);
  });
});

describe('sectionProgress', () => {
  it('counts ok, fix and what is left', () => {
    let state = markEntry(defaultReviewState(), a, 'ok', '', NOW);
    state = markEntry(state, b, 'fix', 'x', NOW);
    state = markEntry(state, entry('other.z'), 'ok', '', NOW);
    assert.deepEqual(sectionProgress(items, state), { total: 4, ok: 1, fix: 1, changed: 0, left: 2 });
  });

  it('counts an entry changed since its mark as changed, not as its verdict', () => {
    let state = markEntry(defaultReviewState(), a, 'ok', '', NOW);
    state = markEntry(state, b, 'fix', 'x', NOW);
    state = markEntry(state, c, 'ok', '', NOW);
    assert.deepEqual(sectionProgress([a, b, { ...c, he: 'ג' }, d], state), { total: 4, ok: 1, fix: 1, changed: 1, left: 1 });
  });
});

describe('nextUnmarked', () => {
  const marked = (...ids) => ids.reduce((state, id) => setMark(state, id, 'ok', '', NOW), defaultReviewState());

  it('finds the first unmarked entry after the given place', () => {
    assert.equal(nextUnmarked(items, marked('s.b'), 0), 2);
  });

  it('wraps to the start when nothing is left after the place', () => {
    assert.equal(nextUnmarked(items, marked('s.c', 's.d'), 2), 0);
  });

  it('starts from the beginning with from = -1', () => {
    assert.equal(nextUnmarked(items, marked('s.a'), -1), 1);
  });

  it('is -1 when everything is marked', () => {
    assert.equal(nextUnmarked(items, marked('s.a', 's.b', 's.c', 's.d'), 0), -1);
  });

  it('stops at an entry changed since its mark', () => {
    const state = [b, c].reduce((next, item) => markEntry(next, item, 'ok', '', NOW), defaultReviewState());
    assert.equal(nextUnmarked([a, b, { ...c, he: 'ג' }, d], state, 0), 2);
  });
});

describe('markRestOk', () => {
  it('marks every unmarked entry correct and leaves fixes and changed entries alone', () => {
    let state = markEntry(defaultReviewState(), a, 'fix', 'x', NOW);
    state = markEntry(state, b, 'ok', '', NOW);
    const now = [a, { ...b, he: 'ב' }, c, d];
    const after = markRestOk(now, state, NOW + 5);
    assert.deepEqual(now.map((item) => markStatus(after.marks[item.id], item)), ['fix', 'changed', 'ok', 'ok']);
    assert.equal(after.marks['s.c'].at, NOW + 5);
    assert.equal(after.marks['s.a'], state.marks['s.a']);
  });
});

describe('buildExport', () => {
  const sections = [
    { id: 's', items: [{ id: 's.a', he: 'א' }, { id: 's.b', he: 'ב' }, { id: 's.c', he: 'ג' }] },
    { id: 't', items: [{ id: 't.a', he: 'ד' }] },
  ];

  it('lists the marked entries in data order with their Hebrew, verdict, status, comment, time and fingerprint', () => {
    let state = markEntry(defaultReviewState(), sections[1].items[0], 'ok', '', NOW);
    state = markEntry(state, sections[0].items[1], 'fix', 'dagesh', NOW + 1);
    state = setMark(state, 's.c', 'fix', 'old', 3);
    const data = buildExport(state, sections, NOW + 2);
    assert.equal(data.app, 'ivrit-studio');
    assert.equal(data.kind, 'review');
    assert.equal(data.version, 2);
    assert.equal(data.exportedAt, new Date(NOW + 2).toISOString());
    assert.deepEqual(data.marks, [
      { id: 's.b', section: 's', he: 'ב', verdict: 'fix', status: 'fix', comment: 'dagesh', at: NOW + 1, fp: entryFingerprint(sections[0].items[1]) },
      { id: 's.c', section: 's', he: 'ג', verdict: 'fix', status: 'changed', comment: 'old', at: 3 },
      { id: 't.a', section: 't', he: 'ד', verdict: 'ok', status: 'ok', comment: '', at: NOW, fp: entryFingerprint(sections[1].items[0]) },
    ]);
    assert.deepEqual(data.summary, { total: 4, ok: 1, fix: 1, changed: 1, left: 1 });
  });

  it('leaves out marks of entries that are no longer in the data', () => {
    const state = setMark(defaultReviewState(), 'gone.x', 'ok', '', NOW);
    assert.deepEqual(buildExport(state, sections, NOW).marks, []);
  });
});

describe('verifiableIds', () => {
  const sections = [{ id: 's', items }];

  it('takes the correct marks of a version 2 file whose entry is unchanged since', () => {
    let state = markEntry(defaultReviewState(), a, 'ok', '', NOW);
    state = markEntry(state, b, 'ok', '', NOW);
    state = markEntry(state, c, 'fix', 'x', NOW);
    const file = buildExport(state, sections, NOW);
    assert.deepEqual(verifiableIds(file, [{ id: 's', items: [a, { ...b, en: 'new' }, c, d] }]), ['s.a']);
  });

  it('takes the correct marks of a version 1 file whose Hebrew is unchanged since', () => {
    const file = { app: 'ivrit-studio', kind: 'review', version: 1, marks: [
      { id: 's.a', he: 'א', verdict: 'ok' }, { id: 's.b', he: 'ב', verdict: 'ok' }, { id: 's.c', he: 'א', verdict: 'fix' }, { id: 'gone.x', he: 'א', verdict: 'ok' },
    ] };
    assert.deepEqual(verifiableIds(file, sections), ['s.a']);
  });

  it('refuses a file that is not a review export', () => {
    assert.throws(() => verifiableIds({ app: 'other' }, sections), /review/);
    assert.throws(() => verifiableIds({ app: 'ivrit-studio', kind: 'review', version: 3, marks: [] }, sections), /version/);
  });
});

describe('seen entries (a later round)', () => {
  const sections = [{ id: 's', items: [a, b] }, { id: 't', items: [c, d] }];

  it('keeps the seen ids that are strings, once each, and starts with none', () => {
    assert.deepEqual(defaultReviewState().seen, []);
    assert.deepEqual(parseReviewState(JSON.stringify({ marks: {}, seen: ['s.a', 3, 's.a', 's.b'] })).seen, ['s.a', 's.b']);
    assert.deepEqual(parseReviewState(JSON.stringify({ marks: {}, seen: 'x' })).seen, []);
  });

  it('records an entry as seen once', () => {
    const state = markSeen(markSeen(defaultReviewState(), 's.a'), 's.a');
    assert.deepEqual(state.seen, ['s.a']);
    assert.equal(markSeen(state, 's.a'), state);
  });

  it('queues the entries changed since their mark and those never seen, in data order, with their section', () => {
    let state = markEntry(defaultReviewState(), a, 'ok', '', NOW);
    state = setMark(state, 's.b', 'fix', 'old', 1);
    state = markSeen(state, 's.c');
    const queue = entriesToCheck([{ id: 's', items: [{ ...a, he: 'ב' }, b] }, { id: 't', items: [c, d] }], state);
    assert.deepEqual(queue.map(({ section, item }) => [section.id, item.id]), [['s', 's.a'], ['s', 's.b'], ['t', 's.d']]);
  });

  it('does not queue an entry never seen that is already verified, unless it changed since a mark', () => {
    const verified = { ...a, verified: true };
    assert.deepEqual(entriesToCheck([{ id: 's', items: [verified] }], defaultReviewState()), []);
    const state = setMark(defaultReviewState(), 's.a', 'fix', 'x', 1);
    assert.equal(entriesToCheck([{ id: 's', items: [verified] }], state).length, 1);
  });

  it('finds the entries seen before without a mark, and marks them correct on request', () => {
    let state = markSeen(markSeen(defaultReviewState(), 's.a'), 's.c');
    state = markEntry(state, c, 'fix', 'x', NOW);
    assert.deepEqual(seenUnmarked(sections, state).map((item) => item.id), ['s.a']);
    const after = confirmSeen(sections, state, NOW + 1);
    assert.equal(markStatus(after.marks['s.a'], a), 'ok');
    assert.equal(after.marks['s.c'], state.marks['s.c']);
    assert.equal(after.marks['s.b'], undefined);
  });

  it('lists the seen entries in the export, in data order', () => {
    const state = markSeen(markSeen(defaultReviewState(), 's.d'), 's.a');
    assert.deepEqual(buildExport(state, sections, NOW).seen, ['s.a', 's.d']);
  });
});

describe('importReview', () => {
  const sections = [{ id: 's', items: [a, b, c] }];

  it('adds the marks and seen entries of an earlier report for entries that still exist', () => {
    const file = { app: 'ivrit-studio', kind: 'review', version: 1, marks: [
      { id: 's.a', verdict: 'fix', comment: 'omit', at: 5 }, { id: 'gone.x', verdict: 'ok', comment: '', at: 5 },
    ] };
    const { state, marks } = importReview(defaultReviewState(), { ...file, seen: ['s.a', 's.c', 'gone.x'] }, sections);
    assert.equal(marks, 1);
    assert.deepEqual(state.marks, { 's.a': { verdict: 'fix', comment: 'omit', at: 5 } });
    assert.deepEqual(state.seen, ['s.a', 's.c']);
    assert.equal(markStatus(state.marks['s.a'], a), 'changed');
  });

  it('keeps a newer mark of this browser and takes a newer one from the file, with its fingerprint', () => {
    let local = markEntry(defaultReviewState(), a, 'ok', '', 10);
    local = markEntry(local, b, 'ok', '', 10);
    const file = buildExport(markEntry(markEntry(defaultReviewState(), a, 'fix', 'older', 5), b, 'fix', 'newer', 20), sections, 30);
    const { state, marks } = importReview(local, file, sections);
    assert.equal(marks, 1);
    assert.equal(state.marks['s.a'], local.marks['s.a']);
    assert.deepEqual(state.marks['s.b'], { verdict: 'fix', comment: 'newer', at: 20, fp: entryFingerprint(b) });
  });

  it('drops invalid marks one by one and refuses a file that is not a review report', () => {
    const file = { app: 'ivrit-studio', kind: 'review', version: 2, marks: [{ id: 's.a', verdict: 'maybe' }, { id: 's.b', verdict: 'ok', at: 'x' }, 7] };
    assert.deepEqual(importReview(defaultReviewState(), file, sections).state.marks, { 's.b': { verdict: 'ok', comment: '', at: 0 } });
    assert.throws(() => importReview(defaultReviewState(), { app: 'other' }, sections), /review/);
  });
});

describe('entries verified in the data', () => {
  const v = (item) => ({ ...item, verified: true });

  it('count as checked: status "verified", in the correct count, and never next to check', () => {
    assert.equal(markStatus(undefined, v(a)), 'verified');
    assert.deepEqual(sectionProgress([v(a), b, v(c), d], defaultReviewState()), { total: 4, ok: 2, fix: 0, changed: 0, left: 2 });
    assert.equal(nextUnmarked([v(a), b, v(c), d], defaultReviewState(), -1), 1);
    assert.equal(nextUnmarked([v(a), b], markEntry(defaultReviewState(), b, 'ok', '', NOW), -1), -1);
  });

  it('still take the teacher\'s own mark first, and come back when changed since it', () => {
    assert.equal(markStatus(markEntry(defaultReviewState(), a, 'fix', 'x', NOW).marks['s.a'], v({ ...a, he: 'ב' })), 'changed');
    assert.equal(markStatus({ verdict: 'fix', comment: 'x', at: 1, fp: entryFingerprint(v(a)) }, v(a)), 'fix');
  });

  it('are left alone by "mark the remaining correct" and by "confirm what was seen"', () => {
    const after = markRestOk([v(a), b], defaultReviewState(), NOW);
    assert.deepEqual(Object.keys(after.marks), ['s.b']);
    const seen = markSeen(markSeen(defaultReviewState(), 's.a'), 's.b');
    assert.deepEqual(seenUnmarked([{ items: [v(a), b] }], seen).map((item) => item.id), ['s.b']);
  });

  it('a new entry, not verified and never marked, is in the queue; a verified one is not', () => {
    const queue = entriesToCheck([{ id: 's', items: [v(a), v(b), c] }], defaultReviewState());
    assert.deepEqual(queue.map(({ item }) => item.id), ['s.c']);
  });
});

describe('exportFileName', () => {
  it('names the file by the day', () => {
    assert.equal(exportFileName(NOW), 'ivrit-review-2026-11-24.json');
  });
});

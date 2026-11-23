import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultReviewState, parseReviewState, setMark, clearMark, entryLines, sectionProgress, nextUnmarked, buildExport, exportFileName,
} from '../../assets/js/core/review.js';

const NOW = Date.UTC(2026, 10, 24, 9, 30);
const items = [{ id: 's.a' }, { id: 's.b' }, { id: 's.c' }, { id: 's.d' }];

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

describe('setMark and clearMark', () => {
  it('records a verdict with the time, without changing the old state', () => {
    const before = defaultReviewState();
    const after = setMark(before, 's.a', 'ok', '', NOW);
    assert.deepEqual(after.marks['s.a'], { verdict: 'ok', comment: '', at: NOW });
    assert.deepEqual(before.marks, {});
  });

  it('keeps a trimmed comment for a fix and drops the comment of an ok', () => {
    assert.equal(setMark(defaultReviewState(), 's.a', 'fix', '  kamats, not patakh  ', NOW).marks['s.a'].comment, 'kamats, not patakh');
    assert.equal(setMark(defaultReviewState(), 's.a', 'ok', 'left over', NOW).marks['s.a'].comment, '');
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
  });
});

describe('sectionProgress', () => {
  it('counts ok, fix and what is left', () => {
    let state = setMark(defaultReviewState(), 's.a', 'ok', '', NOW);
    state = setMark(state, 's.b', 'fix', 'x', NOW);
    state = setMark(state, 'other.z', 'ok', '', NOW);
    assert.deepEqual(sectionProgress(items, state), { total: 4, ok: 1, fix: 1, left: 2 });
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
});

describe('buildExport', () => {
  const sections = [
    { id: 's', items: [{ id: 's.a', he: 'א' }, { id: 's.b', he: 'ב' }, { id: 's.c', he: 'ג' }] },
    { id: 't', items: [{ id: 't.a', he: 'ד' }] },
  ];

  it('lists the marked entries in data order with their Hebrew, verdict, comment and time', () => {
    let state = setMark(defaultReviewState(), 't.a', 'ok', '', NOW);
    state = setMark(state, 's.b', 'fix', 'dagesh', NOW + 1);
    const data = buildExport(state, sections, NOW + 2);
    assert.equal(data.app, 'ivrit-studio');
    assert.equal(data.kind, 'review');
    assert.equal(data.version, 1);
    assert.equal(data.exportedAt, new Date(NOW + 2).toISOString());
    assert.deepEqual(data.marks, [
      { id: 's.b', section: 's', he: 'ב', verdict: 'fix', comment: 'dagesh', at: NOW + 1 },
      { id: 't.a', section: 't', he: 'ד', verdict: 'ok', comment: '', at: NOW },
    ]);
    assert.deepEqual(data.summary, { total: 4, ok: 1, fix: 1, left: 2 });
  });

  it('leaves out marks of entries that are no longer in the data', () => {
    const state = setMark(defaultReviewState(), 'gone.x', 'ok', '', NOW);
    assert.deepEqual(buildExport(state, sections, NOW).marks, []);
  });
});

describe('exportFileName', () => {
  it('names the file by the day', () => {
    assert.equal(exportFileName(NOW), 'ivrit-review-2026-11-24.json');
  });
});

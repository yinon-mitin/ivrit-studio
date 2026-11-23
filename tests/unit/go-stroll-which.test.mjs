import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Content guard: the lalekhet / letayel preposition rule, the verbs metayel and mekhapes, and "eze" (which).
const read = (name) => JSON.parse(readFileSync(new URL(`../../data/sections/${name}.json`, import.meta.url), 'utf8'));
const byId = (section) => new Map(section.items.map((item) => [item.id, item]));
const places = read('places');
const verbs = byId(read('verbs'));
const infinitives = byId(read('infinitives'));
const pronouns = read('pronouns');

describe('lalekhet vs. letayel (places)', () => {
  const items = places.items.filter((item) => item.group === 'go-stroll');
  const rule = (id) => items.find((item) => item.id === id);

  it('has its own group with a title in both languages', () => {
    const group = places.groups.find((g) => g.id === 'go-stroll');
    assert.ok(group, 'group go-stroll');
    assert.ok(group.title.en && group.title.ru);
  });

  it('lalekhet takes le- (to) or me- (from)', () => {
    const entry = rule('places.lalekhet-le-me');
    assert.ok(entry, 'lalekhet rule entry');
    assert.match(entry.he, /^לָלֶכֶת/);
    assert.ok(entry.note?.en && entry.note?.ru, 'note in both languages');
  });

  it('letayel takes only be- (in)', () => {
    const entry = rule('places.letayel-be');
    assert.ok(entry, 'letayel rule entry');
    assert.match(entry.he, /^לְטַיֵּל בְּ/);
    assert.ok(entry.note?.en && entry.note?.ru, 'note in both languages');
  });

  it('every letayel example uses be-, never le- or me-', () => {
    const examples = items.filter((item) => /טַיֵּל/.test(item.he) && item.id !== 'places.letayel-be');
    assert.ok(examples.length >= 1, 'at least one letayel example');
    for (const item of examples) assert.match(item.he, /טַיֵּל ב[ְַָ]/, item.id);
  });

  it('has go-to and go-from examples with lalekhet forms', () => {
    const forms = items.filter((item) => /הוֹלֵךְ/.test(item.he));
    assert.ok(forms.some((item) => /הוֹלֵךְ (לַ|לְ)/.test(item.he)), 'holekh le-');
    assert.ok(forms.some((item) => /הוֹלֵךְ מֵ/.test(item.he)), 'holekh me-');
  });
});

describe('verbs metayel and mekhapes', () => {
  for (const id of ['verbs.metayel', 'verbs.mekhapes']) {
    it(`${id} is a present-tense verb with all four forms`, () => {
      const verb = verbs.get(id);
      assert.ok(verb, id);
      assert.equal(verb.group, 'present');
      assert.deepEqual(Object.keys(verb.forms), ['ms', 'fs', 'mp', 'fp']);
    });
  }
  it('their infinitives are in Infinitives', () => {
    assert.equal(infinitives.get('infinitives.letayel')?.he, 'לְטַיֵּל');
    assert.equal(infinitives.get('infinitives.lekhapes')?.he, 'לְחַפֵּשׂ');
  });
  it('mekhapes says it takes its object directly', () => {
    assert.match(verbs.get('verbs.mekhapes')?.note?.en ?? '', /directly|no preposition/i);
  });
});

describe('eze (which)', () => {
  const group = pronouns.groups.find((g) => g.id === 'which');
  const items = pronouns.items.filter((item) => item.group === 'which');
  it('has a group "which" with eze, eizo, eilu', () => {
    assert.ok(group && group.title.en && group.title.ru);
    assert.deepEqual(items.slice(0, 3).map((i) => i.id), ['pronouns.eze', 'pronouns.eizo', 'pronouns.eilu']);
    assert.deepEqual(items.slice(0, 3).map((i) => i.he), ['אֵיזֶה', 'אֵיזוֹ', 'אֵילוּ']);
  });
});

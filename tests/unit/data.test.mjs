import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateAll } from '../../assets/js/core/schema.js';
import { loadData } from '../../scripts/validate.mjs';

const DATA_DIR = fileURLToPath(new URL('../../data', import.meta.url));

describe('data/', () => {
  it('passes the SPEC validator', () => {
    assert.deepEqual(validateAll(loadData(DATA_DIR)).errors, []);
  });

  const index = JSON.parse(readFileSync(`${DATA_DIR}/index.json`, 'utf8'));
  const partOf = (id) => index.parts.find((part) => part.sections.includes(id))?.id;

  for (const [id, part, icon] of [['tree', 'around', 'עֵץ'], ['wardrobe', 'around', 'בֶּגֶד'], ['love', 'words', 'אַהֲבָה'], ['gift', 'words', 'מַתָּנָה'], ['celebrations', 'words', 'חַג'], ['cinema', 'around', 'קוֹלְנוֹעַ']]) {
    it(`has the "${id}" topic in the "${part}" part, with a Hebrew icon and some entries`, () => {
      const section = JSON.parse(readFileSync(`${DATA_DIR}/sections/${id}.json`, 'utf8'));
      assert.equal(partOf(id), part);
      assert.equal(section.icon, icon);
      assert.ok(section.items.length >= 10);
    });
  }

  it('has the verbs "gives" and "receives" for the gift topic', () => {
    const ids = JSON.parse(readFileSync(`${DATA_DIR}/sections/verbs.json`, 'utf8')).items.map((item) => item.id);
    assert.ok(ids.includes('verbs.noten') && ids.includes('verbs.mekabel'));
  });

  it('has no emoji in the love section', () => {
    const love = JSON.parse(readFileSync(`${DATA_DIR}/sections/love.json`, 'utf8'));
    assert.deepEqual(love.items.filter((item) => item.emoji !== undefined).map((item) => item.id), []);
  });

  // An emoji is a picture of the thing itself: only a section that a picture can stand for in full has them.
  // Everywhere else they clash with the typographic style (colours use a swatch instead).
  const WITH_EMOJI = ['animals', 'countries', 'produce'];
  for (const id of readdirSync(`${DATA_DIR}/sections`).map((file) => file.replace(/\.json$/, '')).filter((name) => !WITH_EMOJI.includes(name) && name !== 'love')) {
    it(`has no emoji in the "${id}" section`, () => {
      const section = JSON.parse(readFileSync(`${DATA_DIR}/sections/${id}.json`, 'utf8'));
      assert.deepEqual(section.items.filter((item) => item.emoji !== undefined).map((item) => item.id), []);
    });
  }

  it('has "to be": its infinitive and its past and future forms', () => {
    const read = (name) => JSON.parse(readFileSync(`${DATA_DIR}/sections/${name}.json`, 'utf8')).items;
    assert.ok(read('infinitives').some((item) => item.id === 'infinitives.lihyot' && item.he === 'לִהְיוֹת'));
    const verbs = new Map(read('verbs').map((item) => [item.id, item]));
    assert.deepEqual(Object.values(verbs.get('verbs.haya').forms), ['הָיָה', 'הָיְתָה', 'הָיוּ', 'הָיוּ']);
    assert.deepEqual(Object.values(verbs.get('verbs.yihye').forms), ['יִהְיֶה', 'תִּהְיֶה', 'יִהְיוּ', 'יִהְיוּ']);
  });
});

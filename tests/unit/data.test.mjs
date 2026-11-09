import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

  for (const [id, part, icon] of [['tree', 'around', 'עֵץ'], ['wardrobe', 'around', 'בֶּגֶד'], ['love', 'words', 'אַהֲבָה']]) {
    it(`has the "${id}" topic in the "${part}" part, with a Hebrew icon and some entries`, () => {
      const section = JSON.parse(readFileSync(`${DATA_DIR}/sections/${id}.json`, 'utf8'));
      assert.equal(partOf(id), part);
      assert.equal(section.icon, icon);
      assert.ok(section.items.length >= 10);
    });
  }
});

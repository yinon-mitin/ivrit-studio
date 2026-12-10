import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sectionGroups, groupAnchor, partOf, resolveRoute } from '../../assets/js/core/content.js';

const grouped = {
  id: 'alphabet',
  view: 'letter-grid',
  groups: [{ id: 'letters', title: { en: 'Letters' } }, { id: 'rows', view: 'letter-rows' }],
  items: [{ id: 'alphabet.alef', group: 'letters' }, { id: 'alphabet.vet', group: 'rows' }, { id: 'alphabet.bet', group: 'letters' }],
};
const ungrouped = { id: 'geresh', view: 'table', items: [{ id: 'geresh.jeans' }, { id: 'geresh.chile' }] };
const ids = (group) => group.items.map((item) => item.id);

describe('sectionGroups', () => {
  it('returns one untitled group with every entry for a section without groups', () => {
    const groups = sectionGroups(ungrouped);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].id, null);
    assert.equal(groups[0].view, 'table');
    assert.deepEqual(ids(groups[0]), ['geresh.jeans', 'geresh.chile']);
  });

  it('returns the groups in data order, each with its title and its entries in data order', () => {
    const groups = sectionGroups(grouped);
    assert.deepEqual(groups.map((g) => g.id), ['letters', 'rows']);
    assert.deepEqual(groups[0].title, { en: 'Letters' });
    assert.deepEqual(ids(groups[0]), ['alphabet.alef', 'alphabet.bet']);
  });

  it('uses the group view over the section view', () => {
    assert.deepEqual(sectionGroups(grouped).map((g) => g.view), ['letter-grid', 'letter-rows']);
  });

  it('returns only its own entries for a letter-rows group that has some', () => {
    assert.deepEqual(ids(sectionGroups(grouped)[1]), ['alphabet.vet']);
  });

  it('gives a letter-rows group without entries of its own every entry of the section', () => {
    const section = { ...grouped, groups: [...grouped.groups, { id: 'print-cursive', view: 'letter-rows' }] };
    assert.deepEqual(ids(sectionGroups(section)[2]), ['alphabet.alef', 'alphabet.vet', 'alphabet.bet']);
  });

  it('treats a group that inherits letter-rows from its section the same way', () => {
    const section = { ...ungrouped, view: 'letter-rows', groups: [{ id: 'all' }] };
    assert.deepEqual(ids(sectionGroups(section)[0]), ['geresh.jeans', 'geresh.chile']);
  });

  it('returns no entries for an empty group of another view', () => {
    const section = { ...grouped, groups: [...grouped.groups, { id: 'empty' }] };
    assert.deepEqual(sectionGroups(section)[2].items, []);
  });
});

describe('groupAnchor', () => {
  it('is <section>-<group>, the id of the group on the page', () => {
    assert.equal(groupAnchor('countries', 'eu-1'), 'countries-eu-1');
  });
});

const index = {
  parts: [
    { id: 'reading', title: { en: 'Reading', ru: 'Чтение' }, sections: ['alphabet', 'nikud'] },
    { id: 'words', title: { en: 'Words', ru: 'Слова' }, sections: ['countries'] },
  ],
};

describe('partOf', () => {
  it('returns the part that lists the section', () => {
    assert.equal(partOf(index, 'countries').id, 'words');
  });

  it('is undefined for a section in no part', () => {
    assert.equal(partOf(index, 'colors'), undefined);
  });
});

describe('resolveRoute', () => {
  it('opens the contents for #/, an empty hash and anything unknown', () => {
    for (const hash of ['', '#', '#/', '#/nowhere', '#/nowhere/at/all']) {
      assert.deepEqual(resolveRoute(hash, index), { name: 'contents' }, hash);
    }
  });

  it('opens a part at the top', () => {
    assert.deepEqual(resolveRoute('#/reading', index), { name: 'part', part: 'reading', section: null, group: null });
  });

  it('opens a part at one of its sections, and at a group of it', () => {
    assert.deepEqual(resolveRoute('#/words/countries', index), { name: 'part', part: 'words', section: 'countries', group: null });
    assert.deepEqual(resolveRoute('#/words/countries/asia', index), { name: 'part', part: 'words', section: 'countries', group: 'asia' });
  });

  it('opens a part at the top for a section of another part or no part', () => {
    assert.deepEqual(resolveRoute('#/reading/countries', index), { name: 'part', part: 'reading', section: null, group: null });
  });

  it('maps old #/<section> and #/<section>/<group> links to the section in its part', () => {
    assert.deepEqual(resolveRoute('#/nikud', index), { name: 'part', part: 'reading', section: 'nikud', group: null });
    assert.deepEqual(resolveRoute('#/countries/eu-1', index), { name: 'part', part: 'words', section: 'countries', group: 'eu-1' });
  });

  it('opens the contents for a malformed URI escape', () => {
    assert.deepEqual(resolveRoute('#/words/%E0%A4%A', index), { name: 'contents' });
  });

  it('decodes URI-encoded segments', () => {
    assert.deepEqual(resolveRoute('#/words/countries/%61sia', index), { name: 'part', part: 'words', section: 'countries', group: 'asia' });
  });

  it('opens the review screen for #/review and for one of the sections at #/review/<section>', () => {
    assert.deepEqual(resolveRoute('#/review', index), { name: 'review', section: null });
    assert.deepEqual(resolveRoute('#/review/countries', index), { name: 'review', section: 'countries' });
  });

  it('opens the queue of changed and new entries at #/review/todo', () => {
    assert.deepEqual(resolveRoute('#/review/todo', index), { name: 'review', section: null, queue: true });
  });

  it('opens the review list for a section that does not exist', () => {
    assert.deepEqual(resolveRoute('#/review/nowhere', index), { name: 'review', section: null });
  });
});

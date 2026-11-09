import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isSearchShortcut } from '../../assets/js/core/shortcut.js';

const press = (extra) => ({ key: '', code: '', shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...extra });

describe('isSearchShortcut', () => {
  it('accepts the slash key on an English layout', () => {
    assert.equal(isSearchShortcut(press({ key: '/', code: 'Slash' })), true);
  });

  it('accepts the same physical key on a Russian layout, where it types a full stop', () => {
    assert.equal(isSearchShortcut(press({ key: '.', code: 'Slash' })), true);
  });

  it('accepts a slash typed some other way (Shift+7 on a Russian layout)', () => {
    assert.equal(isSearchShortcut(press({ key: '/', code: 'Digit7', shiftKey: true })), true);
  });

  it('ignores the shifted slash key: a question mark, or a comma on a Russian layout', () => {
    assert.equal(isSearchShortcut(press({ key: '?', code: 'Slash', shiftKey: true })), false);
    assert.equal(isSearchShortcut(press({ key: ',', code: 'Slash', shiftKey: true })), false);
  });

  it('ignores other keys', () => {
    assert.equal(isSearchShortcut(press({ key: 'a', code: 'KeyA' })), false);
    assert.equal(isSearchShortcut(press({ key: '.', code: 'Period' })), false);
  });

  it('ignores browser and system shortcuts on that key', () => {
    for (const modifier of ['metaKey', 'ctrlKey', 'altKey']) {
      assert.equal(isSearchShortcut(press({ key: '/', code: 'Slash', [modifier]: true })), false, modifier);
    }
  });
});

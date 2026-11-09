// Keyboard shortcut predicates. Pure, no DOM.

/**
 * True for the key that focuses the search field: "/", also when typed on another layout by the same
 * physical key (a Russian layout types "." there; with Shift it types "," or "?", which is not the shortcut).
 * Browser and system shortcuts (Ctrl, Alt, Meta) are left alone.
 * @param {{ key: string, code: string, shiftKey: boolean, metaKey: boolean, ctrlKey: boolean, altKey: boolean }} event
 * @returns {boolean}
 */
export function isSearchShortcut({ key, code, shiftKey, metaKey, ctrlKey, altKey }) {
  if (metaKey || ctrlKey || altKey) return false;
  return key === '/' || (code === 'Slash' && !shiftKey);
}

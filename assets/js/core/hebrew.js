// Hebrew text helpers: nikud removal and detection. Pure, no DOM.

// Cantillation, vowel points, dagesh, meteg, rafe, shin/sin dots, upper/lower dots, qamats qatan.
// Maqaf (U+05BE), paseq, sof pasuq, geresh and gershayim are kept.
const NIKUD = /[֑-ְ֯-ׇֽֿׁׂׅׄ]/g;
const HEBREW_LETTER = /[א-ת]/;

/**
 * Removes nikud and cantillation. Precomposed presentation forms (e.g. U+FB31) are
 * decomposed first so their marks go too; other text is returned in NFC.
 * @param {string} text
 * @returns {string}
 */
export function stripNikud(text) {
  return text.normalize('NFD').replace(NIKUD, '').normalize('NFC');
}

/**
 * True when the text contains at least one Hebrew letter.
 * @param {string} text
 * @returns {boolean}
 */
export function isHebrew(text) {
  return HEBREW_LETTER.test(text.normalize('NFD'));
}

/**
 * The Hebrew text to show for an entry: `he` with nikud on, otherwise `plain` or the stripped `he`.
 * @param {{ he: string, plain?: string }} entry
 * @param {boolean} nikudOn
 * @returns {string}
 */
export function displayHe(entry, nikudOn) {
  return nikudOn ? entry.he : entry.plain ?? stripNikud(entry.he);
}

const FINAL_FORMS = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };

/** The letters of a word only: no nikud, geresh or gershayim, final forms as ordinary letters. */
const letters = (text) => [...stripNikud(text)].filter((ch) => HEBREW_LETTER.test(ch)).map((ch) => FINAL_FORMS[ch] ?? ch).join('');

/**
 * Compares two Hebrew words by the alphabet (aleph first, tav last), ignoring nikud, geresh,
 * gershayim and the difference between final and ordinary letters. For `Array.prototype.sort`.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareHebrew(a, b) {
  const [x, y] = [letters(a), letters(b)];
  return x < y ? -1 : x > y ? 1 : 0;
}

// Layout of the flowing section titles (after getartcraft.com): passed titles stacked at the top, the
// current one large below them, coming ones stacked up from the bottom. Pure, no DOM.

/**
 * @typedef {{ top: number, bottom: number, line: number, large: number, gap: number, scale?: number }} TocMetrics
 *   top: where the stack starts; bottom: where the upcoming stack ends; line: one small title's height;
 *   large: the current title's height; gap: space around the current title (all px, screen coordinates);
 *   scale: how large the current title is drawn (default large / line; give it when the title is tall because it wraps,
 *   so that it grows taller, not wider)
 */

/**
 * Where each title goes and how large it is drawn, for `count` titles with the one at `current` being
 * read. Upcoming titles never overlap the current one: on a short screen they move down instead.
 * @param {number} count
 * @param {number} current
 * @param {TocMetrics} metrics
 * @returns {Array<{ state: 'past' | 'current' | 'upcoming', y: number, scale: number }>}
 */
export function tocLayout(count, current, { top, bottom, line, large, gap, scale = large / line }) {
  const currentY = top + current * line + (current > 0 ? gap : 0);
  const below = currentY + large + gap;
  return Array.from({ length: count }, (_, i) => {
    if (i < current) return { state: 'past', y: top + i * line, scale: 1 };
    if (i === current) return { state: 'current', y: currentY, scale };
    const fromBottom = bottom - (count - i) * line;
    return { state: 'upcoming', y: Math.max(fromBottom, below + (i - current - 1) * line), scale: 1 };
  });
}

/** The smallest share of its size a title shrinks to; below it the title is cut with an ellipsis instead. */
const MIN_FIT = 0.5;

/**
 * How much to shrink a title's text so that its longest unbreakable word fits its box.
 * @param {number} needed width the word takes at full size (px)
 * @param {number} available width of the box (px)
 * @returns {number} between 0.5 and 1; 1 when it fits or nothing is measured (no layout yet)
 */
export function fitFactor(needed, available) {
  if (needed <= 0 || available <= 0 || needed <= available) return 1;
  return Math.max(MIN_FIT, available / needed);
}

// Flowing section titles (laptop), after getartcraft.com: a fixed layer beside the ruler with the
// part's section titles — passed ones small at the top, the one being read large below them, coming
// ones small at the bottom. As the page scrolls they flow between those places (CSS transitions on
// transform). The layer lets clicks through; each title is a link to its section.
import { tocLayout, fitFactor } from '../core/toc.js';
import { t, localized } from '../core/i18n.js';
import { el } from '../views/dom.js';

/** Sizes of a title line, as drawn by the CSS (.flow-toc-item): small line and the current one. */
const LINE = 22;
const LARGE = 44;
const GAP = 10;

/**
 * Builds the layer once and returns its controls.
 * @param {HTMLElement} root where to put it (the app container)
 * @returns {{ setPart: (part: { id: string, sections: Array<{ id: string, title: { en: string, ru: string },
 *   shortTitle?: { en: string, ru: string } }> } | null,
 *   lang: 'en' | 'ru') => void, setActive: (active: boolean) => void,
 *   update: (current: number, area: { top: number, bottom: number }) => void }}
 */
export function mountFlowToc(root) {
  const layer = el('nav', 'flow-toc');
  layer.id = 'flow-toc';
  layer.hidden = true;
  root.append(layer);
  let shown = -1;
  let size = '';
  let last = null;

  const controls = {
    setPart(part, lang) {
      layer.setAttribute('aria-label', t('sections', lang));
      shown = -1;
      layer.replaceChildren(...(part?.sections ?? []).map((section) => {
        // A long title may have a shorter one for this narrow column; the full one shows on hover.
        const link = el('a', 'flow-toc-item', localized(section.shortTitle ?? section.title, lang));
        link.title = localized(section.title, lang);
        link.href = `#/${part.id}/${section.id}`;
        link.dataset.section = section.id;
        return link;
      }));
    },
    setActive(active) {
      layer.hidden = !active;
      if (active) document.documentElement.dataset.flowToc = '';
      else delete document.documentElement.dataset.flowToc;
    },
    update(current, area) {
      last = { current, area };
      // Nothing to measure while hidden; lay out again when it is shown.
      if (layer.hidden) { shown = -1; return; }
      // Lay out again only when the section being read or the space changes.
      const key = `${area.top}:${area.bottom}`;
      if (current === shown && key === size) return;
      shown = current;
      size = key;
      const items = [...layer.children];
      if (items.length === 0) return;
      items.forEach((item, i) => { item.dataset.state = i < current ? 'past' : i === current ? 'current' : 'upcoming'; });
      // A title wider than its max-width (a long word makes the box wider) is drawn smaller to fit, by scale:
      // unlike font-size it cannot be stopped by the reader's minimum font size.
      const fits = items.map((item) => fitFactor(item.offsetWidth, parseFloat(getComputedStyle(item).maxWidth)));
      // The current title may wrap (a long one, drawn large): measure it to keep the others clear.
      const scale = (LARGE / LINE) * fits[current];
      const large = Math.max(LINE, items[current].offsetHeight) * scale;
      tocLayout(items.length, current, { top: area.top, bottom: area.bottom, line: LINE, large, gap: GAP, scale }).forEach((place, i) => {
        items[i].style.setProperty('--y', `${place.y}px`);
        items[i].style.setProperty('--scale', String(i === current ? place.scale : place.scale * fits[i]));
        if (place.state === 'current') items[i].setAttribute('aria-current', 'location');
        else items[i].removeAttribute('aria-current');
      });
    },
  };
  // Text widths change when fonts arrive: measure again then.
  document.fonts?.ready.then(() => {
    shown = -1;
    if (last) controls.update(last.current, last.area);
  });
  return controls;
}

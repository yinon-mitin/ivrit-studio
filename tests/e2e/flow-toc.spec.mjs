// Flowing section titles (SPEC Layout): on wide screens, a part page with several sections shows their
// titles beside the ruler — passed ones at the top, the current one large, coming ones at the bottom —
// and they flow as the page scrolls. Each title is a link to its section.
import { test, expect } from '@playwright/test';
import { open, readParts, expectNoSeriousAxe, animationsSettled } from './helpers.mjs';

// A part whose titles all show in full here; the ones with a shortTitle are checked on their own below.
const part = readParts().find((p) => p.sections.length >= 3 && p.sections.every((s) => !s.shortTitle));
const items = (page) => page.locator('#flow-toc .flow-toc-item');
const currentTitle = (page) => items(page).evaluateAll((nodes) => nodes.findIndex((n) => n.dataset.state === 'current'));
const states = (page) => items(page).evaluateAll((nodes) => nodes.map((n) => n.dataset.state));

test.describe('at 1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('marks passed, current and coming sections while scrolling, and lays them out top to bottom', async ({ page }) => {
    await open(page, `#/${part.id}`);
    await expect(items(page)).toHaveText(part.sections.map((s) => s.title.en));
    await expect.poll(() => states(page)).toEqual(part.sections.map((_, i) => (i === 0 ? 'current' : 'upcoming')));
    const middle = 1;
    await page.locator(`#${part.sections[middle].id}`).evaluate((node) => node.scrollIntoView());
    await expect.poll(() => states(page)).toEqual(part.sections.map((_, i) => (i < middle ? 'past' : i === middle ? 'current' : 'upcoming')));
    await expect(items(page).nth(middle)).toHaveAttribute('aria-current', 'location');
    // No two titles overlap; past above current above coming. Measured once they have finished flowing.
    await animationsSettled(page);
    const boxes = await items(page).evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
    for (let i = 1; i < boxes.length; i += 1) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1] - 0.5);
  });

  // Puts the top of section `index` at `fraction` of the viewport height from the top of the screen.
  const placeSection = async (page, index, fraction) => {
    const height = page.viewportSize().height;
    await page.locator(`#${part.sections[index].id}`).evaluate((node, offset) => {
      window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - offset);
    }, height * fraction);
  };

  test('a section becomes current when its top reaches the reading line, 70% down the screen, in the bar too', async ({ page }) => {
    await open(page, `#/${part.id}`);
    await placeSection(page, 1, 0.8);
    await expect.poll(() => currentTitle(page)).toBe(0);
    await expect(page.locator('#page-bar .page-current-section')).toHaveText(part.sections[0].title.en);
    await placeSection(page, 1, 0.6);
    await expect.poll(() => currentTitle(page)).toBe(1);
    await expect(page.locator('#page-bar .page-current-section')).toHaveText(part.sections[1].title.en);
  });

  test('at the end of the page the last title is current, even when its section is short', async ({ page }) => {
    await open(page, `#/${part.id}`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => currentTitle(page)).toBe(part.sections.length - 1);
    await expect(page.locator('#page-bar .page-current-section')).toHaveText(part.sections.at(-1).title.en);
  });

  test('a title is a link that scrolls to its section', async ({ page }) => {
    await open(page, `#/${part.id}`);
    const last = part.sections.at(-1);
    await items(page).last().click();
    await expect(page.locator(`#${last.id} .section-title`)).toBeInViewport();
    await expect.poll(() => states(page)).toContain('current');
    await expect(items(page).last()).toHaveAttribute('data-state', 'current');
  });

  test('the content keeps clear of the titles; axe clean in both themes', async ({ page }) => {
    await open(page, `#/${part.id}`);
    // Measure once the titles have finished flowing: mid-flow a title is drawn at a size it does not keep.
    await animationsSettled(page);
    const [contentRight, titlesLeft] = await page.evaluate(() => {
      const content = document.getElementById('content');
      const right = content.getBoundingClientRect().right - parseFloat(getComputedStyle(content).paddingRight);
      const left = Math.min(...[...document.querySelectorAll('.flow-toc-item')].map((n) => n.getBoundingClientRect().left));
      return [right, left];
    });
    expect(contentRight).toBeLessThanOrEqual(titlesLeft);
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      await expectNoSeriousAxe(page);
    }
  });
});

test('hidden below 72rem, on the contents and in print', async ({ page, isMobile }) => {
  await open(page, `#/${part.id}`);
  if (page.viewportSize().width < 1152) await expect(page.locator('#flow-toc')).toBeHidden();
  await open(page, '#/');
  await expect(page.locator('#flow-toc')).toBeHidden();
  // A phone never grows to 1440 px (its layout width stays the device's); widen desktop projects only.
  if (isMobile) return;
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, `#/${part.id}`);
  await expect(page.locator('#flow-toc')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#flow-toc')).toBeHidden();
});

test.describe('with the ruler but without the flowing titles (64–72 rem)', () => {
  test.use({ viewport: { width: 1100, height: 800 } });

  test('the ruler\'s title changes when a section top reaches the reading line, 70% down the screen', async ({ page }) => {
    await open(page, `#/${part.id}`);
    await expect(page.locator('#ruler')).toBeVisible();
    await expect(page.locator('#flow-toc')).toBeHidden();
    const height = page.viewportSize().height;
    const place = (fraction) => page.locator(`#${part.sections[1].id}`).evaluate((node, offset) => {
      window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - offset);
    }, height * fraction);
    await place(0.8);
    await expect(page.locator('#ruler .ruler-title')).toHaveText(part.sections[0].title.en);
    await place(0.6);
    await expect(page.locator('#ruler .ruler-title')).toHaveText(part.sections[1].title.en);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('a section still becomes current at the line under the bar, not at the reading line of the titles', async ({ page }) => {
    await open(page, `#/${part.id}`);
    // The top of section 1 is 40% down the screen: past the middle, still below the bar.
    await page.locator(`#${part.sections[1].id}`).evaluate((node) => {
      window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.4);
    });
    await expect(page.locator('#page-bar .page-current-section')).toHaveText(part.sections[0].title.en);
  });
});

test.describe('a long title has a shorter one for this column', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const lang of ['en', 'ru']) {
    test(`shows shortTitle in ${lang} and the full title on hover`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('ivrit-studio:settings', JSON.stringify({ lang: value })), lang);
      const withShort = readParts().find((p) => p.sections.length >= 3 && p.sections.some((s) => s.shortTitle));
      await open(page, `#/${withShort.id}`);
      await expect(items(page)).toHaveText(withShort.sections.map((s) => (s.shortTitle ?? s.title)[lang]));
      expect(await items(page).evaluateAll((nodes) => nodes.map((n) => n.title))).toEqual(withShort.sections.map((s) => s.title[lang]));
    });
  }
});

// A title is never cut short: the current one is drawn large and shrinks to fit its box, the small ones are
// short enough for theirs (a long section title has a shorter `shortTitle` for this column). Every section of
// every part, in both languages, with each one current in turn. "Cut" means the drawn text is wider than its box
// (it would be clipped, or spill over the ruler) or reaches into the page text (past the room the content keeps
// clear for the titles); measured on the screen, so it holds whatever the reader's fonts and scaling are.
test.describe('no title is cut off, at 1280 px', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  for (const lang of ['en', 'ru']) {
    for (const p of readParts().filter((candidate) => candidate.sections.length >= 2)) {
      test(`${p.id} in ${lang}`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem('ivrit-studio:settings', JSON.stringify({ lang: value })), lang);
        await open(page, `#/${p.id}`);
        const cut = (node) => {
          const content = document.getElementById('content');
          const clear = content.getBoundingClientRect().right - parseFloat(getComputedStyle(content).paddingRight);
          const range = document.createRange();
          range.selectNodeContents(node);
          const drawn = range.getBoundingClientRect();
          return drawn.width > node.getBoundingClientRect().width + 1 || drawn.left < clear - 1;
        };
        for (const [index, section] of p.sections.entries()) {
          await page.locator(`#${section.id}`).evaluate((node) => {
            window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.5);
          });
          // A short section near the end of the page cannot reach the middle: a later one becomes current.
          await expect.poll(() => currentTitle(page)).toBeGreaterThanOrEqual(index);
          await animationsSettled(page);
          const truncated = await items(page).evaluateAll((nodes, fn) => nodes
            .filter(new Function(`return ${fn}`)())
            .map((node) => node.textContent), cut.toString());
          expect(truncated, `with "${section.title[lang]}" current`).toEqual([]);
        }
      });
    }
  }
});

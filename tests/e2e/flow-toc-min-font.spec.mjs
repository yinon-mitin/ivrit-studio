// Flowing section titles for a reader whose browser has a minimum font size (SPEC Layout): that setting stops
// text from shrinking by font-size, so a long title must still fit its box another way.
import { test, expect } from '@playwright/test';
import { open, readParts, animationsSettled } from './helpers.mjs';

test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--blink-settings=minimumFontSize=20'] } });

const items = (page) => page.locator('#flow-toc .flow-toc-item');
const currentTitle = (page) => items(page).evaluateAll((nodes) => nodes.findIndex((n) => n.dataset.state === 'current'));

test('no title is cut off or reaches into the page text, each section of Grammar current in turn, in Russian', async ({ page }) => {
  const grammar = readParts().find((candidate) => candidate.id === 'grammar');
  await page.addInitScript(() => localStorage.setItem('ivrit-studio:settings', JSON.stringify({ lang: 'ru' })));
  await open(page, `#/${grammar.id}`);
  for (const [index, section] of grammar.sections.entries()) {
    await page.locator(`#${section.id}`).evaluate((node) => {
      window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.5);
    });
    await expect.poll(() => currentTitle(page)).toBeGreaterThanOrEqual(index);
    await animationsSettled(page);
    const wider = await items(page).evaluateAll((nodes) => nodes.filter((node) => {
      const content = document.getElementById('content');
      const clear = content.getBoundingClientRect().right - parseFloat(getComputedStyle(content).paddingRight);
      const range = document.createRange();
      range.selectNodeContents(node);
      const drawn = range.getBoundingClientRect();
      return drawn.width > node.getBoundingClientRect().width + 1 || drawn.left < clear - 1;
    }).map((node) => node.textContent));
    expect(wider, `with "${section.title.ru}" current`).toEqual([]);
  }
});

// Review (SPEC Review) with entries verified in the data: they count as checked, and what is new or
// changed is gathered at the top, so the teacher sees her progress and checks new words quickly.
import { test, expect } from '@playwright/test';
import { open, readParts, expectNoHorizontalOverflow, expectNoSeriousAxe } from './helpers.mjs';

const sections = readParts().flatMap((part) => part.sections);
const card = (page) => page.locator('#content .review-card');

test('verified entries count as checked, finished sections are ticked, and the queue holds every entry still to check', async ({ page }) => {
  const done = sections.find((s) => s.items.every((item) => item.verified));
  const toCheck = sections.flatMap((s) => s.items).filter((item) => !item.verified).length;
  await open(page, '#/review');
  await expect(page.locator(`a[data-section="${done.id}"]`)).toContainText(`${done.items.length} correct · 0 to fix · 0 left`);
  await expect(page.locator(`a[data-section="${done.id}"]`)).toHaveAttribute('data-done', '');
  await expect(page.getByRole('link', { name: `Check what changed and what is new (${toCheck})` })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousAxe(page);

  await open(page, `#/review/${done.id}`);
  await expect(card(page)).toHaveAttribute('data-verdict', 'verified');
  await expect(card(page)).toContainText('Already verified');
  await expectNoSeriousAxe(page);
});

test('a new word appears in the queue by itself, is checked in one keystroke, and then nothing is left', async ({ page }) => {
  const last = sections.at(-1);
  const word = { id: `${last.id}.new-word`, he: 'מִלָּה', translit: 'Mila', en: 'word', ru: 'слово', verified: false, ...(last.groups?.length ? { group: last.groups[0].id } : {}) };
  await page.route('**/data/sections/*.json', (route) => {
    const section = sections.find((s) => route.request().url().endsWith(`/${s.id}.json`));
    const items = section.items.map((item) => ({ ...item, verified: true }));
    return route.fulfill({ json: { ...section, items: section.id === last.id ? [...items, word] : items } });
  });
  await open(page, '#/review');
  await page.getByRole('link', { name: 'Check what changed and what is new (1)' }).click();
  await expect(card(page)).toContainText('Mila');
  await expect(card(page).locator('.review-from')).toHaveText(last.title.en);
  await page.keyboard.press('1');
  await expect(page.locator('.review-done')).toContainText('Every entry of this section is checked.');
  await open(page, '#/review');
  await expect(page.locator('.review-all-checked')).toBeVisible();
  await expect(page.locator(`a[data-section="${last.id}"]`)).toHaveAttribute('data-done', '');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await expectNoSeriousAxe(page);
  }
});

// Review (SPEC Review): the teacher's check of the dictionary at #/review.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { open, readParts, expectNoHorizontalOverflow, expectNoSeriousAxe, recordRequests, externalRequests } from './helpers.mjs';

const KEY = 'ivrit-studio:review';
const sections = readParts().flatMap((part) => part.sections);
const first = sections[0];
const card = (page) => page.locator('#content .review-card');

test('the list shows every section with its size and progress, and no link to it is in the public header', async ({ page }) => {
  await open(page, '#/review');
  await expect(page.locator('#content [data-screen="review"] a[data-section]')).toHaveCount(sections.length);
  await expect(page.locator(`a[data-section="${first.id}"]`)).toContainText(first.title.en);
  await expect(page.locator(`a[data-section="${first.id}"]`)).toContainText(`${first.items.length} left`);
  await expect(page.locator('header nav a[href="#/review"]')).toHaveCount(0);
  await expect(page.locator('header nav a[aria-current]')).toHaveCount(0);
});

test('a card shows the entry with nikud and without, 1 marks it correct and moves on, and 2 asks what to fix', async ({ page }) => {
  await open(page, `#/review/${first.id}`);
  const item = first.items[0];
  await expect(page.locator('[data-position]')).toHaveText(`1 of ${first.items.length}`);
  const heb = card(page).locator('.review-line').first().locator('[lang="he"]');
  await expect(heb.first()).toHaveText(item.he);
  await expect(heb.nth(1)).toHaveText(item.plain ?? item.he.normalize('NFD').replace(/[֑-ׇ]/g, '').normalize('NFC'));
  await expect(card(page)).toContainText(item.translit);

  await page.keyboard.press('1');
  await expect(page.locator('[data-position]')).toHaveText(`2 of ${first.items.length}`);
  await page.keyboard.press('ArrowLeft');
  await expect(card(page)).toHaveAttribute('data-verdict', 'ok');
  await expect(page.getByRole('button', { name: 'Correct' })).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('2');
  await expect(page.getByLabel('What to fix')).toBeFocused();
  await page.keyboard.type('dagesh in the bet');
  const marks = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).marks, KEY);
  expect(marks[item.id].verdict).toBe('ok');
  expect(marks[first.items[1].id]).toMatchObject({ verdict: 'fix', comment: 'dagesh in the bet' });
});

test('typing a comment is not taken for a shortcut', async ({ page }) => {
  await open(page, `#/review/${first.id}`);
  await page.keyboard.press('2');
  await page.keyboard.type('12 ← →');
  await expect(page.locator('[data-position]')).toHaveText(`1 of ${first.items.length}`);
  await expect(page.getByLabel('What to fix')).toHaveValue('12 ← →');
});

test('the review resumes at the first entry not yet checked, and the list shows the counts', async ({ page }) => {
  await open(page, `#/review/${first.id}`);
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await page.keyboard.type('x');
  await open(page, '#/review');
  await expect(page.locator(`a[data-section="${first.id}"]`)).toContainText(`1 correct · 1 to fix · ${first.items.length - 2} left`);
  await page.locator(`a[data-section="${first.id}"]`).click();
  await expect(page.locator('[data-position]')).toHaveText(`3 of ${first.items.length}`);
});

test('finishing a section says so, offers the next one, and Export downloads the marks as a file', async ({ page }) => {
  const small = sections.find((s) => s.items.length <= 9);
  const next = sections[sections.indexOf(small) + 1];
  await open(page, `#/review/${small.id}`);
  await page.getByRole('button', { name: 'Correct' }).click();
  for (let i = 1; i < small.items.length - 1; i += 1) await page.keyboard.press('1');
  await page.keyboard.press('2');
  await page.keyboard.type('check the vowel');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.review-done')).toContainText('Every entry of this section is checked.');
  if (next) await expect(page.getByRole('link', { name: 'Next section' })).toHaveAttribute('href', `#/review/${next.id}`);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export marks' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^ivrit-review-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
  expect(data).toMatchObject({ app: 'ivrit-studio', kind: 'review', version: 1 });
  expect(data.marks).toHaveLength(small.items.length);
  expect(data.marks.at(-1)).toMatchObject({ id: small.items.at(-1).id, verdict: 'fix', comment: 'check the vowel' });
  expect(data.summary).toMatchObject({ fix: 1, ok: small.items.length - 1 });
});

test('the cards in Russian speak Russian', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ivrit-studio:settings', JSON.stringify({ lang: 'ru' })));
  await open(page, `#/review/${first.id}`);
  await expect(page.getByRole('button', { name: 'Верно' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Нужна правка' })).toBeVisible();
});

test('no sideways scroll, no serious axe violations, and nothing leaves the site, in both themes', async ({ page, baseURL }) => {
  const requests = recordRequests(page);
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((value) => localStorage.setItem('ivrit-studio:settings', JSON.stringify({ theme: value })), theme);
    for (const hash of ['#/review', `#/review/${first.id}`, `#/review/${sections.find((s) => s.items.some((i) => i.forms && i.related))?.id ?? first.id}`]) {
      await open(page, hash);
      await expectNoHorizontalOverflow(page);
      await expectNoSeriousAxe(page);
    }
  }
  await page.keyboard.press('2');
  await expectNoSeriousAxe(page);
  expect(externalRequests(requests, baseURL)).toEqual([]);
});

test('the review code and styles are not part of the first load, but the card is styled once it opens', async ({ page }) => {
  const urls = recordRequests(page);
  await open(page, '#/');
  expect(urls.some((url) => url.endsWith('/ui/review.js') || url.endsWith('/css/review.css'))).toBe(false);
  await open(page, `#/review/${first.id}`);
  expect(urls.some((url) => url.endsWith('/css/review.css'))).toBe(true);
  await expect(card(page)).toHaveCSS('border-inline-start-width', '6px');
});

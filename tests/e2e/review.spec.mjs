// Review (SPEC Review): the teacher's check of the dictionary at #/review.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { open, readParts, expectNoHorizontalOverflow, expectNoSeriousAxe, recordRequests, externalRequests } from './helpers.mjs';

const KEY = 'ivrit-studio:review';
const sections = readParts().flatMap((part) => part.sections);
const first = sections[0];
const card = (page) => page.locator('#content .review-card');

// These tests check the review flow on data with nothing verified yet; how entries verified in the
// data are shown is in review-verified.spec.mjs.
test.beforeEach(async ({ page }) => {
  await page.route('**/data/sections/*.json', (route) => {
    const section = sections.find((s) => route.request().url().endsWith(`/${s.id}.json`));
    return route.fulfill({ json: { ...section, items: section.items.map((item) => ({ ...item, verified: false })) } });
  });
});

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
  expect(data).toMatchObject({ app: 'ivrit-studio', kind: 'review', version: 2 });
  expect(data.marks).toHaveLength(small.items.length);
  expect(data.marks.at(-1)).toMatchObject({ id: small.items.at(-1).id, verdict: 'fix', comment: 'check the vowel' });
  expect(data.summary).toMatchObject({ fix: 1, ok: small.items.length - 1 });
  expect(data.seen).toEqual(small.items.map((item) => item.id));
});

test('a related word on the card shows its meaning in both languages', async ({ page }) => {
  const family = sections.find((s) => s.id === 'family');
  const at = family.items.findIndex((item) => item.related?.some((word) => word.en && word.ru));
  const word = family.items[at].related.find((w) => w.en && w.ru);
  await open(page, `#/review/${family.id}`);
  for (let i = 0; i < at; i += 1) await page.keyboard.press('ArrowRight');
  const line = card(page).locator('.review-line[data-kind="related"]').filter({ hasText: word.ru }).first();
  await expect(line).toContainText(word.en);
});

test('pressing "Needs a fix" again keeps the comment and moves on; "Remove mark" takes the mark away', async ({ page }) => {
  await open(page, `#/review/${first.id}`);
  await page.keyboard.press('2');
  await page.keyboard.type('the vowel');
  await page.getByRole('button', { name: 'Needs a fix' }).click();
  await expect(page.locator('[data-position]')).toHaveText(`2 of ${first.items.length}`);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByLabel('What to fix')).toHaveValue('the vowel');
  await page.getByRole('button', { name: 'Correct' }).click();
  let marks = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).marks, KEY);
  expect(marks[first.items[0].id]).toMatchObject({ verdict: 'ok', comment: 'the vowel' });
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button', { name: 'Remove mark' }).click();
  await expect(card(page)).toHaveAttribute('data-verdict', 'none');
  marks = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).marks, KEY);
  expect(marks[first.items[0].id]).toBeUndefined();
});

test('a fix with an empty comment asks for one, without stopping the teacher', async ({ page }) => {
  await open(page, `#/review/${first.id}`);
  await page.keyboard.press('2');
  await expect(card(page).locator('.review-hint')).toBeVisible();
  await page.keyboard.type('x');
  await expect(card(page).locator('.review-hint')).toBeHidden();
});

test('a fix from before the entry was changed comes back to be checked again, with the old comment', async ({ page }) => {
  const item = first.items[2];
  await page.addInitScript(([key, id]) => localStorage.setItem(key, JSON.stringify({ version: 1, marks: { [id]: { verdict: 'fix', comment: 'omit', at: 1 } } })), [KEY, item.id]);
  await open(page, '#/review');
  await expect(page.locator(`a[data-section="${first.id}"]`)).toContainText('1 to check again');
  await page.locator(`a[data-section="${first.id}"]`).click();
  await expect(page.locator('[data-position]')).toHaveText(`1 of ${first.items.length}`);
  for (let i = 0; i < 2; i += 1) await page.keyboard.press('ArrowRight');
  await expect(card(page)).toHaveAttribute('data-verdict', 'changed');
  await expect(card(page)).toContainText('Changed since your mark');
  await expect(card(page)).toContainText('omit');
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousAxe(page);
  await page.keyboard.press('1');
  const marks = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).marks, KEY);
  expect(marks[item.id]).toMatchObject({ verdict: 'ok' });
  expect(marks[item.id].fp).toMatch(/^[0-9a-f]{8}$/);
});

test('at the end of a section the rest can be marked correct at once, without touching a fix', async ({ page }) => {
  const small = sections.find((s) => s.items.length <= 9 && s.items.length >= 3);
  await open(page, `#/review/${small.id}`);
  await page.keyboard.press('2');
  await page.keyboard.type('x');
  await page.getByRole('button', { name: 'Next' }).click();
  for (let i = 1; i < small.items.length; i += 1) await page.keyboard.press('ArrowRight');
  const rest = page.getByRole('button', { name: `Mark the remaining ${small.items.length - 1} correct` });
  await expectNoSeriousAxe(page);
  await rest.click();
  await expect(rest).toHaveCount(0);
  await expect(page.locator('.review-done')).toContainText('Every entry of this section is checked.');
  await expect(page.locator('.review-done')).toContainText(`${small.items.length - 1} correct · 1 to fix · 0 left`);
});

test('a later round: an earlier report is loaded, the queue holds what changed and what is new, and what was seen is confirmed at once', async ({ page }) => {
  // The data with nothing verified yet, so the round does not depend on what the real data has verified.
  const fresh = sections.map((s) => ({ ...s, items: s.items.map((item) => ({ ...item, verified: false })) }));
  await page.route('**/data/sections/*.json', (route) => route.fulfill({ json: fresh.find((s) => route.request().url().endsWith(`/${s.id}.json`)) }));
  const sec = fresh.find((s) => s.items.length >= 3);
  const seen = sec.items.slice(0, -1).map((item) => item.id);
  // Never seen and not verified yet: new to the teacher.
  const unseen = fresh.flatMap((s) => s.items).filter((item) => !seen.includes(item.id) && !item.verified).length;
  const report = { app: 'ivrit-studio', kind: 'review', version: 2, marks: [{ id: sec.items[0].id, verdict: 'fix', comment: 'omit', at: 1 }], seen };
  await open(page, '#/review');
  await page.locator('.review-round input[type="file"]').setInputFiles({ name: 'report.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(report)) });
  await expect(page.locator('.review-round-status')).toHaveText('Report loaded: 1 marks added.');
  const queue = page.getByRole('link', { name: `Check what changed and what is new (${1 + unseen})` });
  await expect(queue).toBeVisible();
  await expect(page.getByRole('button', { name: `Mark the ${seen.length - 1} entries seen last time without a mark as correct` })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousAxe(page);

  await page.getByRole('button', { name: /entries seen last time/ }).click();
  await expect(page.locator(`a[data-section="${sec.id}"]`)).toContainText(`${seen.length - 1} correct · 0 to fix · 1 left · 1 to check again`);
  await expect(page.getByRole('button', { name: /entries seen last time/ })).toHaveCount(0);

  await queue.click();
  await expect(card(page)).toHaveAttribute('data-verdict', 'changed');
  await expect(card(page)).toContainText('omit');
  await expect(card(page).locator('.review-from')).toHaveText(sec.title.en);
  await page.keyboard.press('1');
  await expect(card(page)).toHaveAttribute('data-verdict', 'none');
  await expect(card(page).locator('.review-from')).toHaveText(sec.title.en);
  await expect(card(page)).toContainText(sec.items.at(-1).translit);
  await expectNoSeriousAxe(page);
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
  expect(stored.seen).toContain(sec.items.at(-1).id);
});

test('a file that is not a review report is refused and changes nothing', async ({ page }) => {
  await open(page, '#/review');
  await page.locator('.review-round input[type="file"]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') });
  await expect(page.locator('.review-round-status')).toHaveText('This file is not a review report.');
  await expect(page.locator(`a[data-section="${first.id}"]`)).toContainText(`${first.items.length} left`);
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

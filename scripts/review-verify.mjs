#!/usr/bin/env node
// review-verify.mjs — the entries a teacher's review file confirms (SPEC Review): her "correct" marks
// whose entry has not changed since (core/review.js verifiableIds). Prints them; with --write also
// sets `verified: true` on them in data/sections/*.json. Setting verified needs the owner's go-ahead
// (SPEC Boundaries: Ask first), so the default is a dry run.
// Usage: node scripts/review-verify.mjs <ivrit-review-YYYY-MM-DD.json> [--write] [data-dir]
// Exit: 0 done, 1 unreadable or not a review file.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifiableIds } from '../assets/js/core/review.js';
import { loadData } from './validate.mjs';

if (import.meta.main) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const [file, dir = 'data'] = args.filter((arg) => arg !== '--write');
  if (!file) {
    console.error('usage: node scripts/review-verify.mjs <review file> [--write] [data-dir]');
    process.exit(1);
  }
  let ids;
  let data;
  try {
    data = loadData(dir);
    const order = data.index.parts.flatMap((part) => part.sections);
    ids = verifiableIds(JSON.parse(readFileSync(file, 'utf8')), order.map((name) => data.sections[name]));
  } catch (error) {
    console.error(`review-verify: ${error.message}`);
    process.exit(1);
  }
  const pending = ids.filter((id) => data.sections[id.split('.')[0]].items.find((item) => item.id === id).verified !== true);
  for (const id of pending) console.log(id);
  console.log(`review-verify: ${ids.length} confirmed, ${pending.length} not yet verified${write ? ', writing' : ' (dry run; --write to set verified: true)'}`);
  if (!write) process.exit(0);
  // Edit the line of each entry in place, so the files keep their one-entry-per-line layout.
  for (const [section, sectionIds] of Object.entries(Object.groupBy(pending, (id) => id.split('.')[0]))) {
    const path = join(dir, 'sections', `${section}.json`);
    const lines = readFileSync(path, 'utf8').split('\n').map((line) => {
      const id = sectionIds.find((one) => line.includes(`"id": "${one}"`));
      return id ? line.replace('"verified": false', '"verified": true') : line;
    });
    writeFileSync(path, lines.join('\n'));
  }
}

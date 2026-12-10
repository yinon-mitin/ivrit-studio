# Todo: the teacher's review of 2026-12-09

Plan: approved 2026-12-10 (`~/.claude/plans/fancy-waddling-chipmunk-…md`). File: `ivrit-review-2026-12-09.json` (ok 11, fix 132, unmarked 932). She went through all 41 sections and marked mostly problems; the unmarked entries were seen but are not confirmed.

## Done
- [x] C1 `formsPlain` (+ `related[].plain` in the contract), search finds both
- [x] C2 related words on the review card show EN · RU
- [x] C3 marks remember the entry's fingerprint; changed entries come back as "check again" with the old comment; export version 2
- [x] C4 "Mark the remaining N correct" at the end of a section (only on the end screen, not in the list: she should have stepped through the section first)
- [x] C5 a second press keeps a comment (moves on); "Remove mark"; hint for an empty comment
- [x] C6 `scripts/review-verify.mjs` (dry run by default)
- [x] D1–D4 content (1075 → 1082 entries; `plain` 98 → 140; 54 forms with `formsPlain`)

## Round 2 (done 2026-12-10)
- [x] `seen` in the review state and export; "Load a report"; queue `#/review/todo` (changed + new); "Mark the entries seen last time without a mark as correct"
- [x] `~/Downloads/ivrit-review-round-1-for-import.json`: her round-1 marks plus the 1043 entries that existed then (without Alphabet). After loading it: 11 correct · 131 to check again · queue 139 (131 changed + 8 new) · 901 seen without a mark.

## Verified from round 1 (2026-12-10)
- [x] Owner's decision: "Next" in round 1 counts as correct. 908 entries set `verified: true` (11 correct + 897 passed unchanged); 939 of 1082 verified. Left for round 2: 131 fixes, 4 changed without a mark (arukhat-tzohorayim, ha-kol-beyakhad, kama-ha-kol, kulam), 8 new.

## Review shows verified entries and new words (2026-12-10)
- [x] `verified: true` counts as checked in `#/review`; finished sections ticked; "Check what changed and what is new (N)" at the top. Her screen without any file: 939 correct · 143 to check (8 of 42 sections ticked). The round-1 file is now optional: it only brings back her old comments on the 131 fixes.

## Expected on her device after deploy
11 correct · 0 to fix · 131 to check again · 940 not checked (1082).

## Open: ask the teacher
- [ ] Empty comments: what is wrong in `nikud.kubutz` (בֻּ), `countries.austria`, `family.tinok`, `kitchen.kelim`?
- [ ] `tree.shaked` says "see my comment about זית", but `tree.zayit` has no mark (the comment was lost by a second press, fixed by C5). What was it?
- [ ] Hataf vowels: she wrote "omit"; they are now shown on alef with "only under alef, he, het, ayin". Keep or remove?
- [ ] `family.arus`, `family.dod`, `family.nekhed`, `family.yeled`, `animals.aryeh`: her comments only name the related word and its meaning (the card did not show it, C2). Nothing else to change?

## Next
- [x] Deployed 2026-12-10 (`b0138f2`). Next: she re-checks: "check again" entries, then each section with "Mark the remaining N correct", and exports.
- [ ] `node scripts/review-verify.mjs <new file>`, then with `--write` after the owner's go-ahead (verified: true).
- [x] E3 closed (pushed in `b0138f2`).
- [ ] Close E4 by taking the contents page off the full data load (section summary in `index.json`), test back to 200 KB, by 2027-03-10.

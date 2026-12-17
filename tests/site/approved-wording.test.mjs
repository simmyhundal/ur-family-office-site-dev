// Wording the Owner has approved stays as approved. A change fails here until the Owner says yes and approve-wording.mjs records it.
// Figures are ignored (shown as #), so fixing the maths never needs a new approval.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gather, PAGES } from "./wording.mjs";

const approved = JSON.parse(await readFile(new URL("approved-wording.json", import.meta.url), "utf8")), now = await gather();
const HOW = 'Changing approved words needs the Owner\'s yes. Then run: node tests/site/approve-wording.mjs --date YYYY-MM-DD --note "what was approved"';

test("every page with approved wording is still gathered, and each part found words", () => {
  assert.deepEqual(Object.keys(approved).sort(), Object.keys(PAGES).sort());
  for (const [page, parts] of Object.entries(now)) for (const [part, words] of Object.entries(parts)) assert.ok(words.length >= 5, `${page} ${part}: only ${words.length}`);
});

for (const page of Object.keys(PAGES)) test(`${page}: the words match what the Owner approved on ${approved[page]?.approved}`, () => {
  const changes = [];
  for (const part of ["page", "controls", "notes", "answers"]) {
    const was = new Set(approved[page][part]), is = new Set(now[page][part]);
    for (const s of is) if (!was.has(s)) changes.push(`new in ${part}: "${s}"`);
    for (const s of was) if (!is.has(s)) changes.push(`gone from ${part}: "${s}"`);
  }
  assert.deepEqual(changes, [], HOW);
});

// Records the wording the Owner has just approved. Run only after the Owner says yes to the new wording, in the pull request or the chat:
//   node tests/site/approve-wording.mjs --date YYYY-MM-DD --note "what was approved"
// The pull request then shows exactly which words changed, in tests/site/approved-wording.json.
import { writeFile, readFile } from "node:fs/promises";
import { gather } from "./wording.mjs";

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const date = arg("--date"), note = arg("--note");
if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !note) { console.error('Usage: node tests/site/approve-wording.mjs --date YYYY-MM-DD --note "what the Owner approved"'); process.exit(2); }
const file = new URL("approved-wording.json", import.meta.url);
const old = JSON.parse(await readFile(file, "utf8").catch(() => "{}")), now = await gather(), out = {};
for (const [page, words] of Object.entries(now)) out[page] = { approved: date, note, ...words };
for (const [page, v] of Object.entries(old)) if (!out[page]) out[page] = v;
await writeFile(file, JSON.stringify(out, null, 1) + "\n");
console.log(`Recorded the approved wording for ${Object.keys(now).join(", ")}.`);

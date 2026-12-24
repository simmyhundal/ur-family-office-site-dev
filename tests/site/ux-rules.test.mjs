// The Owner's repeated UX corrections, as checks. Each one was asked for more than once or would be easy to undo by accident.
// The list, with what still needs a person's eye, is in docs/ux-acceptance.md ("Rules from the Owner's corrections"). Add a rule there and a check here together.
// DEBT lists places that broke a rule before the rule existed. Fix them and delete the entry; never add one to get a change through.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";

const root = new URL("../../", import.meta.url), site = new URL("site/", root);
const DEBT = {
  units: ["try/: Start ($)", "try/: Add monthly ($)"],
  twice: ["Compare past performance. Own the future.", "Higher assumed returns are less certain.", "How the Sharpe ratio works", "How this is worked out", "Want to adjust other assumptions?", "Your money, converted or kept", "Thanks, you’re on the list",
    "A higher view of your money", "Mycorrhiza Partners LLC DBA Ur Family Office", "Prices: month-end adjusted closes, completed months only. Cash rate: 3-month Treasury bills from FRED.",
    ", on top of the paycheck from it", "Selling today would not cover the loan and tax."],
};

/** Every file under `dir` whose name passes `ok`, as paths relative to the repo. */
async function files(dir, ok) {
  const out = [];
  for (const e of await readdir(new URL(dir, root), { withFileTypes: true })) {
    if (e.isDirectory()) { if (!["plus-demo", "mothership-demo", "download", "node_modules"].includes(e.name)) out.push(...await files(dir + e.name + "/", ok)); }
    else if (ok(e.name)) out.push(dir + e.name);
  }
  return out;
}
const text = (rel) => readFile(new URL(rel, root), "utf8");
const noComments = (s) => s.replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const PAGES = await Promise.all((await files("site/", (n) => n === "index.html")).map(async (f) => ({ name: f.slice(5, -10), html: noComments(await text(f)) })));
const SCRIPTS = await Promise.all((await files("site/js/", (n) => n.endsWith(".mjs") && !n.startsWith("plus-ui-"))).map(async (f) => ({ name: f, src: noComments(await text(f)) })));
const PRODUCT = existsSync(new URL("frontend/plus/src/", root)) ? await Promise.all((await files("frontend/plus/src/", (n) => /\.tsx?$/.test(n))).map(async (f) => ({ name: f, src: noComments(await text(f)) }))) : [];
const ALL = [...PAGES.map((p) => ({ name: `site/${p.name}`, src: p.html })), ...SCRIPTS, ...PRODUCT];

test("the checks have something to read", () => { assert.ok(PAGES.length >= 10 && SCRIPTS.length >= 10); });

test("words: no filler, reassurance or shorthand the Owner has cut", () => {
  const CUT = [
    [/nothing leaves your (browser|mac|computer)/i, "reassurance nobody asked for; Privacy says it"],
    [/at the growth you set, not a forecast/i, "filler; the growth rate is already on the page"],
    [/\bStd\./, "write 0%, or 'standard deduction' in full"],
    [/["'>]Trad\.? IRA/, "write Traditional IRA"],
  ];
  const bad = ALL.flatMap(({ name, src }) => CUT.filter(([re]) => re.test(src)).map(([re, why]) => `${name}: ${src.match(re)[0]} (${why})`));
  assert.deepEqual(bad, []);
});

test("words: a page never names the channel it will be shared on (About's profile link aside)", () => {
  const bad = ALL.filter(({ name, src }) => !["site/about/", "site/js/config.mjs"].includes(name) && /linkedin/i.test(src)).map((f) => f.name);
  assert.deepEqual(bad, []);
});

const labels = (html) => [...html.matchAll(/<label(?![^>]*class="[^"]*(?:check|toggle))[^>]*>([\s\S]*?)<\/label>|<span class="lbl"[^>]*>((?:(?!<\/span>)[^<]|<(?!label|\/span))*)<\/span>/g)]
  .map((m) => words((m[1] ?? m[2] ?? "").replace(/<(select|textarea)[\s\S]*?<\/\1>/g, ""))).filter(Boolean);

test("fields: the unit sits in the box, not in the label", () => {
  const bad = PAGES.flatMap((p) => labels(p.html).filter((l) => /\((?:\$|%)[^)]*\)/.test(l)).map((l) => `${p.name}: ${l}`)).filter((x) => !DEBT.units.includes(x));
  assert.deepEqual(bad, []);
});

test("fields: a calculator's labels fit one line on a phone; the explanation goes behind an (i)", () => {
  const bad = PAGES.filter((p) => /class="rh-fields"|class="rh-form/.test(p.html)).flatMap((p) => labels(p.html.split('id="results"')[0]).map((l) => l.replace(/\$|%/g, "").trim()).filter((l) => l.length > 38).map((l) => `${p.name}: ${l}`));
  assert.deepEqual(bad, []);
});

test("fields: every number box brings up the number pad", () => {
  const bad = PAGES.flatMap((p) => [...p.html.matchAll(/<span class="(?:rh-money|affix)(?: [^"]*)?"[^>]*>[\s\S]*?(<input[^>]*>)/g)].filter((m) => !/inputmode="(numeric|decimal)"/.test(m[1])).map((m) => `${p.name}: ${m[1]}`));
  assert.deepEqual(bad, []);
});

test("controls: Tab follows the page (no positive tabindex)", () => {
  const bad = ALL.filter(({ src }) => /tabindex="?[1-9]|tabIndex[=:]\s*\{?[1-9]/.test(src)).map((f) => f.name);
  assert.deepEqual(bad, []);
});

test("controls: a button that can't work yet stays clickable and says why", () => {
  const buttons = PAGES.flatMap((p) => [...p.html.matchAll(/<button[^>]*>/g)].map((m) => [p, m[0]]));
  assert.deepEqual(buttons.filter(([, b]) => /\sdisabled(\s|=|>)/.test(b)).map(([p, b]) => `${p.name}: ${b}`), []);
  for (const [p, b] of buttons.filter(([, x]) => /aria-disabled="true"/.test(x))) {
    const id = (b.match(/aria-describedby="([^"]+)"/) || [])[1];
    assert.ok(id && p.html.includes(`id="${id}"`), `${p.name}: ${b} needs aria-describedby pointing at the reason`);
  }
});

test("controls: every section that opens has a title and an arrow", async () => {
  for (const p of PAGES) for (const m of p.html.matchAll(/<details[^>]*>\s*(<summary[^>]*>([\s\S]*?)<\/summary>)?/g)) assert.ok(m[1] && words(m[2]), `${p.name}: ${m[0].slice(0, 80)} needs a <summary> with words`);
  // A stylesheet that takes the browser's arrow away has to draw its own.
  const css = (await Promise.all((await files("site/", (n) => n.endsWith(".css"))).map(text))).map(noComments).join("\n");
  for (const m of css.matchAll(/([^{}]+)\{[^}]*list-style:\s*none[^}]*\}/g)) for (const sel of m[1].split(",").map((s) => s.trim()).filter((s) => /summary$/.test(s))) assert.ok(css.includes(`${sel}::after`), `${sel} hides the arrow and draws none`);
});

test("notes: every (i) uses the one shared note, and it floats over the page instead of pushing things down", async () => {
  const base = noComments(await text("site/style.css")).match(/\n\.rt-tip \{([^}]*)\}/)[1];
  assert.match(base, /position: absolute/); assert.match(base, /z-index/);
  for (const f of await files("site/", (n) => n.endsWith(".css"))) for (const m of noComments(await text(f)).matchAll(/([^{}]*\.rt-tip)\s*\{([^}]*)\}/g)) assert.doesNotMatch(m[2], /position:\s*(static|relative)/, `${f}: ${m[1].trim()} puts the note back in the page's flow`);
  const own = SCRIPTS.filter(({ name, src }) => name !== "site/js/util.mjs" && /class: ?"rt-(tip|info)"|role: ?"tooltip"/.test(src)).map((f) => f.name);
  assert.deepEqual(own, [], "make the note with infoTip from util.mjs");
});

test("reuse: a sentence the visitor reads is written in one place, across the website and the product screens", () => {
  const read = ALL.filter((f) => !/(whatif|hero)-chart\.mjs$/.test(f.name)).map(({ name, src }) => ({ name, src: src.replace(/\s+/g, " ") })), seen = new Map();  // build.mjs generates those two from the product
  for (const { name, src } of read) {
    const body = name.endsWith("/") ? (src.match(/<main[\s\S]*?<\/main>/) || [""])[0].split(/<[^>]+>/) : [...src.matchAll(/"([^"\n]+)"|'([^'\n]+)'|`([^`$]+)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]);
    for (const raw of body) {
      const s = raw.replace(/\s+/g, " ").trim();
      if ((s.match(/[A-Za-z']{2,}/g) || []).length < 5 || /[=;{}()]|class|--|^https?:/.test(s)) continue;
      if (!seen.has(s)) seen.set(s, new Set(read.filter((f) => f.src.includes(s)).map((f) => f.name)));
    }
  }
  assert.ok(seen.size > 100, `only ${seen.size} sentences read`);
  const twice = [...seen].filter(([s, where]) => where.size > 1 && !DEBT.twice.includes(s)).map(([s, where]) => `"${s}" in ${[...where].join(" and ")}: keep one and import it`);
  assert.deepEqual(twice, []);
});

test("notes: the app's notes are its one shared pop-up, and it floats too", async () => {
  if (!PRODUCT.length) return;  // the public copy of the site has no app sources
  assert.match(noComments(await text("frontend/plus/src/ui/styles.css")).match(/\.pop\{([^}]*)\}/)[1], /position:(fixed|absolute)/);
  const own = PRODUCT.filter(({ name, src }) => name !== "frontend/plus/src/ui/definitions.tsx" && /role=["']tooltip|role:\s*["']tooltip/.test(src)).map((f) => f.name);
  assert.deepEqual(own, [], "explain a figure with Info or Term from ui/definitions.tsx");
});

test("fine print: one place for notes. A page has at most one notes section, called Fine print, and reassurance lives inside it", () => {
  const NOTES = /consideration|method|disclaimer|\bnotes?\b|how (this|it) works|assumptions used|more details/i, CALM = /nothing (is|gets) uploaded|made in your browser|stays on your (device|computer)/i;
  for (const p of PAGES) {
    const sections = [...p.html.matchAll(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => ({ title: words(m[1]), body: m[2] }));
    const fine = sections.filter((s) => /^fine print$/i.test(s.title));
    assert.ok(fine.length <= 1, `${p.name}: ${fine.length} Fine print sections`);
    assert.deepEqual(sections.filter((s) => NOTES.test(s.title)).map((s) => s.title), [], `${p.name}: fold these into Fine print`);
    if (fine.length) { const outside = words(p.html.replace(fine[0].body, "")); assert.doesNotMatch(outside, CALM, `${p.name}: say it once, in Fine print`); }
  }
  for (const { name, src } of SCRIPTS) assert.doesNotMatch(src.replace(/^.*\n/, ""), CALM, `${name}: say it once, in the page's Fine print`);
  for (const { name, src } of PRODUCT) for (const m of src.matchAll(/<Disclosure[^>]*title=["'{]`?([^"'`}]+)/g)) assert.doesNotMatch(m[1], NOTES, `${name}: "${m[1]}" belongs in the Fine print`);
});

// One entry per page that asks first and answers after. A new calculator adds itself here.
const CALCULATORS = [{ page: "roth/", form: "roth-form", go: "go", results: "results", verdict: "keep-h" }, { page: "property/", form: "form", go: "go", results: "results", verdict: "verdict" }];
test("calculators: the question is the title, the inputs come first, and the verdict leads a hidden answer", () => {
  for (const c of CALCULATORS) {
    const { html } = PAGES.find((p) => p.name === c.page), at = (id) => { const i = html.indexOf(`id="${id}"`); assert.ok(i > 0, `${c.page}: no #${id}`); return i; };
    assert.match(words(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]), /\?$/, `${c.page}: the title asks the question the verdict answers`);
    assert.ok(at(c.form) < at(c.go) && at(c.go) < at(c.results), `${c.page}: inputs, then the button, then the answer`);
    assert.match(html, new RegExp(`id="${c.results}" hidden`), `${c.page}: no answer before the visitor asks`);
    const first = html.slice(at(c.results)).match(/<h2[^>]*id="([^"]+)"/)[1];
    assert.equal(first, c.verdict, `${c.page}: the verdict is the first heading in the answer`);
  }
});

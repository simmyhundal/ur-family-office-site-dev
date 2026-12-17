// The words a visitor can read on a page, gathered so the Owner's approved wording can be checked (approved-wording.test.mjs).
// Figures are replaced by # everywhere: a fix to the maths changes numbers, not wording. Only pages listed in PAGES are gathered.
import { readFile } from "node:fs/promises";
import * as M from "../../site/js/roth-model.mjs";
import * as W from "../../site/js/roth-wait.mjs";

const root = new URL("../../", import.meta.url);
const text = (rel) => readFile(new URL(rel, root), "utf8");
export const figures = (s) => s.replace(/\s+/g, " ").trim().replace(/\$?\d+(?:,\d{3})*(?:\.\d+)?(?:%|×|k|M)?/g, "#");
const uniq = (xs) => [...new Set(xs.map(figures).filter((s) => /[A-Za-z]/.test(s)))];

/** The text inside <main>, one entry per run of text between tags (attributes such as alt and aria-label included). */
async function pageText(page) {
  const html = (await text(`site/${page}index.html`)).replace(/<!--[\s\S]*?-->/g, "");
  const main = (html.match(/<main[\s\S]*?<\/main>/) || [""])[0].replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
  const attrs = [...main.matchAll(/\s(?:alt|aria-label|placeholder|title)="([^"]+)"/g)].map((m) => m[1]);
  return [...main.split(/<[^>]+>/), ...attrs];
}
/** Quoted words in the page's own script: button names, hints and labels. Key names and code are left out. */
async function scriptText(file) {
  const src = (await text(file)).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
  return [...src.matchAll(/"([^"\n]+)"|`([^`\n]+)`/g)].map((m) => m[1] ?? m[2])
    .filter((s) => /^[A-Z]/.test(s) && !/^(Enter|Escape|Tab|[A-Z][A-Za-z]*Event)$/.test(s) && !/[{}=;<>]|\$\{|\.mjs|^[A-Z_]+$/.test(s));
}

/** Every Roth answer the page can say, from invented cases that reach each kind of answer. */
function rothAnswers() {
  const out = [], base = { status: "single", gains: 0, state: 0, years: 20, growth: 0.06, withdrawRate: 0.22 };
  for (const q of [{ income: 100_000, lateIncome: 20_000, amount: 30_000, year: 2030 }, { income: 100_000, lateIncome: 20_000, amount: 200_000, year: 2030 },
    { income: 15_000, lateIncome: 100_000, amount: 123_000, year: 2027, status: "mfj" }, { income: 200_000, lateIncome: 150_000, amount: 30_000, year: 2027, withdrawRate: 0.12 },
    { income: 100_000, lateIncome: 100_000, amount: 300_000, year: 2027, askedLater: false }, { income: 0, lateIncome: 0, amount: 30_000, year: 2027 }]) {
    const c = W.allChoices({ ...base, ...q }), v = W.threeWayVerdict(c, 2046), share = W.threeWayShare(c, { status: "Single", income: q.income, year: 2046, hide: true, lateIncome: q.lateIncome });
    out.push(v.key + v.rest, W.threeWayVerdict(c, 2046, { hide: true }).key, W.splitNote(c), W.splitNote(c, { assumed: true }), W.laterLine(c), W.waitTitle(c, 50_000), W.waitTitle(c, null),
      share.head.key + share.head.rest, share.assumptions, ...share.facts.flatMap((f) => [f.label, f.sub]), ...W.legendFor(c).map((x) => x.label));
    if (c.plan) out.push(W.planTitle(c), W.planTax(c).key + W.planTax(c).rest, W.planNowLine(c), W.planLaterLine(c));
    const two = c.two, now = M.convert({ year: M.THIS_YEAR, status: base.status, ordinary: q.income, amount: q.amount }), p = M.headlineParts(now), vp = M.verdictParts(two, 2046);
    out.push(vp.key + vp.rest, M.breakEvenLine(two), p.key + p.rest, M.line(now), M.gainsLine(now), ...M.barLayout(now, M.barScale(now)).key.map((k) => k.label), ...M.legendFor?.(two) ?? []);
  }
  out.push(W.unsureLine(null), W.unsureLine(0), W.unsureLine(40_000));
  return out;
}

/** The pages whose wording the Owner has approved, and where their words come from. */
export const PAGES = {
  "roth/": async () => ({
    page: uniq(await pageText("roth/")),
    controls: uniq([...await scriptText("site/js/roth-ui.mjs")]),
    notes: uniq([...M.STATUSES.map((s) => s[1]), ...M.CHECKLIST, ...M.CONSIDER, ...W.WAIT_METHOD, ...W.WAIT_CONSIDER, M.DISCLAIMER, M.WITHDRAW_TIP, M.GAINS_TIP, M.BASIS_TIP, M.K401_TIP, M.STATE_TIP,
      M.YEARS_TIP, M.GROWTH_TIP, M.PAY_TIP, W.LOW_TIP, W.LATE_INCOME_TIP, ...["single", "mfj", "mfs", "hoh"].map(M.incomeTip), ...[0, 0.15, 0.2].map(M.savingsTip)]),
    answers: uniq(rothAnswers()),
  }),
};
export async function gather() { const out = {}; for (const [page, f] of Object.entries(PAGES)) out[page] = await f(); return out; }

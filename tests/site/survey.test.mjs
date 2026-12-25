// The unlisted survey page. Tests never post to the real endpoint: fetch is always a fake.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { buildSurveyPayload, validateSurvey, submitSurvey, surveyOutcome, wantsContact, APPS, OFTEN, SHARED, GOT, DEMO, FOLLOW_UPS, followUps } from "../../site/js/survey.mjs";

const site = new URL("../../site/", import.meta.url);
const html = await readFile(new URL("survey/index.html", site), "utf8");
const answers = { need: " Taxes ", how: "A spreadsheet, a day", apps: ["ChatGPT", "Claude", "Nonsense"], often: "Weekly", shared: "No", held: "Privacy", used: "hidden", got: "Yes", next: "hidden", demo: "Not now", name: "Sam Example", email: "sam@example.com" };
const fake = (calls, status = 200, json = { ok: true }) => async (url, init) => { calls.push({ url, init }); return { ok: status < 300, status, json: async () => json }; };

test("payload: marked as the survey; name and email only on a yes", () => {
  const no = buildSurveyPayload(answers);
  assert.equal(no.form, "survey-ai-first-2"); assert.equal(no.need, "Taxes"); assert.equal(no.apps, "Claude, ChatGPT");
  assert.ok(!("name" in no) && !("email" in no));
  const yes = buildSurveyPayload({ ...answers, demo: "Yes, contact me" });
  assert.equal(yes.name, "Sam Example"); assert.equal(yes.email, "sam@example.com");
  assert.equal(buildSurveyPayload({ need: "x".repeat(1200), how: "y".repeat(1200), shared: "No", held: "z".repeat(1200) }).held.length, 1000);
  assert.equal(buildSurveyPayload({ need: "x".repeat(1200) }).need.length, 1000);
});

test("question 4: each answer shows only its own follow-ups, and hidden ones send nothing", () => {
  assert.deepEqual(followUps("", ""), []); assert.deepEqual(followUps("No", "Yes"), ["held"]);
  assert.deepEqual(followUps("Yes", ""), ["used", "got"]); assert.deepEqual(followUps("Yes", "Yes"), ["used", "got", "next"]);
  assert.deepEqual(followUps("Yes", "Partly"), ["used", "got", "next", "blocked"]); assert.deepEqual(followUps("Yes", "No"), ["used", "got", "blocked"]);
  const p = buildSurveyPayload({ ...answers, shared: "Yes", got: "No", used: "Taxes", blocked: "Old files" });
  assert.equal(p.used, "Taxes"); assert.equal(p.got, "No"); assert.equal(p.blocked, "Old files"); assert.ok(!("held" in p) && !("next" in p));
  for (const k of FOLLOW_UPS) assert.match(html, new RegExp(`id="${k}-field" hidden`));
});

test("only the last question is required; name and email are required on a yes", () => {
  assert.deepEqual(Object.keys(validateSurvey(buildSurveyPayload({}))), ["demo"]);
  assert.deepEqual(validateSurvey(buildSurveyPayload({ demo: "Not now" })), {});
  assert.deepEqual(Object.keys(validateSurvey(buildSurveyPayload({ demo: "Yes, contact me" }))), ["name", "email"]);
  assert.deepEqual(Object.keys(validateSurvey(buildSurveyPayload({ demo: "Yes, contact me", name: "Sam", email: "sam@" }))), ["email"]);
  assert.deepEqual(validateSurvey(buildSurveyPayload({ demo: "Yes, contact me", name: "Sam", email: "sam@example.com" })), {});
  assert.deepEqual([...DEMO, ""].map(wantsContact), [true, false, false]);
});

test("post: JSON with the honeypot, to the given endpoint only; outcomes", async () => {
  const calls = [];
  assert.deepEqual(await submitSurvey(buildSurveyPayload(answers), "https://forms.invalid/f/s", fake(calls)), { sent: true });
  assert.equal(calls[0].url, "https://forms.invalid/f/s"); assert.equal(calls[0].init.method, "POST"); assert.equal(calls[0].init.headers.Accept, "application/json");
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(Object.keys(body).sort(), ["_gotcha", "apps", "demo", "email", "form", "held", "how", "need", "often", "shared"]);
  assert.equal(body.form, "survey-ai-first-2"); assert.equal(body._gotcha, "");
  assert.equal(body.email, "no-email@example.com", "the form service refuses an answer with no email");
  await submitSurvey({ ...answers, demo: "Yes, contact me" }, "https://forms.invalid/f/s", fake(calls)); assert.equal(JSON.parse(calls.pop().init.body).email, "sam@example.com");
  assert.equal((await submitSurvey(answers, "", fake(calls))).reason, "no-endpoint"); assert.equal(calls.length, 1, "no endpoint, nothing sent");
  assert.equal(surveyOutcome({ sent: true }).done, true);
  assert.match(surveyOutcome(await submitSurvey(answers, "https://forms.invalid/f/s", fake([], 422, { errors: [{}] }))).text, /try again/);
  assert.equal(surveyOutcome({ sent: false, reason: "no-endpoint" }).text, "Nothing was sent.");
});

test("page: the owner's wording, the choices the script sends, fieldsets with legends, limits", () => {
  for (const words of ["Using AI for your finances", "Could you take about three minutes to answer a few questions?",
    "When did you last need an answer about your finances, or a loved one's? What was it for?", "How did you get the answer? Which accounts or apps did you check, and roughly how long did it take?",
    "Which AI apps do you use on your computer?", "How often?", "Have you ever given an AI app a financial document or your balances?", "What held you back?", "What did you use it for?", "Did you get what you needed?", "What did you do next?", "What got in the way?",
    "Would you take 20 minutes in January to see a demo of <span data-product-name>UFO</span>, the personal wealth platform I'm building?", "Please don't include account numbers or balances. Your answers go to Formspree, our form service, and are only used to decide what to build.",
    ">Send</button>", "Thank you. That helps a lot."]) assert.ok(html.includes(words), words);
  const values = (name) => [...html.matchAll(new RegExp(`name="${name}" value="([^"]*)"`, "g"))].map((m) => m[1]);
  assert.deepEqual(values("apps"), APPS); assert.deepEqual(values("often"), OFTEN); assert.deepEqual(values("shared"), SHARED); assert.deepEqual(values("got"), GOT); assert.deepEqual(values("demo"), DEMO);
  assert.equal([...html.matchAll(/<fieldset[^>]*><legend>/g)].length, 5);
  assert.equal([...html.matchAll(/<textarea [^>]*maxlength="1000"/g)].length, 6);
  assert.equal([...html.matchAll(/ required>/g)].length, 2, "only question 5");
  assert.match(html, /<label id="name-field" hidden>/); assert.match(html, /<label id="email-field" hidden>/);
  assert.match(html, /<input id="f-gotcha" name="_gotcha" type="text" tabindex="-1"/);
});

test("unlisted: noindex, and no page, script, data or sitemap points at it", async () => {
  assert.match(html, /<meta name="robots" content="noindex">/);
  const walk = async (dir) => (await Promise.all((await readdir(new URL(dir, site), { withFileTypes: true })).map((e) =>
    e.isDirectory() ? (dir + e.name === "survey" ? [] : walk(`${dir}${e.name}/`)) : dir + e.name === "js/survey.mjs" ? [] : /\.(html|mjs|js|json|xml|txt)$/.test(e.name) ? [dir + e.name] : []))).flat();
  for (const f of await walk("")) assert.doesNotMatch(await readFile(new URL(f, site), "utf8"), /survey\/|survey\/index/, f);
  assert.doesNotMatch(html.match(/<header[\s\S]*<\/header>/)[0] + html.match(/<footer[\s\S]*<\/footer>/)[0], /survey/);
});

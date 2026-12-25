// The unlisted survey page. Tests never post to the real endpoint: fetch is always a fake.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { buildSurveyPayload, validateSurvey, submitSurvey, surveyOutcome, wantsContact, APPS, OFTEN, SHARED, TRY } from "../../site/js/survey.mjs";

const site = new URL("../../site/", import.meta.url);
const html = await readFile(new URL("survey/index.html", site), "utf8");
const answers = { need: " Taxes ", how: "A spreadsheet, a day", apps: ["ChatGPT", "Claude", "Nonsense"], often: "Weekly", shared: "No", detail: "Privacy", try: "Not now", name: "Sam Example", email: "sam@example.com" };
const fake = (calls, status = 200, json = { ok: true }) => async (url, init) => { calls.push({ url, init }); return { ok: status < 300, status, json: async () => json }; };

test("payload: marked as the survey; name and email only on a yes", () => {
  const no = buildSurveyPayload(answers);
  assert.equal(no.form, "survey-ai-first"); assert.equal(no.need, "Taxes"); assert.equal(no.apps, "Claude, ChatGPT");
  assert.ok(!("name" in no) && !("email" in no));
  const yes = buildSurveyPayload({ ...answers, try: "Yes, contact me" });
  assert.equal(yes.name, "Sam Example"); assert.equal(yes.email, "sam@example.com");
  assert.equal(buildSurveyPayload({ need: "x".repeat(1200), how: "y".repeat(1200), detail: "z".repeat(1200) }).detail.length, 1000);
  assert.equal(buildSurveyPayload({ need: "x".repeat(1200) }).need.length, 1000);
});

test("only the last question is required; name and email are required on a yes", () => {
  assert.deepEqual(Object.keys(validateSurvey(buildSurveyPayload({}))), ["try"]);
  assert.deepEqual(validateSurvey(buildSurveyPayload({ try: "Not now" })), {});
  assert.deepEqual(Object.keys(validateSurvey(buildSurveyPayload({ try: "Yes, contact me" }))), ["name", "email"]);
  assert.deepEqual(Object.keys(validateSurvey(buildSurveyPayload({ try: "Yes, contact me", name: "Sam", email: "sam@" }))), ["email"]);
  assert.deepEqual(validateSurvey(buildSurveyPayload({ try: "Yes, contact me", name: "Sam", email: "sam@example.com" })), {});
  assert.deepEqual([...TRY, ""].map(wantsContact), [true, false, false]);
});

test("post: JSON with the honeypot, to the given endpoint only; outcomes", async () => {
  const calls = [];
  assert.deepEqual(await submitSurvey(buildSurveyPayload(answers), "https://forms.invalid/f/s", fake(calls)), { sent: true });
  assert.equal(calls[0].url, "https://forms.invalid/f/s"); assert.equal(calls[0].init.method, "POST"); assert.equal(calls[0].init.headers.Accept, "application/json");
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(Object.keys(body).sort(), ["_gotcha", "apps", "detail", "form", "how", "need", "often", "shared", "try"]);
  assert.equal(body.form, "survey-ai-first"); assert.equal(body._gotcha, "");
  assert.equal((await submitSurvey(answers, "", fake(calls))).reason, "no-endpoint"); assert.equal(calls.length, 1, "no endpoint, nothing sent");
  assert.equal(surveyOutcome({ sent: true }).done, true);
  assert.match(surveyOutcome(await submitSurvey(answers, "https://forms.invalid/f/s", fake([], 422, { errors: [{}] }))).text, /try again/);
  assert.equal(surveyOutcome({ sent: false, reason: "no-endpoint" }).text, "Nothing was sent.");
});

test("page: the owner's wording, the choices the script sends, fieldsets with legends, limits", () => {
  for (const words of ["Five quick questions", "I'm building one place for families to see all their money. Takes two minutes.",
    "When did you last need one answer across all your family's accounts? What was it for?", "How did you get the answer, and roughly how long did it take?",
    "Which AI apps do you use on your computer?", "How often?", "Have you ever given an AI app a financial document or your balances?", "What did you use it for, or what held you back?",
    "Want to try this with your own records? It takes 45 minutes with me.", "Please don't include account numbers or balances. Your answers go to Formspree, our form service, and are only used to decide what to build.",
    ">Send</button>", "Thank you. That helps a lot."]) assert.ok(html.includes(words), words);
  const values = (name) => [...html.matchAll(new RegExp(`name="${name}" value="([^"]*)"`, "g"))].map((m) => m[1]);
  assert.deepEqual(values("apps"), APPS); assert.deepEqual(values("often"), OFTEN); assert.deepEqual(values("shared"), SHARED); assert.deepEqual(values("try"), TRY);
  assert.equal([...html.matchAll(/<fieldset[^>]*><legend>/g)].length, 4);
  assert.equal([...html.matchAll(/<textarea [^>]*maxlength="1000"/g)].length, 3);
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

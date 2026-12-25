// Survey form logic (site/survey/, an unlisted page: noindex and linked from nowhere). Answers go to the same form
// service as sign-ups (site.json signup_endpoint), marked form: "survey-ai-first-2" (the second wording), with the honeypot _gotcha.
import { emailError, postForm, signupOutcome, MAX as SIGNUP_MAX } from "./signup.mjs";

export const FORM_ID = "survey-ai-first-2";
export const APPS = ["Claude", "ChatGPT", "Gemini", "Copilot", "Other", "None"];
export const OFTEN = ["Daily", "Weekly", "Less often", "Never"];
export const SHARED = ["Yes", "No"];
export const GOT = ["Yes", "Partly", "No"];
export const FOLLOW_UPS = ["held", "used", "got", "next", "blocked"];
export const DEMO = ["Yes, contact me", "Not now"];
export const MAX = { text: 1000, name: 120, email: SIGNUP_MAX.email };
export const wantsContact = (answer) => answer === DEMO[0];

/** Question 4's follow-ups for these answers; the others are hidden and send nothing. */
export function followUps(shared, got) {
  if (shared === "No") return ["held"];
  if (shared !== "Yes") return [];
  return ["used", "got", ...(got === "Yes" || got === "Partly" ? ["next"] : []), ...(got === "Partly" || got === "No" ? ["blocked"] : [])];
}

const text = (v, n) => String(v ?? "").trim().slice(0, n);
const one = (v, list) => (list.includes(v) ? v : "");

// The form service refuses an answer with no email (the shared form requires one), so a person who leaves none gets this.
export const NO_EMAIL = "no-email@example.com";

// name and email are in the payload only for someone who asks to be contacted.
export function buildSurveyPayload(f = {}) {
  const p = {
    form: FORM_ID,
    need: text(f.need, MAX.text),
    how: text(f.how, MAX.text),
    apps: APPS.filter((a) => [].concat(f.apps ?? []).includes(a)).join(", "),
    often: one(f.often, OFTEN),
    shared: one(f.shared, SHARED),
    demo: one(f.demo, DEMO),
  };
  for (const k of followUps(p.shared, f.got)) p[k] = k === "got" ? one(f.got, GOT) : text(f[k], MAX.text);
  if (wantsContact(p.demo)) { p.name = text(f.name, MAX.name); p.email = text(f.email, MAX.email); }
  return p;
}

// -> { field: message }. Only the last question is required, plus name and email on a yes.
export function validateSurvey(p) {
  const e = {};
  if (!DEMO.includes(p.demo)) e.demo = "Choose one.";
  if (wantsContact(p.demo)) {
    if (!p.name) e.name = "Enter your name.";
    if (emailError(p.email)) e.email = emailError(p.email);
  }
  return e;
}

export const submitSurvey = (payload, endpoint, fetchFn = globalThis.fetch, gotcha = "") =>
  postForm({ email: NO_EMAIL, ...buildSurveyPayload(payload), _gotcha: String(gotcha ?? "") }, endpoint, fetchFn);

export function surveyOutcome(r) {
  if (r && r.sent) return { done: true, text: "" };
  if (r && r.reason === "no-endpoint") return { done: false, text: "Nothing was sent." };
  return signupOutcome(r);
}

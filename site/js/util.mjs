// Small helpers shared by the pages. No network, no storage beyond sessionStorage for the loaded mix.
export const $ = (id) => document.getElementById(id);
export const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) (k === "class" ? (n.className = v) : n.setAttribute(k, v));
  for (const kid of kids) n.append(kid);
  return n;
};
const NS = "http://www.w3.org/2000/svg";
export const svg = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};
export const money = (x) => (x < 0 ? "-" : "") + "$" + Math.round(Math.abs(x)).toLocaleString("en-US");
export const pct = (x, d = 1) => (x == null || Number.isNaN(x) ? "n/a" : (x * 100).toFixed(d) + "%");
export const spct = (x, d = 1) => (x == null ? "n/a" : (x >= 0 ? "+" : "") + (x * 100).toFixed(d) + "%");
export const monthYear = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });

// Gentle fade-in on scroll. The CSS only hides .reveal when <html class="js"> is set and motion is allowed.
export function revealOnScroll() {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in globalThis) || matchMedia("(prefers-reduced-motion: reduce)").matches) { items.forEach((n) => n.classList.add("in")); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
  items.forEach((n) => io.observe(n));
}

// The mix a visitor loaded on the Try page, kept for this tab only so the lesson can run on it.
const KEY = "ufo-mix";
export const saveMix = (m) => { try { sessionStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode: fine */ } };
export const loadMix = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; } };

// Money typed by a person: "$1,250", "1250.50", " 12,000 " -> a number; blank or junk -> null.
export const parseMoney = (s) => { const t = String(s ?? "").replace(/[$,\s]/g, ""); return t === "" || !/^\d*\.?\d+$/.test(t) ? null : +t; };
// The same text with thousands separators, as typed (keeps a trailing "." or the decimals being typed).
export const groupDigits = (s) => {
  const t = String(s ?? "").replace(/[^\d.]/g, ""); const [i, ...d] = t.split(".");
  const int = i.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return d.length ? `${int || "0"}.${d.join("").slice(0, 2)}` : int;
};
// Where the caret goes after regrouping: just after the same number of digits and "." as were before it.
export const caretAfter = (text, kept) => {
  if (kept <= 0) return 0;
  let n = 0;
  for (let i = 0; i < text.length; i++) if (/[\d.]/.test(text[i]) && ++n === kept) return i + 1;
  return text.length;
};
// An <input> that shows thousands separators as you type (groupDigits) and keeps the caret where it was.
export function groupInput(input) {
  const pos = input.selectionStart ?? input.value.length;
  const kept = input.value.slice(0, pos).replace(/[^\d.]/g, "").length;
  const next = groupDigits(input.value);
  if (next === input.value) return;
  input.value = next;
  const at = caretAfter(next, kept);
  try { input.setSelectionRange(at, at); } catch { /* not a text field */ }
}


// (i): a real button, so it works by tap, keyboard and hover; the text is its accessible description. Shared by the retirement check and the Roth check.
export function infoTip(id, text) {
  const btn = el("button", { type: "button", class: "rt-info", "aria-describedby": `tip-${id}`, "aria-expanded": "false", "aria-label": "What is this?" }, "i");
  const tip = el("span", { class: "rt-tip", id: `tip-${id}`, role: "tooltip" }, text);
  btn.addEventListener("click", () => { const open = btn.getAttribute("aria-expanded") !== "true"; btn.setAttribute("aria-expanded", String(open)); tip.classList.toggle("open", open); });
  // the note floats over the page, so a tap anywhere else puts it away
  document.addEventListener("pointerdown", (e) => { if (tip.classList.contains("open") && e.target !== btn && !tip.contains(e.target)) { btn.setAttribute("aria-expanded", "false"); tip.classList.remove("open"); } });
  btn.addEventListener("keydown", (e) => { if (e.key === "Escape") { btn.setAttribute("aria-expanded", "false"); tip.classList.remove("open"); } });
  return [btn, tip];
}

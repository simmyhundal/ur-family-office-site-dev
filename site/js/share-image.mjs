// "Download conversion check": a 1080x1350 PNG of the current Roth answer, drawn in this page (canvas) and handed back as a blob. Nothing is uploaded.
// The line chart is the page's own `moneyLine` SVG, serialised with the dark theme's colours and drawn onto the canvas; the rest is canvas text.
import { moneyLine } from "./money-line.mjs";

export const SHARE_URL = "https://simmyhundal.github.io/ur-family-office-site/roth/";
export const SHARE_SIZE = { w: 1080, h: 1350 };
// The site's dark theme tokens (style.css, prefers-color-scheme: dark), fixed so the image looks the same whatever theme the visitor uses.
export const DARK = { bg: "#0a0b1c", surface: "#14162e", ink: "#f2f2fb", ink2: "#b0b2d0", line: "#262949", accent: "#a594ff", mix: "#a594ff", bench: "#fb9a5b", wait: "#4cc3e0", split: "#4ade9b" };
const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** The chart's rules, written out as a <style> inside the SVG, because an SVG drawn as an image cannot see the page's CSS (same rules as roth.css). */
const SVG_STYLE = `.ml-grid{stroke:${DARK.line};stroke-width:1}.ml-tick{fill:${DARK.ink2};font-size:12px}.ml-line{stroke-width:3;stroke-linejoin:round;stroke-linecap:round}
.ml-line.convert,.ml-dot.convert,.ml-step.convert{stroke:${DARK.mix}}.ml-dot.convert{fill:${DARK.mix}}.ml-line.keep,.ml-step.keep,.ml-dot.keep{stroke:${DARK.bench}}.ml-dot.keep{fill:${DARK.bench}}
.ml-step{stroke-width:2.5;stroke-dasharray:4 3}.ml-end{font-size:13px;font-weight:700}.ml-end.convert,.ml-steplab.convert{fill:${DARK.mix}}.ml-end.keep,.ml-steplab.keep{fill:${DARK.bench}}
.ml-ring{fill:${DARK.bg};stroke-width:2.5}.ml-ring.convert{stroke:${DARK.mix}}.ml-line.wait,.ml-dot.wait,.ml-ring.wait{stroke:${DARK.wait}}.ml-dot.wait,.ml-end.wait,.ml-steplab.wait{fill:${DARK.wait}}.ml-line.split,.ml-dot.split,.ml-ring.split{stroke:${DARK.split}}.ml-dot.split,.ml-end.split,.ml-steplab.split{fill:${DARK.split}}.ml-steplab{font-size:12px;font-weight:650;paint-order:stroke;stroke:${DARK.bg};stroke-width:4px}
text{font-family:${FONT}}`;

/** The chart as an SVG string with its styles inside: rendered by the page's own `moneyLine` into an off-screen box. */
export function chartSvg(spec, width = 560) {
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px`;
  document.body.append(host);
  try {
    moneyLine(host, spec);
    const root = host.querySelector("svg");
    const h = root.getAttribute("height"), w = width;
    root.removeAttribute("class"); root.setAttribute("xmlns", "http://www.w3.org/2000/svg"); root.setAttribute("width", String(w)); root.setAttribute("height", h);
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style"); style.textContent = SVG_STYLE; root.prepend(style);
    return { svg: new XMLSerializer().serializeToString(root), width: w, height: Number(h) };
  } finally { host.remove(); }
}

/** The site header's mark (site/img/logo.svg, same drawing), inlined so the export works offline and the canvas is never tainted by a file fetch. */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="ufo-bg" x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6d4dff"/><stop offset="1" stop-color="#2e1a9e"/></linearGradient><linearGradient id="ufo-beam" x1="32" y1="24" x2="32" y2="56" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#ufo-bg)"/><path d="M22 22h20l10 33H12z" fill="url(#ufo-beam)"/><rect x="16" y="43" width="8" height="12" rx="2" fill="#fff"/><rect x="28" y="36" width="8" height="19" rx="2" fill="#fff"/><rect x="40" y="28" width="8" height="27" rx="2" fill="#fff"/><path d="M23.5 17.5a8.5 8.5 0 0 1 17 0z" fill="#cfc4ff"/><ellipse cx="32" cy="19" rx="19" ry="5.5" fill="#fff"/></svg>`;
export const LOGO_SIZE = 56;
/** The wordmark as the site sets it: the initials heavy and in the accent colour, the rest light. */
export const WORDMARK = [["U", true], ["r ", false], ["F", true], ["amily ", false], ["O", true], ["ffice", false]];

const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("The chart could not be drawn.")); i.src = src; });

/** Fills `runs` ([{ text, key }]) into lines no wider than `max`; the words of a key run are marked so they can be underlined. */
export function wrapRuns(ctx, runs, max) {
  const words = runs.flatMap((r) => r.text.split(/\s+/).filter(Boolean).map((w) => ({ w, key: !!r.key })));
  const lines = []; let cur = [], width = 0; const space = ctx.measureText(" ").width;
  for (const t of words) {
    const w = ctx.measureText(t.w).width;
    if (cur.length && width + space + w > max) { lines.push(cur); cur = []; width = 0; }
    width += (cur.length ? space : 0) + w; cur.push({ ...t, width: w });
  }
  if (cur.length) lines.push(cur);
  return lines;
}

/** Draws the image: logo, wordmark and eyebrow, headline with its key-figure underline, the line chart, three facts, the break-even sentence, one assumptions line, footer. */
export async function drawShareImage(canvas, { text, spec, legend }) {
  const { w: W, h: H } = SHARE_SIZE, P = 72, ctx = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;
  if (document.fonts?.ready) await document.fonts.ready;
  ctx.fillStyle = DARK.bg; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  // soft glow, as the site's mesh
  const glow = ctx.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, 700); glow.addColorStop(0, "rgba(122,92,255,.32)"); glow.addColorStop(1, "rgba(122,92,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 700);
  // brand: the logo and wordmark top left, the eyebrow on the same row at the right
  const logo = await loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(LOGO_SVG)), ly0 = 62;
  ctx.drawImage(logo, P, ly0, LOGO_SIZE, LOGO_SIZE);
  let wx = P + LOGO_SIZE + 18; const wy = ly0 + LOGO_SIZE / 2 + 10;
  for (const [t, bold] of WORDMARK) { ctx.font = `${bold ? 820 : 420} 32px ${FONT}`; ctx.fillStyle = bold ? DARK.accent : DARK.ink; ctx.fillText(t, wx, wy); wx += ctx.measureText(t).width; }
  ctx.fillStyle = DARK.accent; ctx.font = `700 24px ${FONT}`; ctx.letterSpacing = "4px"; ctx.textAlign = "right"; ctx.fillText("ROTH CONVERSION CHECK", W - P + 4, wy); ctx.textAlign = "left"; ctx.letterSpacing = "0px";
  // headline
  ctx.font = `800 64px ${FONT}`;
  const lines = wrapRuns(ctx, [{ text: text.head.key, key: true }, { text: text.head.rest.trim() }], W - 2 * P), lh = 78; let y = 190;
  for (const line of lines) {
    let x = P;
    for (let i = 0; i < line.length; i++) {
      const t = line[i], word = t.w + (i < line.length - 1 ? " " : "");
      ctx.fillStyle = t.key ? DARK.ink : DARK.ink2; ctx.fillText(word, x, y);
      if (t.key) { ctx.fillStyle = DARK.accent; ctx.fillRect(x, y + 12, t.width + (i < line.length - 1 && line[i + 1].key ? ctx.measureText(" ").width : 0), 6); }
      x += ctx.measureText(word).width;
    }
    y += lh;
  }
  // chart
  const chart = await loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(chartSvg(spec).svg));
  const cw = W - 2 * P, ch = Math.round((cw / chart.width) * chart.height), cy = y - 30;
  ctx.drawImage(chart, P, cy, cw, ch);
  // legend, two items side by side
  let ly = cy + ch + 30, lx = P; ctx.font = `600 ${legend.length > 2 ? 22 : 26}px ${FONT}`;
  for (const item of legend) { ctx.fillStyle = item.color; ctx.fillRect(lx, ly - 20, 22, 22); ctx.fillStyle = DARK.ink2; ctx.fillText(item.label, lx + 32, ly); lx += 32 + ctx.measureText(item.label).width + (legend.length > 2 ? 26 : 40); }
  ly += 22;
  // three facts: the value, its label, and a small line under it when there is one
  const fy = ly + 14, colW = cw / 3, fh = text.facts.some((f) => f.sub) ? 164 : 132;
  ctx.fillStyle = DARK.surface; ctx.beginPath(); ctx.roundRect(P, fy, cw, fh, 24); ctx.fill();
  text.facts.forEach((f, i) => {
    const cx = P + colW * i + colW / 2; ctx.textAlign = "center";
    ctx.fillStyle = DARK.ink; ctx.font = `800 52px ${FONT}`; ctx.fillText(f.value, cx, fy + 70);
    ctx.fillStyle = DARK.ink2; ctx.font = `600 24px ${FONT}`; ctx.fillText(f.label, cx, fy + 106);
    if (f.sub) { ctx.font = `500 19px ${FONT}`; ctx.fillText(f.sub, cx, fy + 136); }
    if (i) { ctx.fillStyle = DARK.line; ctx.fillRect(P + colW * i, fy + 24, 2, fh - 48); }
  });
  ctx.textAlign = "left";
  // the break-even sentence, small, under the facts
  let ay = fy + fh + 36;
  if (text.breakEven) { ctx.font = `600 22px ${FONT}`; ctx.fillStyle = DARK.ink; ctx.fillText(text.breakEven, P, ay); ay += 40; }
  // assumptions
  ctx.font = `500 22px ${FONT}`; ctx.fillStyle = DARK.ink2;
  for (const line of wrapRuns(ctx, [{ text: text.assumptions }], cw)) { ctx.fillText(line.map((t) => t.w).join(" "), P, ay); ay += 30; }
  // footer
  ctx.fillStyle = DARK.line; ctx.fillRect(P, H - 118, cw, 2);
  ctx.fillStyle = DARK.ink; ctx.font = `600 26px ${FONT}`; ctx.fillText(SHARE_URL, P, H - 70);
  ctx.fillStyle = DARK.ink2; ctx.font = `500 24px ${FONT}`; ctx.fillText("Information, not tax advice.", P, H - 34);
  return { endY: ay };
}

/** Draws the image and returns it as a PNG blob. */
export async function shareImageBlob(input) {
  const canvas = document.createElement("canvas");
  await drawShareImage(canvas, input);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The image could not be made."))), "image/png"));
}

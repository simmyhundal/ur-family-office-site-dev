// A small two-line money chart in the site's own style (SVG, no library): x is years, y is dollars from $0. Used by the Roth page.
// lines: [{ cls, label, points: [{x, y}], end: { y, text } }]; `step` draws a dashed drop at the last x, from `fromY` to `toY`, on the line named in `from`.
// Colours come from the page's tokens (--mix purple, --bench orange); the step and every label are text too, so nothing rests on colour.
import { svg } from "./util.mjs";

const short = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, "")}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`);
const niceMax = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))), k = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((q) => q * p >= v); return k * p; };

export function moneyLine(host, { lines, step, xLabels, alt }) {
  host.replaceChildren();
  const W = Math.max(280, Math.round(host.clientWidth || 600)), H = W < 480 ? 250 : 280, m = { l: 44, r: W < 480 ? 74 : 92, t: 14, b: 26 };
  const xs = lines.flatMap((l) => l.points.map((p) => p.x)), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const top = Math.max(...lines.flatMap((l) => l.points.map((p) => p.y)), ...lines.map((l) => l.end.y)), ymax = niceMax(top * 1.04);
  const X = (x) => m.l + ((x - x0) / Math.max(1e-9, x1 - x0)) * (W - m.l - m.r), Y = (y) => H - m.b - (y / ymax) * (H - m.t - m.b);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H, class: "ml", "aria-hidden": "true", focusable: "false" });
  for (const f of [0, 0.5, 1]) {
    root.append(svg("line", { class: "ml-grid", x1: m.l, x2: W - m.r, y1: Y(ymax * f), y2: Y(ymax * f) }));
    const t = svg("text", { class: "ml-tick", x: m.l - 6, y: Y(ymax * f) + 4, "text-anchor": "end" }); t.textContent = f === 0 ? "$0" : short(ymax * f); root.append(t);
  }
  for (const [x, txt, anchor] of [[x0, xLabels[0], "start"], [x1, xLabels[1], "end"]]) { const t = svg("text", { class: "ml-tick", x: X(x), y: H - 6, "text-anchor": anchor }); t.textContent = txt; root.append(t); }
  for (const l of lines) root.append(svg("polyline", { class: `ml-line ${l.cls}`, fill: "none", points: l.points.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ") }));
  // the step: keep drops to its after-tax value in the last year
  const sx = X(x1), sy0 = Y(step.fromY), sy1 = Y(step.toY);
  root.append(svg("line", { class: `ml-step ${step.from}`, x1: sx, x2: sx, y1: sy0, y2: sy1 }));
  // end labels, nudged apart when the two end values sit close
  const ends = lines.map((l) => ({ l, y: Y(l.end.y) })).sort((a, b) => a.y - b.y);
  if (ends[1].y - ends[0].y < 34) { const mid = (ends[0].y + ends[1].y) / 2; ends[0].y = mid - 17; ends[1].y = mid + 17; }
  for (const e of ends) {
    root.append(svg("circle", { class: `ml-dot ${e.l.cls}`, cx: sx, cy: Y(e.l.end.y), r: 4 }));
    const t = svg("text", { class: `ml-end ${e.l.cls}`, x: sx + 8, y: e.y }), a = svg("tspan", { class: "ml-lab", x: sx + 8, dy: "-0.1em" }), b = svg("tspan", { class: "ml-val", x: sx + 8, dy: "1.25em" });
    a.textContent = e.l.label; b.textContent = e.l.end.text; t.append(a, b); root.append(t);
  }
  const st = svg("text", { class: "ml-steplab", x: sx - 8, y: Math.min(sy0, sy1) - 8, "text-anchor": "end" }); st.textContent = step.label; root.append(st);
  host.append(root);
  host.setAttribute("role", "img"); host.setAttribute("aria-label", alt);
}

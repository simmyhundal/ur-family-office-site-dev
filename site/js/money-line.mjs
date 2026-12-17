// A small money chart (two lines, or more) in the site's own style (SVG, no library): x is years, y is dollars from $0. Used by the Roth page.
// lines: [{ cls, points: [{x, y}], end: { y, text } }]; `step` draws a dashed drop at the last x, from `fromY` to `toY`, on the line named in `from`.
// `start` marks where the tax is paid at the first x: a dashed drop from `fromY` to `toY`, or (fromY null) a ring on the start point; its label goes under the lines.
// Colours come from the page's tokens (--mix purple, --bench orange); the step and every label are text too, so nothing rests on colour.
import { svg } from "./util.mjs";

const short = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, "")}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`);
const niceMax = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))), k = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((q) => q * p >= v); return k * p; };

export function moneyLine(host, { lines, step, start, turn, xLabels, alt, tickFmt }) {
  host.replaceChildren();
  const W = Math.max(280, Math.round(host.clientWidth || 600)), H = W < 480 ? 250 : 280, m = { l: 44, r: W < 480 ? 74 : 92, t: 14, b: 26 };
  const xs = lines.flatMap((l) => l.points.map((p) => p.x)), x0 = Math.min(...xs), x1 = Math.max(...xs);
  const top = Math.max(...lines.flatMap((l) => l.points.map((p) => p.y)), ...lines.map((l) => l.end.y)), ymax = niceMax(top * 1.04);
  const X = (x) => m.l + ((x - x0) / Math.max(1e-9, x1 - x0)) * (W - m.l - m.r), Y = (y) => H - m.b - (y / ymax) * (H - m.t - m.b);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H, class: "ml", "aria-hidden": "true", focusable: "false" });
  for (const f of [0, 0.5, 1]) {
    root.append(svg("line", { class: "ml-grid", x1: m.l, x2: W - m.r, y1: Y(ymax * f), y2: Y(ymax * f) }));
    const t = svg("text", { class: "ml-tick", x: m.l - 6, y: Y(ymax * f) + 4, "text-anchor": "end" }); t.textContent = tickFmt ? tickFmt(ymax * f) : f === 0 ? "$0" : short(ymax * f); root.append(t);
  }
  for (const [x, txt, anchor] of [[x0, xLabels[0], "start"], [x1, xLabels[1], "end"]]) { const t = svg("text", { class: "ml-tick", x: X(x), y: H - 6, "text-anchor": anchor }); t.textContent = txt; root.append(t); }
  for (const l of lines) root.append(svg("polyline", { class: `ml-line ${l.cls}`, fill: "none", points: l.points.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ") }));
  // the step: keep drops to its after-tax value in the last year
  const sx = X(x1), sy0 = Y(step.fromY), sy1 = Y(step.toY);
  root.append(svg("line", { class: `ml-step ${step.from}`, x1: sx, x2: sx, y1: sy0, y2: sy1 }));
  // the start mark: a drop when the tax comes out of the conversion, a ring when it comes out of savings; the label sits below the lines
  if (start) startMark();
  function startMark() {
  const sx0 = X(x0), tl = start.label.split(": ");
  if (start.fromY != null) root.append(svg("line", { class: `ml-step ${start.cls}`, x1: sx0, x2: sx0, y1: Y(start.fromY), y2: Y(start.toY) }));
  else root.append(svg("circle", { class: `ml-ring ${start.cls}`, cx: sx0, cy: Y(start.toY), r: 6 }));
  // below the lines; when they start too close to $0 for that to clear the axis labels, above them
  const below = Y(start.lowY) + 20, ly = below > H - m.b - 6 && start.highY != null ? above() : below;
  function above() {  // clear of the lines for the label's whole width (they rise to the right)
    const reach = sx0 + 8 + Math.max(...tl.map((t) => t.length)) * 7, tops = lines.flatMap((l) => l.points.filter((p) => X(p.x) <= reach).map((p) => Y(p.y)));
    return Math.min(...tops, Y(start.highY)) - 14;
  }
  const sl = svg("text", { class: `ml-steplab ${start.cls}`, x: sx0 + 8, y: ly });
  tl.forEach((part, n) => { const t = svg("tspan", { x: sx0 + 8, dy: n ? "1.25em" : "0" }); t.textContent = n ? part : (tl.length > 1 ? part + ":" : part); sl.append(t); });
  root.append(sl);
  }
  // `turn`: where a line starts part-way (tax paid in a later year): a ring and its label
  if (turn) {
    const tx = X(turn.x), right = tx > W * 0.55;
    root.append(svg("circle", { class: `ml-ring ${turn.cls}`, cx: tx, cy: Y(turn.y), r: 6 }));
    // early years: above every line, clear of the first label; later years: below, clear of the withdrawal label
    const half = Math.max(46, turn.label.length * 3.6), mid = Math.min(W - m.r - half, Math.max(m.l + half, tx)), reach = lines.flatMap((l) => l.points).filter((p) => X(p.x) >= mid - half - 14 && X(p.x) <= mid + half + 14).map((p) => Y(p.y));
    const t = svg("text", { class: `ml-steplab ${turn.cls}`, x: mid, y: right ? Math.min(Math.max(Y(turn.y), ...reach) + 18, H - m.b - 8) : Math.min(Y(turn.y), ...reach) - 12, "text-anchor": "middle" }); t.textContent = turn.label; root.append(t);
  }
  // end values, in each line's colour, nudged apart when they sit close
  const ends = lines.map((l) => ({ l, y: Y(l.end.y) })).sort((a, b) => a.y - b.y);
  for (let pass = 0; pass < ends.length; pass++) for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 18) { const mid = (ends[i].y + ends[i - 1].y) / 2; ends[i - 1].y = mid - 9; ends[i].y = mid + 9; }
  for (const e of ends) {
    root.append(svg("circle", { class: `ml-dot ${e.l.cls}`, cx: sx, cy: Y(e.l.end.y), r: 4 }));
    const t = svg("text", { class: `ml-end ${e.l.cls}`, x: sx + 8, y: e.y + 4 }); t.textContent = e.l.end.text; root.append(t);
  }
  const st = svg("text", { class: `ml-steplab ${step.from}`, x: sx - 8, y: Math.min(sy0, sy1) - 8, "text-anchor": "end" }); st.textContent = step.label; root.append(st);
  host.append(root);
  host.setAttribute("role", "img"); host.setAttribute("aria-label", alt);
}

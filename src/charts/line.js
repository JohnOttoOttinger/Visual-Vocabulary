// Line — FT Change over time; the Storyteller's `trend` mode.
//
// One series (`value`): the Storyteller's trend. The line through the points on dotted gridlines,
// the area under it in cream, the insight's point in olive with its value in Depot and its note
// above it. Options: {"area": false} leaves the area out.
//
// Several series (spec "series": ["A", "B"], one column each per row): a line per series in the
// fixed series order, each named at its right-hand end rather than in a legend box, the insight
// series drawn in its colour and the rest faded.
import * as core from "../core.js";
import { mix } from "../theme.js";

const d3 = globalThis.d3;

function axes(g, rows, lo, hi, ticks, [x0, y0, x1, y1], ctx, { top, right }) {
  const { S, th, paint: P } = ctx, tp = S * 0.022;
  // Both axes' names, when the spec gives them as ["across", "up"]. axisNames has been here since
  // 19 Sep 2026 but only the two-measure charts ever called it, so a line chart could not say what
  // it was counting (Otto, 28 Sep 2026: "I don't see axis labels at all"). The room comes off the
  // plot before anything is placed, so adding a name never lands it on the tick numbers.
  const [across, up] = ctx.axes || [];
  const upRoom = core.axisRoom(up, ctx), acrossRoom = core.axisRoom(across, ctx);
  const labW = Math.max(...ticks.map((t) => core.measure(core.num(t, ctx, true), "arvo", tp).w));
  const px0 = x0 + upRoom + labW + S * 0.03, px1 = x1 - right, py0 = y0 + top,
    py1 = y1 - S * 0.07 - acrossRoom;
  const X = (i) => px0 + (px1 - px0) * (i / Math.max(1, rows.length - 1));
  const Y = (v) => py1 - (py1 - py0) * ((v - lo) / ((hi - lo) || 1));
  const grid = g.append("g").attr("id", "grid");
  for (const t of ticks) {
    core.dottedLine(grid, [px0, Y(t)], [px1, Y(t)], mix(th.roles.neutral, th.ground, 0.45), S);
    core.text(grid, core.num(t, ctx, true), { x: px0 - S * 0.02, y: Y(t), face: "arvo", px: tp, fill: th.body, align: "r", valign: "mid" });
  }
  // Thin the axis by WIDTH, not by count. It used to keep about seven labels whatever they said
  // and whatever room there was, then force the last one as well — so on a narrow box the last
  // two sat on top of each other ("Week 7" over "Week 8"). Measure the widest label, work out how
  // many steps apart they have to be to clear each other, and drop any that would still collide
  // with the last one, which is always kept (Otto, 28 Sep 2026).
  const labels = rows.map((r) => String(r.label ?? ""));
  const widest = Math.max(...labels.map((t) => core.measure(t, "arvo", tp).w), 1);
  const step = (px1 - px0) / Math.max(1, rows.length - 1);
  const every = Math.max(1, Math.ceil((widest + S * 0.020) / Math.max(1, step)));
  const last = rows.length - 1;
  const keep = new Set([last]);
  for (let i = 0; i <= last; i += every) keep.add(i);
  for (let i = 0; i <= last; i++) if (P.on(i)) keep.add(i);
  // anything too close to the last label loses, because the last one is the one that must show
  for (const i of [...keep]) {
    if (i === last) continue;
    if ((X(last) - X(i)) < (widest + S * 0.020) * 0.9) keep.delete(i);
  }
  const xl = g.append("g").attr("id", "axis-x");
  rows.forEach((r, i) => {
    if (keep.has(i))
      core.text(xl, r.label ?? "", { x: X(i), y: py1 + S * 0.030, face: "arvo", px: tp, fill: P.on(i) ? th.ink : th.body, align: "c", valign: "asc" });
  });
  // under the tick labels, not over them
  core.axisNames(g, [across, up], ctx, { x0, px0, px1, py0, py1, below: py1 + S * 0.030 + tp + S * 0.020 });
  return { X, Y, px0, px1, py0, py1 };
}

// A baseline the slide can insist on: "options": {"zero": true}. spanOf starts at zero only when
// the data sit in the bottom half of their range, so a count wobbling between 78 and 99 got an
// axis from 75 and read as a cliff. Otto, 4 Oct 2026: "makes the chart lie." Opt-in, so no chart
// drawn before this one moves.
const span = (vals, ctx) => core.spanOf(ctx.options && ctx.options.zero ? [0, ...vals] : vals);

// The chart that builds (the Storyteller's moving chart, 17 Nov 2026): options.grow, 0..1, is how far
// along the line has drawn, left to right, against the finished chart's axes. The part beyond it
// is not drawn; a point shows once the line has reached it, and the insight and the series names
// fade in as the line arrives. Without it, nothing changes.
function drawn(ctx) {
  const p = ctx.options && ctx.options.grow;
  return Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 1;
}
// the points of a line up to x = xp, the last one cut where the line crosses xp
function upTo(pts, xp) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (x <= xp + 0.01) { out.push([x, y]); continue; }
    if (i > 0) { const [ax, ay] = pts[i - 1], t = (xp - ax) / ((x - ax) || 1); out.push([xp, ay + (y - ay) * t]); }
    break;
  }
  return out;
}
const arrive = (xp, x, S) => Math.max(0, Math.min(1, (xp - (x - S * 0.06)) / (S * 0.06)));

function single(g, rows, box, ctx) {
  const { S, th, paint: P } = ctx;
  const vals = rows.map((r) => r.value);
  const [lo, hi, ticks] = span(vals, ctx);
  // The top reserve is for the insight callout — a value in Depot and, sometimes, a note under
  // it. It was a flat S * 0.16 whether or not there was a note to put there, so a chart whose
  // insight is a bare number held back a sixth of the frame for nothing. Measured on a 16:9
  // slide: 173px reserved, ~50px used, and the plot pushed that far from its own headline
  // (Otto, 28 Sep 2026). Reserve what the callout actually needs.
  const insIdx = P.ins ?? rows.length - 1;
  const hasNote = Boolean(rows[insIdx] && rows[insIdx].note);
  const { X, Y, px0, px1 } = axes(g, rows, lo, hi, ticks, box, ctx,
    { top: S * (hasNote ? 0.16 : 0.072), right: S * 0.02 });
  const all = vals.map((v, i) => [X(i), Y(v)]), p = drawn(ctx);
  const xp = px0 + (px1 - px0) * p, pts = p < 1 ? upTo(all, xp) : all;
  const marks = g.append("g").attr("id", "marks");
  if (ctx.options.area !== false && (p >= 1 || pts.length > 1))
    marks.append("path").attr("id", "area").attr("fill", mix(th.roles.muted, th.ground, 0.35))
      .attr("d", d3.line()([...pts, [pts[pts.length - 1][0], Y(lo)], [px0, Y(lo)]]) + "Z");
  if (p >= 1 || pts.length > 1) marks.append("path").attr("id", "line").attr("d", d3.line().curve(d3.curveLinear)(pts))
    .attr("fill", "none").attr("stroke", th.roles.neutral).attr("stroke-width", S * 0.006)
    .attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
  all.forEach(([x, y], i) => {
    if (P.on(i) || x > xp + 0.01) return;
    core.dot(core.rowGroup(marks, i, i, P), x, y, S * 0.010 * P.grow(i), th.ground, th.roles.neutral, S * 0.004);
  });
  if (P.ins === null || P.ins === undefined) return null;
  const i = P.ins, [x, y] = all[i], r = S * 0.020 * P.grow(i);
  const ins = core.rowGroup(g.append("g").attr("id", "insight"), i, i, P);
  if (p < 1) ins.attr("opacity", arrive(xp, x, S));
  core.dot(ins, x, y, r, P.mark(i), th.ground, S * 0.005);
  const note = rows[i].note || "", nw = S * 0.40, spx = S * 0.064, npx = S * 0.024;
  const vw = core.measure(core.num(vals[i], ctx), core.STAT_FACE, spx).w;
  const bw = Math.max(vw, note ? Math.min(nw, core.measure(note, "arvo", npx).w) : 0);
  const lx = Math.min(Math.max(x - bw / 2, box[0]), box[2] - bw);
  const top = y - r - S * 0.03 - spx * 0.72 - (note ? core.paraHeight(note, npx, nw, 2) + S * 0.012 : 0);
  const vb = core.stat(ins, core.num(vals[i], ctx), { x: lx + bw / 2, y: top, px: spx, fill: P.words(i) });
  const [bottom] = core.para(ins, note, { x: lx + bw / 2, y: vb[3] + S * 0.012 + npx * 0.4, px: npx, width: nw, fill: th.body, align: "c", maxLines: 2 });
  return core.union(vb, [lx, vb[3], lx + bw, bottom], [x - r, y - r, x + r, y + r]);
}

function several(g, rows, box, ctx) {
  const { S, th } = ctx, names = ctx.series;
  const cols = names.map((_, k) => th.series[k % th.series.length]);
  if (names.length > th.series.length) ctx.warn(`${names.length} series; past ${th.series.length} fold the rest into "Other" or use small multiples`);
  const all = rows.flatMap((r) => names.map((n) => r[n])).filter(core.isNum);
  const [lo, hi, ticks] = span(all, ctx);
  const lpx = S * 0.026;
  const right = Math.max(...names.map((n) => core.measure(n, "arvoBold", lpx).w)) + S * 0.03;
  const { X, Y, px0, px1 } = axes(g, rows, lo, hi, ticks, box, ctx, { top: S * 0.04, right });
  const p = drawn(ctx), xp = px0 + (px1 - px0) * p;
  // the insight is a series here: named by "insight": "<series name>", else the first
  const hot = names.indexOf(ctx.options.insightSeries ?? names[0]);
  const marks = g.append("g").attr("id", "marks"), ends = [];
  names.forEach((n, k) => {
    const sg = marks.append("g").attr("class", "series").attr("data-series", n).attr("data-order", k);
    const full = rows.map((r, i) => [X(i), Y(r[n])]).filter(([, y]) => Number.isFinite(y));
    const pts = p < 1 ? upTo(full, xp) : full;
    const c = cols[k];   // validated as a set; fading one would undo the check
    if (p >= 1 || pts.length > 1) sg.append("path").attr("d", d3.line()(pts)).attr("fill", "none").attr("stroke", c)
      .attr("stroke-width", S * (k === hot ? 0.008 : 0.005)).attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
    const [ex, ey] = full[full.length - 1];
    const eg = sg.append("g");
    if (p < 1) eg.attr("opacity", arrive(xp, ex, S));
    core.dot(eg, ex, ey, S * 0.009, c, th.ground, S * 0.003);
    ends.push({ n, k, x: ex, y: ey, c, sg: eg });
  });
  // direct labels at the line ends, nudged apart so they never overlap
  ends.sort((a, b) => a.y - b.y);
  const gap = lpx * 1.25;
  for (let j = 1; j < ends.length; j++) ends[j].y = Math.max(ends[j].y, ends[j - 1].y + gap);
  for (const e of ends)
    core.text(e.sg, e.n, { x: e.x + S * 0.02, y: e.y, face: "arvoBold", px: lpx, fill: e.k === hot ? th.ink : th.body, valign: "mid" });
  return null;
}

export default {
  id: "line",
  name: "Line",
  needs: (spec) => (spec.series ? ["label"] : ["value"]),
  insight: "last",
  draw(g, rows, box, ctx) {
    return ctx.series ? several(g, rows, box, ctx) : single(g, rows, box, ctx);
  },
};

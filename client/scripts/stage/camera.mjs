// The new flight's camera. Same frames, holds and conventions as the old file, but between the gate and the
// terrace it leaves the court beside the Cloud Bridge, at deck height over the gorge, and climbs to the terrace.
//
//   node scripts/stage/camera.mjs   ->  public/sect/stage/camera.json
import fs from "node:fs";

const src = JSON.parse(fs.readFileSync("public/sect/full/camera.json", "utf8"));
const old = src.frames;
// [frame, x, y, z, yaw (left is positive), pitch] between two points where the old path takes over again.
const KEYS = [
  [112, 4.6, 49.6, 33.0, 6.4, 1.8],
  [122, 4.0, 48.8, 18.5, 8.0, 0.4],
  [132, 0.4, 49.4, 2.5, 9.2, -1.4],
  [142, -8.5, 51.8, -14.0, 9.8, -3.6],
  [152, -21.0, 55.6, -31.5, 10.2, -5.8],
  [162, -36.0, 61.4, -49.5, 12.2, -7.4],
  [172, -51.0, 69.0, -68.0, 15.4, -8.2],
  [182, -63.0, 76.8, -87.5, 17.4, -8.6],
  [192, -70.3, 83.0, -106.5, 17.0, -9.0],
];
const FROM = 104;
const TO = 206;

const turnOf = (q) => {
  const [x, y, z, w] = q;
  const d = [-(2 * (x * z + w * y)), -(2 * (y * z - w * x)), -(1 - 2 * (x * x + y * y))];
  return [(Math.atan2(-d[0], -d[2]) * 180) / Math.PI, (Math.asin(d[1]) * 180) / Math.PI];
};
const quat = (yaw, pitch) => {
  const y = (yaw * Math.PI) / 360;
  const p = (pitch * Math.PI) / 360;
  return [Math.cos(y) * Math.sin(p), Math.sin(y) * Math.cos(p), -Math.sin(y) * Math.sin(p), Math.cos(y) * Math.cos(p)];
};
const row = (f) => [f, ...old[f - 1].p, ...turnOf(old[f - 1].q)];
// Two old points at each end hold the speed and the turn rate where the paths join.
const pts = [row(FROM - 8), row(FROM), ...KEYS, row(TO), row(TO + 8)];
// Natural cubic spline through the points, one per number.
function spline(xs, ys) {
  const n = xs.length;
  const a = new Array(n).fill(0);
  const u = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const s = (xs[i] - xs[i - 1]) / (xs[i + 1] - xs[i - 1]);
    const p = s * a[i - 1] + 2;
    a[i] = (s - 1) / p;
    const d = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) - (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]);
    u[i] = ((6 * d) / (xs[i + 1] - xs[i - 1]) - s * u[i - 1]) / p;
  }
  const y2 = new Array(n).fill(0);
  for (let i = n - 2; i >= 0; i--) y2[i] = a[i] * y2[i + 1] + u[i];
  return (x) => {
    let k = 0;
    while (k < n - 2 && x > xs[k + 1]) k++;
    const h = xs[k + 1] - xs[k];
    const A = (xs[k + 1] - x) / h;
    const B = (x - xs[k]) / h;
    return A * ys[k] + B * ys[k + 1] + (((A ** 3 - A) * y2[k] + (B ** 3 - B) * y2[k + 1]) * h * h) / 6;
  };
}
const curves = [1, 2, 3, 4, 5].map((c) => spline(pts.map((p) => p[0]), pts.map((p) => p[c])));
const smooth = (x) => x * x * (3 - 2 * x);
// Over the formation the film looks past it to the next mountain. The plaza is made to be seen from above, so the view
// tilts down on it as the flight passes over, and comes up again towards the abode. [frame, degrees on top of the film].
// Between the jade slips and the formation the film looks into empty sky, so there it keeps the mountains in view.
const TILT = [[1104, 0], [1112, -0.4], [1126, -4.2], [1142, -7.5], [1158, -6.8], [1176, -2.6], [1188, -0.4], [1196, 0], [1204, 0], [1212, -0.4], [1224, -3.2], [1240, -11], [1256, -20.5], [1268, -24], [1279, -22], [1294, -12.5], [1310, -4], [1322, -0.6], [1330, 0], [1338, 0]];
const tilt = spline(TILT.map((k) => k[0]), TILT.map((k) => k[1]));
const tilted = (q, f) => {
  if (f <= 1104 || f >= 1330) return q;
  const [s, c] = [Math.sin((tilt(f) * Math.PI) / 360), Math.cos((tilt(f) * Math.PI) / 360)];
  const [x, y, z, w] = q;
  return [x * c + w * s, y * c + z * s, z * c - y * s, w * c - x * s];
};
const joined = old.map((fr) => {
  const f = fr.f;
  if (f <= FROM - 6 || f >= TO + 6) return { ...fr, q: tilted(fr.q, f) };
  const [x, y, z, yaw, pitch] = curves.map((c) => c(f));
  // Ease from the old path into the new one and back over a dozen frames.
  const w = smooth(Math.min(1, (f - (FROM - 6)) / 12, (TO + 6 - f) / 12));
  const [oy, op] = turnOf(fr.q);
  const p = [x, y, z].map((v, i) => v * w + fr.p[i] * (1 - w));
  return { ...fr, p, q: quat(yaw * w + oy * (1 - w), pitch * w + op * (1 - w)) };
});
// The old film path turns with small jolts (up to 4.6 pixels in a frame, in 38 places), which are seen as a shake when
// the visitor scrolls slowly. So place and turn are averaged over their neighbours, by a bell curve this many frames wide.
const WIDTH = 5;
const bell = Array.from({ length: WIDTH * 6 + 1 }, (_, i) => Math.exp(-0.5 * ((i - WIDTH * 3) / WIDTH) ** 2));
const mixed = (list, i) => {
  // Past the ends the path is mirrored through its end point, so it neither slows down nor moves there.
  const n = list.length;
  const at = (k, c) => (k < 0 ? 2 * list[0][c] - list[-k][c] : k >= n ? 2 * list[n - 1][c] - list[2 * n - 2 - k][c] : list[k][c]);
  const total = bell.reduce((s, w) => s + w, 0);
  return list[i].map((_, c) => bell.reduce((s, w, k) => s + w * at(i + k - WIDTH * 3, c), 0) / total);
};
const turns = joined.map((fr) => [...fr.q]);
for (let i = 1; i < turns.length; i++) if (turns[i].reduce((s, v, k) => s + v * turns[i - 1][k], 0) < 0) turns[i] = turns[i].map((v) => -v);
const places = joined.map((fr) => fr.p);
const frames = joined.map((fr, i) => {
  const q = mixed(turns, i);
  const l = Math.hypot(...q);
  return { ...fr, p: mixed(places, i).map((v) => Number(v.toFixed(4))), q: q.map((v) => Number((v / l).toFixed(7))) };
});
{
  const look = frames.map((fr) => { const [x, y, z, w] = fr.q; return [-(2 * (x * z + w * y)), -(2 * (y * z - w * x)), -(1 - 2 * (x * x + y * y))]; });
  let jolt = 0;
  for (let i = 3; i < look.length; i++) jolt = Math.max(jolt, 2278 * Math.hypot(...[0, 1, 2].map((c) => look[i][c] - 3 * look[i - 1][c] + 3 * look[i - 2][c] - look[i - 3][c])));
  const moved = Math.max(...frames.map((fr, i) => Math.hypot(...fr.p.map((v, c) => v - joined[i].p[c]))));
  console.log(`strongest jolt in the turning ${jolt.toFixed(2)} pixels at 1440p; the smoothing moved the path by at most ${moved.toFixed(2)} m`);
}
let turn = 0;
let speed = 0;
for (let i = 80; i < 230; i++) {
  const [a, b] = [turnOf(frames[i].q), turnOf(frames[i + 1].q)];
  turn = Math.max(turn, Math.hypot(a[0] - b[0], a[1] - b[1]));
  speed = Math.max(speed, Math.hypot(...frames[i].p.map((v, k) => v - frames[i + 1].p[k])));
}
let oldTurn = 0;
for (let i = 80; i < 230; i++) oldTurn = Math.max(oldTurn, Math.hypot(...turnOf(old[i].q).map((v, k) => v - turnOf(old[i + 1].q)[k])));
fs.mkdirSync("public/sect/stage", { recursive: true });
fs.writeFileSync("public/sect/stage/camera.json", JSON.stringify({ ...src, frames, source: "scripts/stage/camera.mjs over " + src.source }));
console.log(`fastest turn ${turn.toFixed(2)} degrees a frame (old path ${oldTurn.toFixed(2)}), fastest step ${speed.toFixed(2)} m`);
for (const f of [93, 104, 117, 125, 135, 144, 155, 165, 175, 185, 195, 205, 217]) console.log(f, frames[f - 1].p.map((v) => v.toFixed(1)).join(" "), turnOf(frames[f - 1].q).map((v) => v.toFixed(1)).join(" "));

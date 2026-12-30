// Each level is a closed spline; everything on it is addressed as (s = distance index, lat = sideways offset).
function makeTrack(D) {
  const C = D.C;
  const K = 1.15, n = C.length, STEP = 2;
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const ev = u => { const i = Math.floor(u) % n, t = u - Math.floor(u), q = [C[(i + n - 1) % n], C[i], C[(i + 1) % n], C[(i + 2) % n]], e = t * t * (3 - 2 * t);
    return { x: cr(q[0][0], q[1][0], q[2][0], q[3][0], t) * K, z: cr(q[0][1], q[1][1], q[2][1], q[3][1], t) * K, y: cr(q[0][2], q[1][2], q[2][2], q[3][2], t), hw: lerp(q[1][3], q[2][3], e), sl: lerp(q[1][4], q[2][4], e), sr: lerp(q[1][5], q[2][5], e), u }; };
  const fine = []; let len = 0, prev = null;
  for (let i = 0; i <= n * 80; i++) { const p = ev((i / 80) % n); if (prev) len += Math.hypot(p.x - prev.x, p.z - prev.z); p.d = len; p.u = i / 80; fine.push(p); prev = p; }
  const N = Math.round(len / STEP), P = []; let j = 0;
  for (let i = 0; i < N; i++) { const d = i * len / N; while (fine[j + 1].d < d) j++; const a = fine[j], b = fine[j + 1], f = (d - a.d) / (b.d - a.d); const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], f); P.push(o); }
  const W = i => ((i % N) + N) % N;
  for (let i = 0; i < N; i++) { const a = P[W(i - 1)], b = P[W(i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), p = P[i]; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.rx = -p.tz; p.rz = p.tx; p.surf = D.surf; p.wall = D.wall; }
  const iu = u => { let b = 0; while (b < N - 1 && P[b].u < u) b++; return b; };
  const range = (a, b, f) => { for (let i = iu(a); i !== iu(b); i = W(i + 1)) f(P[i], i); };
  // ramps: rise over `l` samples to height h, then drop. `gap` samples of missing road follow the first one.
  const gaps = [], kicks = [], hoops = [];
  const ramp = (u, l, h, gap = 0, surf) => { const e = iu(u); for (let i = 0; i <= l; i++) P[W(e - l + i)].y += h * Math.pow(i / l, 1.4); for (let i = 0; i < gap; i++) P[W(e + i)].gap = 1; if (gap) gaps.push({ s: e, n: gap }); if (surf) for (let i = 1; i <= l; i++) P[W(e - i)].surf = surf; return e; };
  // a kicker is a ramp that only takes up part of the road
  const kick = (u, lat, w, l, h) => kicks.push({ s: iu(u), lat, w, l, h });
  const at = s => { const i = Math.floor(s), f = s - i, a = P[W(i)], b = P[W(i + 1)]; return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f), y: lerp(a.y, b.y, f), tx: lerp(a.tx, b.tx, f), tz: lerp(a.tz, b.tz, f), rx: lerp(a.rx, b.rx, f), rz: lerp(a.rz, b.rz, f), hw: lerp(a.hw, b.hw, f), sl: lerp(a.sl, b.sl, f), sr: lerp(a.sr, b.sr, f), gap: a.gap, s: ((s % N) + N) % N }; };
  const project = (x, z, hint) => { let b = 1e9, bi = 0; const go = i => { const p = P[W(i)], d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < b) { b = d; bi = W(i); } };
    if (hint == null) for (let i = 0; i < N; i++) go(i); else for (let i = -10; i <= 10; i++) go(Math.floor(hint) + i);
    let s = bi; for (let k = 0; k < 3; k++) { const q = at(s); s += clamp(((x - q.x) * q.tx + (z - q.z) * q.tz) / STEP, -1, 1); } const q = at(s);
    return { s: ((s % N) + N) % N, lat: (x - q.x) * q.rx + (z - q.z) * q.rz, q }; };
  const kickAt = (s, lat) => { let y = 0; for (const k of kicks) { const d = ((s - k.s) % N + N) % N; if (d <= k.l) y = Math.max(y, k.h * Math.pow(d / k.l, 1.4) * clamp((k.w - Math.abs(lat - k.lat)) / .7, 0, 1)); } return y; };
  // islands split the road: lens-shaped, solid, w wide at their middle
  const isles = (D.isles || []).map(([u, c, w, n]) => ({ s: iu(u), c, w, n })), isleW = (i, d) => d <= 0 || d >= i.n ? 0 : i.w * smooth(0, 7, Math.min(d, i.n - d));
  const isleAt = s => isles.find(i => ((s - i.s) % N + N) % N < i.n);
  const push = (s, lat, m) => { const i = isleAt(s); if (!i) return lat; let w = isleW(i, ((s - i.s) % N + N) % N); w += m * Math.min(1, w / 1.2); const d = lat - i.c; return Math.abs(d) < w ? i.c + (d < 0 ? -w : w) : lat; };
  const wetAt = (s, lat) => wets.some(w => ((s - w.s) % N + N) % N < w.n && Math.abs(lat - w.lat) < w.w);
  const height = (q, lat) => q.gap ? O.waterY - 6 : q.y + Math.max(0, Math.abs(lat) - q.hw) * .07 + kickAt(q.s, lat);
  const pt = (s, lat, up = 0) => { const q = at(s); return [q.x + q.rx * lat, q.y + Math.max(0, Math.abs(lat) - q.hw) * .07 + up, q.z + q.rz * lat]; };

  const pads = D.pads.map(([u, lat]) => ({ s: iu(u), lat })), wets = (D.wet || []).map(([u, lat, w, n, own]) => ({ s: iu(u), lat, w, n, own })), bales = (D.bales || []).map(([u, A, v, ph]) => ({ s: iu(u), A, v, ph })), crates = [], clovers = [];
  for (const c of D.crates) { const [u, L] = Array.isArray(c) ? c : [c, [-6, -3, 0, 3, 6]]; for (const l of L) crates.push({ s: iu(u), lat: l, t: 0 }); }
  for (const [u, l, c, dl] of D.clovers) for (let i = 0; i < c; i++) clovers.push({ s: iu(u) + i * 3, lat: l + dl * i, t: 0 });
  // a hoop to fly through, and clovers along the flight path
  const flight = (s0, lat, y0, slope, ring, n) => { const y = d => y0 + slope * d - .5 * 30 * (d / 31) ** 2; hoops.push({ s: s0 + ring[0] / STEP, lat, y: y(ring[0]) + 1.2, r: ring[1] }); for (let i = 0; i < n; i++) { const d = 5 + i * 4.5; clovers.push({ s: s0 + d / STEP, lat, t: 0, y: y(d) + 1 }); } };
  const O = { D, P, N, STEP, W, at, project, height, pt, pads, wets, bales, crates, clovers, gaps, kicks, hoops, isles, isleW, isleAt, push, wetAt, kickAt, iu, range, len, waterY: 0, nearGap: (k, a, b) => gaps.some(g => ((k - g.s + a) % N + N) % N < g.n + b) };
  D.setup({ P, W, iu, range, ramp, kick }); if (D.wide) { const [u0, u1, h] = D.wide, a = iu(u0), n = iu(u1) - a; range(u0, u1, (p, i) => { const d = i - a; p.hw = lerp(p.hw, h, smooth(0, 11, Math.min(d, n - d))); }); } O.waterY = D.waterY ?? P[gaps[0].s].y - 9;
  if (D.hoops) { for (const g of gaps) flight(g.s, 0, P[W(g.s - 1)].y + .5, .3, [g.n * STEP * .55, 6.6], 4); for (const k of kicks) flight(k.s + k.l, k.lat, at(k.s + k.l).y + k.h, 1.4 * k.h / (k.l * STEP), [9, 4.4], 3); }
  return O;
}

// what grows on the islands: garden giants on one, a sandy playground on the other
function gardenIsles({ T, S, r }) {
  T.isles.forEach((is, n) => { const [x, y, z] = is.top(is.n / 2, 0);
    if (n === 0) { S.cyl(3.6, 4, 1.3, 12, 0xd8d2c4, [x, y + .6, z]); S.cyl(3.1, 3.1, .2, 12, 0x5fc4e4, [x, y + 1.25, z]); S.cyl(.7, 1, 3.4, 8, 0xd8d2c4, [x, y + 2, z]); S.cyl(2, 1, .8, 10, 0xe8e2d4, [x, y + 3.9, z]); S.cyl(1.7, 1.7, .16, 10, 0x5fc4e4, [x, y + 4.3, z]); for (let i = 0; i < 24; i++) { const a = i % 8 / 8 * TAU, u = (Math.floor(i / 8) + 1) / 3; S.ball(.2, i & 1 ? 0xffffff : 0x9fe4f4, [x + Math.cos(a) * u * 2.6, y + 5.4 + u * 1.6 - u * u * 4.4, z + Math.sin(a) * u * 2.6], [1, 1.3, 1], [5, 4]); } }
    else { S.cyl(1.3, 1.6, 4, 9, 0xfaf2e2, [x, y + 2, z]); S.ball(4.2, 0xe23a2e, [x, y + 4, z], [1, .62, 1], [12, 8]); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, u = i % 2 ? .55 : .82; S.ball(.62, 0xffffff, [x + Math.cos(a) * 4.1 * u, y + 4 + 2.6 * Math.sqrt(1 - u * u), z + Math.sin(a) * 4.1 * u], [1, .4, 1], [6, 4]); } }
    for (const d of [4.2, 6.4, is.n - 6.4, is.n - 4.2]) for (const q of [-1, 1]) { const w = T.isleW(is, d) - 1, [a, h, c] = is.top(d, q * w * .6), H = 2 + r() * 1.6, col = [0xffd21f, 0xff6a8a, 0xffffff, 0xb46cff][Math.floor(r() * 4)]; S.cyl(.12, .16, H, 5, 0x4ea53a, [a, h + H / 2, c]); for (let i = 0; i < 6; i++) S.ball(.42, col, [a + Math.cos(i / 6 * TAU) * .62, h + H, c + Math.sin(i / 6 * TAU) * .62], [1, .6, 1], [5, 4]); S.ball(.42, 0x7a4320, [a, h + H + .1, c], [1, .8, 1], [6, 4]); } });
}
function beachIsles({ T, S, b, r }) {
  T.isles.forEach((is, n) => { const [x, y, z] = is.top(is.n / 2, 0), c = 0xecc684, f = 0xf6d898;
    if (n === 0) { S.box(5.4, 2.6, 5.4, c, [x, y + 1.3, z], 0, [.9, .9]); for (const [q, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { S.cyl(.9, 1.1, 4.6, 8, c, [x + q * 2.5, y + 2.3, z + w * 2.5]); S.cone(1.2, 1.6, 8, f, [x + q * 2.5, y + 5.3, z + w * 2.5]); } S.cyl(1.4, 1.7, 7, 8, c, [x, y + 3.4, z]); S.cone(1.8, 2.2, 8, f, [x, y + 8, z]); S.cyl(.07, .07, 2.4, 4, 0xffffff, [x, y + 10, z]); S.box(1.5, .9, .08, 0xee483a, [x + .8, y + 10.7, z]); }
    else { for (let i = 0; i < 6; i++) S.add(new THREE.SphereGeometry(3, 3, 9, i / 6 * TAU, TAU / 6), i & 1 ? 0xffffff : [0xee483a, 0x2c6fe0, 0xffce28][i >> 1], [x, y + 2.7, z], [.5, 0, .4], [1, 1, 1], .2); }
    for (const d of [5, is.n - 5]) { const [a, h, e] = is.top(d, 0), s = .85; for (let i = 0; i < 5; i++) S.cyl(.34 - i * .03, .42 - i * .03, 1.5, 6, i & 1 ? 0xb07a48 : 0x9a6638, [a + i * i * .07, h + .7 + i * 1.4, e]); for (let i = 0; i < 7; i++) { const t = i / 7 * TAU, C = Math.cos(t), D = Math.sin(t), top = [a + 1.4, h + 7.2, e], at = (l, u, k) => [top[0] + C * l * s - D * k, top[1] + u, top[2] + D * l * s + C * k], g1 = [.3, .7, .26], g2 = [.4, .86, .32], O = [[0, 0], [0, 0], [0, 0], [0, 0]]; b("white2").quad(at(0, 0, .3), at(0, 0, -.3), at(2.2, .6, -.8), at(2.2, .6, .8), g1, g1, g2, g2, ...O); b("white2").quad(at(2.2, .6, .8), at(2.2, .6, -.8), at(4.4, -1.1, -.1), at(4.4, -1.1, .1), g2, g2, g1, g1, ...O); } } });
}

const LEVELS = [
  { name: "Clover Hollow", tag: "Garden paths and a hollow log", theme: "garden", surf: "dirt", wall: "hedge", ground: "grass", creek: true, bank: "dirt", log: [9.75, 10.85], grid: [-420, -470, 66, 56],
    fog: 0xbfe4ee, sky: [0x2f86d8, 0xbfe4ee, 0xffe9b8], tuft: [1, 1, 1], view: [-9, -4, 4.4, 14],
    // x, z, y, half road width, left shoulder, right shoulder
    C: [
    [0, 0, 0, 9, 3, 3], [80, 0, 0, 9, 3, 3], [150, -8, .5, 9, 4, 3], [207, -45, 3, 8, 15, 2.5], [217, -108, 7, 8, 18, 2.5], [172, -150, 10, 8, 8, 3],
    [105, -140, 10, 8, 2, 2], [48, -104, 8.5, 8, 5, 5], [-8, -100, 8, 8, 3, 8], [-42, -140, 8, 7.5, 2, 9], [-34, -200, 10, 7, .8, .8], [-88, -240, 10, 7, .8, .8],
    [-160, -218, 8, 8, 7, 3], [-194, -150, 5.5, 8, 5, 4], [-166, -88, 4, 8, 3, 12], [-190, -32, 2, 8, 10, 3], [-206, 12, 2.4, 8, 9, 3], [-194, 58, 3, 8, 14, 3], [-158, 94, 3.4, 8, 5, 3], [-110, 106, 3.4, 8, 3, 3], [-64, 106, 3.4, 8, 3, 3], [-41, 92, 3.2, 8, 10, 3], [-41, 66, 3, 8, 10, 3], [-64, 52, 2.6, 8, 3, 4], [-96, 52, 2, 8, 3, 4], [-130, 51, 1.6, 8, 3, 8], [-150, 39, 1.2, 8, 3, 9], [-150, 16, 0.9, 8, 3, 9], [-130, 4, .8, 8, 3, 5], [-75, 3, 0, 9, 3, 3]],
    pads: [[1.95, -3], [5.12, 0], [8.05, 2], [11.7, 0], [15.6, -2], [19.55, -10], [22.6, 0], [29.3, 3]], crates: [2.5, 7.3, 11.95, 14.6, 16.6, [18.85, [8, 11]], 23.3, 28.9],
    wide: [18.05, 20.05, 16.5], isles: [[18.38, -1.5, 5, 20], [19.18, 2, 5, 20]], // road widened between two points; islands: u, middle, half width, length
    clovers: [[.35, -4, 5, 0], [3.3, -9, 6, -1], [4.5, -3, 4, 0], [6.6, 3, 4, -1], [8.8, 3, 5, 0], [10.2, 0, 6, 0], [13.2, -2, 5, 1], [14.1, 9, 5, .5], [17.3, -14, 6, 0], [18.5, -10, 6, 0], [21.0, -12, 5, 0], [25.6, 12, 5, 0], [28.2, 3, 5, -1]],
    dress: gardenIsles,
    setup({ P, range, ramp }) {
      const N = P.length; range(28.7, 29.99, p => { p.surf = "slab"; p.wall = "picket"; }); P[N - 1].surf = "slab"; P[N - 1].wall = "picket"; range(0, 1.6, p => { p.surf = "slab"; p.wall = "picket"; });
      range(5.1, 6.9, p => { p.surf = "plank"; p.wall = "plank"; }); range(9.2, 11.4, p => p.wall = "plank"); range(12.6, 14, p => p.wall = "picket");
      ramp(5.62, 8, 2.8, 9); ramp(12.35, 6, 1.7); ramp(12.75, 6, 1.7); ramp(.75, 6, 1.5); ramp(24.0, 6, 1.7); ramp(24.6, 6, 1.7);
    } },
  { name: "Stunt Bay", tag: "Beach, broken pier and big ramps", theme: "beach", surf: "track", wall: "surf", ground: "sand", bank: "rock", grid: [-470, -400, 68, 60], waterY: 0, hoops: true,
    fog: 0xffdcb8, sky: [0x1f8fd0, 0xffdcb8, 0xff9f7a], tuft: [1.25, 1.02, .8], view: [222, -3.5, 5, 22],
    C: [[50, -80, 3, 9, 3, 3], [115, -78, 3, 9, 3, 4], [172, -52, 3, 8.5, 4, 9], [205, 3, 3.6, 8.5, 3, 5], [202, 68, 4.6, 8.5, 1, 1], [178, 130, 5, 8.5, 1, 1], [122, 162, 5, 8.5, 1, 1], [60, 154, 5, 8.5, 1, 1], [14, 116, 4.6, 8.5, 2, 2],
      [-38, 86, 3.4, 9, 6, 6], [-92, 104, 3, 9, 4, 12], [-152, 108, 3.6, 8.5, 3, 12], [-200, 68, 6, 8, 3, 7], [-214, 4, 10, 8, 3, 5], [-184, -56, 14, 8, 3, 6], [-204, -98, 15.5, 8.5, 9, 3], [-196, -142, 16, 8.5, 10, 3], [-162, -176, 16, 8.5, 5, 3], [-116, -188, 16, 8.5, 3, 3], [-74, -188, 16, 8.5, 3, 3], [-51, -175, 16, 8.5, 3, 11], [-51, -148, 16, 8.5, 3, 11], [-74, -134, 16, 8.5, 3, 3], [-102, -134, 16, 8.5, 3, 3], [-134, -134, 16, 8.5, 3, 8], [-155, -122, 16, 8.5, 3, 9], [-155, -98, 16, 8.5, 3, 9], [-134, -85, 16, 8.5, 3, 4], [-66, -86, 15.5, 8.5, 2, 2], [-8, -83, 4.5, 9, 3, 3]],
    pads: [[1.7, 4], [5.75, 0], [7.95, 0], [11.5, 4], [13.0, 0], [18.55, 10], [21.7, 0], [27.45, 0]], crates: [1.25, 4.6, 7.2, 10.05, 14.35, [17.85, [-10, -7]], 23.6, 29.5],
    wide: [17.05, 19.05, 16.5], isles: [[17.38, 1.5, 5, 20], [18.2, -2, 5, 20]],
    clovers: [[2.6, 9, 5, .4], [4.1, -3, 4, 0], [9.0, 4, 4, 0], [11.7, 11, 6, .3], [13.7, 3, 5, -1], [15.8, -13, 6, 0], [17.5, 10, 6, 0], [20.0, 13, 5, 0], [24.8, 13, 5, 0], [29.1, -4, 4, 0]],
    dress: beachIsles,
    setup({ P, range, ramp, kick }) {
      range(29.2, 29.99, p => p.surf = "plank"); P[P.length - 1].surf = "plank"; range(0, 1.15, p => p.surf = "plank");
      range(3.75, 8.3, p => { p.surf = "plank"; p.wall = "plank"; p.pier = 1; }); range(12.2, 28.9, p => { p.surf = "rock"; p.wall = "rock"; });
      ramp(6.35, 8, 3, 9, "ramp"); ramp(8.3, 8, 3, 8, "ramp"); ramp(28.05, 10, 4.2, 11, "ramp"); // broken pier, sandbar, cliff
      ramp(10.55, 6, 1.7); ramp(10.95, 6, 1.7); // dunes
      kick(.6, -3.5, 3.2, 5, 2.4); kick(2.3, 4, 3.2, 5, 2.4); kick(9.5, -4.5, 3, 5, 2.6); kick(9.5, 4.5, 3, 5, 2.6); kick(11.95, 0, 3.4, 5, 2.2); kick(14.7, 3, 3.2, 5, 2.4); kick(23.05, -4.2, 3, 5, 2.5); kick(23.05, 4.2, 3, 5, 2.5); kick(16.55, 0, 3.4, 5, 2.2);
    } },
  { name: "Greenhouse Glasshouse", tag: "Slippery sprinklers, a bench jump and a big pipe", theme: "greenhouse", surf: "tile", wall: "brick", ground: "soil", bank: "soil", log: [17.75, 19.1], tube: "pipe", rim: [.24, .5, .52], grid: [-462, -420, 66, 63], waterY: -3,
    fog: 0xd8f0dc, sky: [0x3f9fd8, 0xd8f0dc, 0xf6fbdc], tuft: [.8, 1.05, .75], view: [14, 5, 7, 24], house: [-212, 208, -162, 204], // x0, x1, z0, z1
    C: [[-40, -120, 0, 9, 3, 3], [40, -122, 0, 9, 3, 3], [112, -116, 0, 9, 3, 4], [158, -84, 0, 8.5, 8, 4], [166, -30, 0, 8.5, 10, 3], [140, 16, 1, 8.5, 8, 3], [90, 24, 3, 8, 3, 3], [50, -6, 5, 8, 3, 6], [10, -42, 7, 8, 6, 3],
      [-40, -42, 8, 8, 3, 3], [-70, -2, 8, 8, 3, 3], [-54, 48, 8, 8, 3, 3], [-2, 76, 8, 8, 3, 3], [62, 80, 8, 8, 3, 3], [124, 86, 4, 8, 3, 8], [158, 118, 1.5, 8, 3, 10], [136, 156, .5, 8, 3, 8], [76, 162, 0, 8, 3, 3],
      [8, 154, 0, 7.5, .8, .8], [-56, 158, 0, 7.5, .8, .8], [-118, 142, 0, 8.5, 6, 6], [-154, 96, 1, 8.5, 3, 10], [-136, 44, 2, 8, 10, 3], [-162, -8, 2, 8, 3, 8], [-170, -66, 1, 8.5, 3, 10], [-138, -108, 0, 9, 3, 8]].map(([x, z, ...q]) => [x * .9, z * .9, ...q]),
    pads: [[1.7, -3], [6.6, 2], [11.75, 0], [17.4, 0], [19.4, 0], [25.4, -3]], crates: [2.2, 7.4, 13.0, 16.9, 21.8, 25.0],
    wet: [[3.35, 2, 4.2, 15], [8.3, -2, 3.8, 12], [15.2, 2, 4.2, 14], [20.6, -2, 4.4, 15], [23.3, 2, 4, 14]], // sprinklers: u, lat, half width, length
    clovers: [[.35, 4, 5, 0], [3.7, -11, 6, -.2], [6.2, -3, 4, 0], [9.4, 3, 5, -1], [14.6, 11, 5, .3], [18.1, 0, 6, 0], [21.2, 11, 5, .4], [22.2, -10, 5, .5], [24.2, 11, 5, -.4]],
    setup({ range, ramp, kick }) {
      range(7.9, 14.05, p => { p.surf = "plank"; p.wall = "plank"; p.pier = 1; }); range(17.5, 19.4, p => p.wall = "plank"); // potting bench, pipe
      for (const [a, b] of [[2.9, 6.1], [14.3, 17.3], [20.1, 24.9]]) range(a, b, p => p.surf = "dirt");
      ramp(12.3, 8, 2.8, 9, "ramp"); ramp(13.4, 8, 2.8, 8, "ramp"); ramp(22.45, 6, 1.7); ramp(22.85, 6, 1.7); kick(1.15, 4.5, 3, 5, 2.3); kick(24.6, 0, 3.4, 5, 2.4);
    } },
  { name: "Pumpkin Patch", tag: "Corn maze, rolling hay bales and a barn loft jump", theme: "pumpkin", surf: "dirt", wall: "picket", ground: "field", land: "field", bank: "dirt", grid: [-476, -500, 68, 58], waterY: -20,
    fog: 0x6e4668, sky: [0x10143a, 0x6e4668, 0xf0824a], glow: .75, mood: [.7, .58, .74], fogR: [90, 380], tuft: [1.3, .98, .55], clip: [0xe8c848, 0x9cb440, 0xf4e08c], weather: [90, [0xe2662a, 0xf0b030, 0xc23c24], 1.6, .34, 1.2], view: [-13, -3, 5.5, 14],
    C: [[0, 0, 0, 9, 3, 3], [72, 2, 0, 9, 3, 3], [140, -12, .5, 9, 7, 3], [178, -62, 2, 8, 17, 2.5], [160, -118, 3, 8, 17, 2.5], [102, -132, 3.5, 8, 12, 3], [52, -98, 4, 8, 3, 7], [0, -84, 4, 8, 2.5, 15], [-44, -114, 4, 8, 3, 17], [-44, -168, 4, 8, 12, 4],
      [-84, -204, 4.5, 8.5, 9, 3], [-142, -204, 4, 8.5, 5, 3], [-188, -166, 3, 8.5, 3, 3], [-194, -104, 1.5, 9, 3, 3], [-190, -46, 1.5, 9, 8, 3], [-160, 4, 1, 8.5, 12, 3], [-112, 24, .5, 8.5, 5, 5], [-58, 8, 0, 9, 3, 3]].map(([x, z, ...q]) => [x * 1.12, z * 1.12, ...q]),
    pads: [[1.3, 3], [5.6, -2], [9.6, 2], [12.05, 0], [16.6, -3]], crates: [2.1, 6.4, 10.15, 14.2, 17.2],
    bales: [[.75, 7, 1.15, 0], [5.0, 6.4, 1.3, 2], [10.7, 7, 1.25, 1], [11.45, 7, 1.25, 3.4], [15.5, 7, 1.4, .6]], // u, how far they roll, speed, phase
    clovers: [[.3, -4, 5, 0], [3.3, -13, 6, 0], [4.6, -10, 5, .5], [7.1, 12, 6, .4], [8.3, 13, 5, 0], [9.2, -10, 4, .5], [13.36, 0, 4, 0], [15.0, -11, 5, 0], [16.2, 3, 4, 0]],
    setup({ P, iu, W, range, ramp, kick }) {
      range(2.35, 9.45, p => { p.wall = "cornwall"; p.kind = "corn"; });
      const a = iu(12.2), e = iu(13.3), n = e - a, y0 = P[a].y; for (let i = a; i < e; i++) { const d = (i - a) / n; P[i].y = y0 + 5 * smooth(0, .5, d) + 1.3 * Math.pow(clamp((i - e + 5) / 4, 0, 1), 1.4); P[i].surf = "plank"; P[i].wall = "plank"; P[i].bare = 1; P[i].base = y0; } this.barn = [a, e, y0];
      ramp(6.75, 6, 1.7); ramp(9.95, 6, 1.6); ramp(14.75, 6, 1.7); kick(1.7, -4.5, 3, 5, 2.3); kick(16.9, 4, 3, 5, 2.3);
    } },
  { name: "Frosty Allotment", tag: "Snowdrifts, an ice tunnel and a frozen pond", theme: "frosty", surf: "snowpath", wall: "frost", cap: "snow", ground: "snow", land: "snow", bank: "ice", bankW: 13, creek: true, creekW: 2, grid: [-480, -420, 69, 65], waterY: -2.7, log: [5.45, 6.5], tube: "ice", rim: [.86, .95, 1], tubeTint: [1.15, 1.25, 1.35],
    fog: 0xdcecf8, sky: [0x5a9fe0, 0xdcecf8, 0xffe6ea], mood: [.95, .99, 1.07], fogR: [80, 380], tuft: [1, 1, 1], kind: "drift", clip: [0xffffff, 0xdceeff, 0xc4e0f8], dust: 0xf4faff, weather: [420, [0xffffff, 0xe8f4ff], 4.5, .22, .7], view: [-12, 3, 5, 14],
    C: [[0, -90, 0, 9, 3, 3], [-76, -88, 0, 9, 3, 3], [-142, -74, .5, 8.5, 9, 3], [-186, -30, 1.5, 8.5, 14, 3], [-190, 34, 2.5, 8.5, 5, 3], [-150, 84, 3, 8, .8, .8], [-92, 90, 4, 8, .8, .8], [-50, 48, 5, 8, 12, 3], [-4, 18, 5, 8, 3, 7], [44, 46, 5, 8, 3, 14],
      [62, 102, 4, 8, 5, 5], [110, 134, 3, 8, 10, 3], [164, 114, 1, 8.5, 12, 3], [188, 56, 0, 11, 1, 1], [190, -14, 0, 11, 1, 1], [168, -72, .3, 8.5, 9, 3], [118, -102, .6, 8.5, 5, 3], [58, -96, .2, 9, 3, 3]].map(([x, z, ...q]) => [x * 1.12, z * 1.12, ...q]),
    pads: [[1.2, -3], [5.2, 0], [9.9, 2], [13.35, 0], [16.4, 3]], crates: [2.1, 4.6, 8.3, 11.6, 15.0, 17.2],
    wet: [[12.75, 0, 40, 72, 1], [3.1, 2, 4.2, 13], [7.3, -2, 4.2, 12], [10.6, 2, 4, 13]], // the last flag marks the pond, which draws itself
    clovers: [[.4, 4, 5, 0], [2.8, -13, 6, .3], [5.6, 0, 6, 0], [7.0, -13, 5, .5], [9.0, 14, 5, -.4], [11.7, -13, 6, 0], [14.3, 6, 5, -2], [15.4, -12, 4, 1], [16.8, -3, 4, 0]],
    setup({ range, ramp, kick }) {
      range(12.75, 14.65, p => { p.surf = "ice"; p.wall = "snowbank"; p.ice = 1; }); range(5.2, 6.8, p => p.wall = "plank"); for (const [a, b] of [[16.6, 17.99], [0, 1.6]]) range(a, b, p => p.wall = "picket");
      ramp(13.75, 8, 2.6, 8, "ramp"); ramp(4.15, 6, 1.7); ramp(9.5, 6, 1.7); ramp(10.1, 6, 1.6); kick(.85, 4, 3, 5, 2.3); kick(16.05, 0, 3.4, 5, 2.3);
    } }];

// a hay bale rolls from side to side; everyone works out the same spot from the race clock
const baleLat = (b, t) => b.A * Math.sin(t * b.v + b.ph);
// round puddles or ice patches painted on the road
function puddle(T, B, w, tint, vs = .4) { for (let i = 0; i < w.n; i++) { const e = j => w.w * Math.pow(Math.sin(clamp((j + .35) / (w.n + .7), 0, 1) * Math.PI), .45) * (.93 + noise2(j * .8, w.s) * .14), Y = (j, l) => T.pt(w.s + j, w.lat + l, .06), a = e(i), c = e(i + 1), k = vs; B.quad(Y(i, -a), Y(i, a), Y(i + 1, c), Y(i + 1, -c), ...Array(4).fill(tint), [-a / 6, i * k], [a / 6, i * k], [c / 6, i * k + k], [-c / 6, i * k + k]); } }

// ---- world mesh -------------------------------------------------------------
function buildWorld(scene, T) {
  const D = T.D, { P, N, W } = T, r = rng(21), B = {}, b = k => B[k] || (B[k] = new GB());
  const g = (v, t = [1, 1, 1]) => [v * t[0], v * t[1], v * t[2]];
  const v3 = (p, lat, y) => [p.x + p.rx * lat, y, p.z + p.rz * lat];
  const strip = (mat, i, la, ya, lb, yb, ca, cb, ua, ub, vs) => { // la is left of lb, facing up/towards
    const p = P[i], q = P[W(i + 1)]; b(mat).quad(v3(p, la(p), ya(p)), v3(p, lb(p), yb(p)), v3(q, lb(q), yb(q)), v3(q, la(q), ya(q)), ca(i), cb(i), cb(i + 1), ca(i + 1), [ua(p), i * vs], [ub(p), i * vs], [ub(q), (i + 1) * vs], [ua(q), (i + 1) * vs]); };
  const shy = (p, l) => p.y + Math.max(0, Math.abs(l) - p.hw) * .07;
  const nz = (i, k) => .88 + noise2((i % N) * .13 + k * 7, k * 3.3) * .24;
  for (let i = 0; i < N; i++) {
    const p = P[i];
    if (p.gap) { // creek under the jump
      const cw = D.creekW || 9; if (D.creek) for (let k = -cw; k < cw; k++) strip("water", i, () => k * 9, () => T.waterY, () => k * 9 + 9, () => T.waterY, () => g(.95), () => g(.95), () => k * 1.2, () => k * 1.2 + 1.2, .25);
      continue;
    }
    const RD = 5;
    for (let k = 0; k < RD; k++) { const a = k / RD * 2 - 1, c = (k + 1) / RD * 2 - 1; strip(p.surf, i, q => a * q.hw, q => q.y, q => c * q.hw, q => q.y, j => g(nz(j, k) * (k === 0 ? .8 : 1)), j => g(nz(j, k + 1) * (k === RD - 1 ? .8 : 1)), q => a * q.hw / 6, q => c * q.hw / 6, .33); }
    for (const sd of [-1, 1]) {
      const lim = q => sd * (q.hw + (sd < 0 ? q.sl : q.sr)), ed = q => sd * q.hw, y = l => q => shy(q, l(q));
      const S = (mat, l1, y1, l2, y2, c1, c2, u1, u2, vs) => sd > 0 ? strip(mat, i, l1, y1, l2, y2, c1, c2, u1, u2, vs) : strip(mat, i, l2, y2, l1, y1, c2, c1, u2, u1, vs);
      // edging stones
      const st = i % 2 ? [.8, .77, .7] : [.62, .52, .46]; S("white", q => ed(q) - sd * .25, q => q.y + .02, q => ed(q) + sd * .35, q => q.y + .16, () => st, () => st, () => 0, () => 1, .5);
      const br = (Math.floor(i / 4) & 1) ? 1.1 : .9, c1 = j => g(br * nz(j, 9 + sd)), c2 = j => g(br * .82 * nz(j, 12 + sd)), mid = q => (ed(q) + lim(q)) / 2;
      const gm = p.pier ? "plank" : D.ground; S(gm, ed, y(ed), mid, y(mid), c1, c1, q => ed(q) / 5, q => mid(q) / 5, .4); S(gm, mid, y(mid), lim, y(lim), c1, c2, q => mid(q) / 5, q => lim(q) / 5, .4);
      const wall = p.wall, thick = wall === "hedge" || wall === "rock" || wall === "brick" || wall === "frost" || wall === "snowbank", wm = wall === "snowbank" ? "snow" : wall, H = wall === "hedge" || wall === "surf" || wall === "frost" ? 2.6 : wall === "cornwall" ? 4.8 : wall === "snowbank" ? 1.3 : wall === "picket" ? 2.2 : 2, out = q => lim(q) + sd * 2.2, far = q => lim(q) + sd * 13;
      const top = q => shy(q, lim(q)) + H, wv = wall === "hedge" ? .3 : wall === "picket" ? .4 : wall === "cornwall" ? .38 : .5;
      const V = (mat, l, y1, y2, c, d, flip) => { // vertical face towards the road
        const q = P[W(i + 1)], a = [v3(p, l(p), y1(p)), v3(q, l(q), y1(q)), v3(q, l(q), y2(q)), v3(p, l(p), y2(p))], ca = c(i), cb = c(i + 1), da = d(i), db = d(i + 1), u = [[i * wv, 0], [(i + 1) * wv, 0], [(i + 1) * wv, 1], [i * wv, 1]];
        (sd > 0) !== !!flip ? b(mat).quad(a[1], a[0], a[3], a[2], cb, ca, da, db, u[1], u[0], u[3], u[2]) : b(mat).quad(...a, ca, cb, db, da, ...u); };
      const lo = () => g(wall === "hedge" ? .62 : .85), hi = j => g(1.04 * nz(j, 15));
      V(wm, lim, y(lim), top, lo, hi); if (wall === "cornwall") V(wm, q => lim(q) + sd * 1.5, y(lim), q => top(q) + .3, lo, hi);
      if (thick) { S(D.cap || wm, lim, top, out, top, hi, hi, () => 0, () => .7, .3); V(wm, out, q => shy(q, lim(q)) - .6, top, lo, hi, true); }
      if (p.pier) { V("plank", q => lim(q) + sd * .1, q => q.y - 1.6, top, lo, hi, true); if (i % 7 === 0) b("white").cyl(.45, .5, 14, 6, 0x8a5a38, v3(p, lim(p) + sd * .3, p.y - 5.6)); continue; }
      if (!p.bare) S(D.ground, lim, q => shy(q, lim(q)) - .02, far, q => q.y - 2.4, c2, j => g(.8 * nz(j, 20)), q => lim(q) / 5, q => far(q) / 5, .4);
    }
  }
  // creek banks
  for (const [i, f] of T.gaps.flatMap(g => [[g.s, 1], [g.s + g.n, -1]])) { if (P[W(i - 2)].pier && P[W(i + 2)].pier || P[W(i)].pier) continue; const p = P[W(i)], bw = D.bankW || 30, a = v3(p, -bw, p.y - .1), c = v3(p, bw, p.y - .1), d = [c[0], T.waterY - 1, c[2]], e = [a[0], T.waterY - 1, a[2]]; const hi = g(.9), lo = g(.45), u = [[0, 1], [8, 1], [8, 0], [0, 0]]; f > 0 ? b(D.bank).quad(c, a, e, d, hi, hi, lo, lo, u[1], u[0], u[3], u[2]) : b(D.bank).quad(a, c, d, e, hi, hi, lo, lo, ...u); }
  // hollow log tunnel
  const [t0, t1] = D.log ? D.log.map(T.iu) : [-99, -99], SEG = 9;
  const TB = D.tube || "bark", rim = D.rim || [.95, .76, .5];
  const arch = (p, k, R) => { const a = Math.PI * k / SEG, L = p.hw + .8 + R; return v3(p, -Math.cos(a) * L, p.y - .5 + Math.sin(a) * (L + .4)); };
  for (let i = t0; i < t1; i++) for (let k = 0; k < SEG; k++) { const p = P[i], q = P[i + 1], e = Math.min(i - t0, t1 - i), d = lerp(1, D.tube ? .8 : .5, clamp(e / 9, 0, 1)), d2 = lerp(1, D.tube ? .8 : .5, clamp(Math.min(i + 1 - t0, t1 - i - 1) / 9, 0, 1)), ring = (i % 8 === 0) ? .7 : 1;
    const tt = D.tubeTint || [1, .9, .75], c = g(d * ring, tt), c2 = g(d2 * ring, tt), u = [[k * .5, i * .12], [k * .5, i * .12 + .12], [k * .5 + .5, i * .12 + .12], [k * .5 + .5, i * .12]];
    b(TB).quad(arch(p, k, 0), arch(q, k, 0), arch(q, k + 1, 0), arch(p, k + 1, 0), c, c2, c2, c, ...u);
    b(TB).quad(arch(p, k + 1, 1.3), arch(q, k + 1, 1.3), arch(q, k, 1.3), arch(p, k, 1.3), g(1.05), g(1.05), g(.95), g(.95), u[3], u[2], u[1], u[0]);
    if (i === t0) b("white").quad(arch(p, k, 1.3), arch(p, k, 0), arch(p, k + 1, 0), arch(p, k + 1, 1.3), ...Array(4).fill(rim), [0, 0], [0, 0], [0, 0], [0, 0]);
    if (i === t1 - 1) b("white").quad(arch(q, k, 0), arch(q, k, 1.3), arch(q, k + 1, 1.3), arch(q, k + 1, 0), ...Array(4).fill(rim), [0, 0], [0, 0], [0, 0], [0, 0]); }

  // ---- surrounding terrain
  const dist = (x, z) => { let m = 1e9, k = 0; for (let i = 0; i < N; i += 2) { const p = P[i], d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < m) { m = d; k = i; } } return [Math.sqrt(m), P[k], k]; };
  const beach = D.theme === "beach", glass = D.theme === "greenhouse", pond = glass && pondOf(T), frosty = D.theme === "frosty", lake = frosty && lakeOf(T), GS = 14, [X0, Z0, NX, NZ] = D.grid, hgt = [], hh = (x, z) => { const [d, p, k] = dist(x, z), cor = p.hw + Math.max(p.sl, p.sr) + 6; const e = Math.max(0, X0 + 110 - x, x - (X0 + NX * GS - 110), Z0 + 110 - z, z - (Z0 + NZ * GS - 110));
    if (beach) { const n = noise2(x * .02 + 9, z * .02 + 3), land = 2 + n * 9 + Math.max(0, -150 - z) * .16, sea = smooth(20, 85, z - 30 * noise2(x * .012, 4)) , base = lerp(land, -9, Math.max(sea, smooth(300, 400, Math.abs(x)) * smooth(-150, -40, z)));
      if (p.pier) return lerp(-9, base, smooth(46, 110, d)); if (T.nearGap(k, 5, 10) && d < 90) return lerp(-5, base, smooth(50, 90, d)); return lerp(p.y - 2.6, base, smooth(cor, cor + 42, d)); }
    if (glass) { const [a, c, e, f] = D.house, out = Math.max(a - x, x - c, e - z, z - f), n = noise2(x * .02 + 5, z * .02 + 5), base = lerp(lerp(-8, -1.4 + n * .5, smooth(.7, 1.15, pond.k(x, z))), 1 + n * 13, smooth(20, 130, out)); return p.pier || p.gap ? base : lerp(p.y - 2.6, base, smooth(cor, cor + 26, d)); }
    if (frosty) { const base = lerp(-6, 1 + noise2(x * .018 + 5, z * .018 + 5) * 13 + e * .28, smooth(.85, 1.35, lake.k(x, z))); return p.gap ? base : lerp(p.ice ? -3.6 : p.y - 2.6, base, smooth(cor, cor + 45, d)); }
    const hill = 2 + noise2(x * .018 + 5, z * .018 + 5) * 15 + e * .28; const gk = T.nearGap(k, 6, 12) && d < 95;
    return gk ? lerp(T.waterY - 3, hill, smooth(55, 95, d)) : lerp((p.base ?? p.y) - 2.6, hill, smooth(cor, cor + 55, d)); };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) hgt.push(hh(X0 + i * GS, Z0 + j * GS));
  const hv = (i, j) => [X0 + i * GS, hgt[j * (NX + 1) + i], Z0 + j * GS], hc = (i, j) => { const n1 = noise2(i * .35, j * .35), n2 = noise2(i * .9 + 4, j * .9); if (frosty) return g(.92 + n1 * .1 + n2 * .06); return [.82 + n1 * .3, .82 + n2 * .22, .7 + n1 * .2]; };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) b(beach && !(hgt[j * (NX + 1) + i] > 5.5 && Z0 + j * GS < -120) ? "sand" : glass && X0 + i * GS > D.house[0] - 14 && X0 + i * GS < D.house[1] && Z0 + j * GS > D.house[2] - 14 && Z0 + j * GS < D.house[3] ? "soil" : D.land || "grass").quad(hv(i, j + 1), hv(i + 1, j + 1), hv(i + 1, j), hv(i, j), hc(i, j + 1), hc(i + 1, j + 1), hc(i + 1, j), hc(i, j), [i * 2, j * 2 + 2], [i * 2 + 2, j * 2 + 2], [i * 2 + 2, j * 2], [i * 2, j * 2]);

  // ---- scenery
  const S = b("white"), free = (x, z, m) => { const [d, p, k] = dist(x, z); return d > p.hw + Math.max(p.sl, p.sr) + m && !(T.nearGap(k, 6, 12) && d < 75); };
  let extra = null; if (beach) extra = beachScenery({ T, D, b, S, hh, free, v3, r, g, scene }); else if (glass) extra = glassScenery({ T, D, b, S, hh, free, v3, r, g, scene, pond }); else if (D.theme === "pumpkin") extra = patchScenery({ T, D, b, S, hh, free, v3, r, g, scene }); else if (frosty) extra = frostScenery({ T, D, b, S, hh, free, v3, r, g, scene, lake }); else {
  const tree = (x, y, z, s) => { const c = [0x4fae3c, 0x6cc444, 0x3b9a4a][Math.floor(r() * 3)], a = r() * TAU; S.cyl(.5 * s, .9 * s, 5 * s, 6, 0x9a6238, [x, y + 2 * s, z]); S.add(new THREE.IcosahedronGeometry(3.4 * s, 1), c, [x, y + 6.4 * s, z], [0, a, 0], [1, .85, 1], .45); S.add(new THREE.IcosahedronGeometry(2.4 * s, 1), c, [x + Math.cos(a) * 2 * s, y + 8.2 * s, z + Math.sin(a) * 2 * s], [0, a, 0], [1, .85, 1], .3); };
  const flower = (x, y, z, s) => { const c = [0xffd21f, 0xff6a8a, 0xff8a1f, 0xffffff, 0xb46cff][Math.floor(r() * 5)], a = r() * TAU, h = 7 * s; S.cyl(.18 * s, .24 * s, h, 5, 0x4ea53a, [x, y + h / 2, z]); S.ball(.7 * s, 0x4ea53a, [x + Math.cos(a) * .8 * s, y + h * .4, z + Math.sin(a) * .8 * s], [1.2, .25, .7], [5, 4]);
    for (let i = 0; i < 8; i++) { const t = i / 8 * TAU; const lx = Math.cos(t) * 1.5 * s, ly = Math.sin(t) * 1.5 * s; S.ball(.75 * s, c, [x + Math.cos(a) * lx, y + h + ly, z - Math.sin(a) * lx], [.9, .9, .9], [5, 4]); }
    S.ball(1.05 * s, 0x7a4320, [x, y + h, z], [1, 1, 1], [7, 5]); };
  const pot = (x, y, z, s) => { S.cyl(2 * s, 1.4 * s, 3 * s, 9, 0xd2693c, [x, y + 1.5 * s, z]); S.cyl(2.3 * s, 2.3 * s, .7 * s, 9, 0xe27d4c, [x, y + 3 * s, z]); S.ball(2.1 * s, 0x52a83e, [x, y + 3.8 * s, z], [1, .8, 1]); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; S.ball(.5 * s, [0xff5d7e, 0xfff0a0, 0xffffff][i % 3], [x + Math.cos(a) * 1.5 * s, y + 4.7 * s, z + Math.sin(a) * 1.5 * s], [1, 1, 1], [5, 4]); } };
  const gnome = (x, y, z, s, yaw) => { const f = (l, u, w) => [x + Math.cos(yaw) * l * s + Math.sin(yaw) * w * s, y + u * s, z - Math.sin(yaw) * l * s + Math.cos(yaw) * w * s]; S.cyl(1.2 * s, 1.5 * s, 2.4 * s, 8, 0x2f6fd0, f(0, 1.4, 0)); S.ball(1.05 * s, 0xf3b88c, f(0, 3.1, 0)); S.ball(.95 * s, 0xfaf6ec, f(0, 2.4, .5), [1, 1.2, .8]); S.ball(.32 * s, 0xe8876a, f(0, 3.1, 1.05)); S.cone(1.15 * s, 2.8 * s, 8, 0xe23a2e, f(0, 5, 0)); for (const q of [-.4, .4]) S.ball(.17 * s, 0x1c1a22, f(q, 3.4, .92), [1, 1, 1], [5, 4]); };
  for (let i = 0; i < 260; i++) { const x = X0 + r() * NX * GS, z = Z0 + r() * NZ * GS, s = .8 + r() * 1.1; if (free(x, z, 9 + s * 4)) tree(x, hh(x, z) - .5, z, s); }
  for (let i = 0; i < N; i += 5) for (const sd of [-1, 1]) { const p = P[i]; if (p.gap || r() < .45 || (i > t0 - 8 && i < t1 + 8)) continue; const l = sd * (p.hw + (sd < 0 ? p.sl : p.sr) + 4 + r() * 5), [x, , z] = v3(p, l, 0); if (!free(x, z, 3)) continue; const y = p.y - 1.2, k = r(); k < .62 ? flower(x, y, z, .7 + r() * .7) : k < .85 ? pot(x, y, z, .7 + r() * .4) : gnome(x, y, z, .8 + r() * .5, Math.atan2(-l * p.rx, -l * p.rz)); }
  const gn = P[T.iu(3.8)]; { const [x, , z] = v3(gn, gn.hw + 13, 0); gnome(x, gn.y - 1, z, 4.2, Math.atan2(-gn.rx, -gn.rz)); }
  { // the house on the hill
    const x = 95, z = 75, y = hh(x, z) - 1.5, H = b("siding"), Rf = b("roof"); H.box(46, 20, 26, 0xffffff, [x, y + 10, z]); H.box(18, 16, 20, 0xffffff, [x - 28, y + 8, z - 3]);
    Rf.box(50, 11, 31, 0xffffff, [x, y + 25.4, z], [0, 0, 0], [.9, .02]); Rf.box(21, 9, 24, 0xffffff, [x - 28, y + 20.4, z - 3], [0, 0, 0], [.85, .02]); S.box(4, 12, 4, 0xb4553e, [x + 14, y + 31, z + 3]); S.box(5, 1, 5, 0xe8dcc8, [x + 14, y + 37, z + 3]);
    for (const [wx, wy, wz] of [[-14, 13, -13.1], [0, 13, -13.1], [14, 13, -13.1], [-14, 5, -13.1], [14, 5, -13.1], [-28, 8, -13.1]]) { S.box(6, 5.4, .4, 0xffffff, [x + wx, y + wy, z + wz]); S.box(5, 4.4, .5, 0x5fb4d8, [x + wx, y + wy, z + wz - .1]); S.box(.4, 4.4, .6, 0xffffff, [x + wx, y + wy, z + wz - .15]); }
    S.box(5, 8.4, .5, 0x2d8a6a, [x, y + 4.2, z - 13.2]); S.ball(.35, 0xffd21f, [x + 1.8, y + 4, z - 13.6], [1, 1, 1], [5, 4]); }
  { // water tower and a windmill as landmarks
    const [x, z] = [-95, -78], y = hh(x, z) - 1; S.cyl(5, 7.5, 24, 8, 0xf6efe0, [x, y + 12, z]); S.cone(6.4, 7, 8, 0xd2453a, [x, y + 27.5, z]); S.box(3, 5, 1, 0x7a4a2a, [x, y + 2.5, z + 7]); windmillPos.set(x, y + 22, z + 7);
    const X = 95, Z = -75, Y = hh(X, Z) - 1; for (const a of [0, 1, 2, 3]) S.cyl(.4, .5, 18, 5, 0x9a6238, [X + (a & 1 ? 4 : -4), Y + 9, Z + (a & 2 ? 4 : -4)]); S.cyl(7, 7, 10, 12, 0x58b0c4, [X, Y + 22, Z]); S.cone(7.6, 4, 12, 0xe8dcc8, [X, Y + 29, Z]); S.cyl(7.2, 7.2, .8, 12, 0xffffff, [X, Y + 21, Z]); }
  }
  // stunt kickers and hoops
  for (const k of T.kicks) { const w = g(1), n = 5, Y = (d, l) => T.pt(k.s + d, l, k.h * Math.pow(d / k.l, 1.4) + .05); for (let i = 0; i < n; i++) { const d = k.l * i / n, e = k.l * (i + 1) / n, L = k.lat - k.w + .5, R = k.lat + k.w - .5;
      b("ramp").quad(Y(d, L), Y(d, R), Y(e, R), Y(e, L), w, w, w, w, [0, d * .3], [1.5, d * .3], [1.5, e * .3], [0, e * .3]); for (const q of [L, R]) b("white2").quad(T.pt(k.s + d, q), T.pt(k.s + e, q), Y(e, q), Y(d, q), ...Array(4).fill([.2, .5, .75]), [0, 0], [0, 0], [0, 0], [0, 0]); }
    b("white2").quad(T.pt(k.s + k.l, k.lat - k.w + .5), T.pt(k.s + k.l, k.lat + k.w - .5), Y(k.l, k.lat + k.w - .5), Y(k.l, k.lat - k.w + .5), ...Array(4).fill([.14, .36, .6]), [0, 0], [0, 0], [0, 0], [0, 0]); }
  for (const h of T.hoops) { const q = T.at(h.s), n = 16, yaw = Math.atan2(q.tx, q.tz), cx = q.x + q.rx * h.lat, cz = q.z + q.rz * h.lat; for (let i = 0; i < n; i++) S.add(new THREE.TorusGeometry(h.r, .38, 5, 2, TAU / n), i & 1 ? 0xffffff : 0xff4a3a, [cx, h.y, cz], [0, yaw, i / n * TAU], [1, 1, 1], 0); }
  for (const { s, lat } of T.pads) for (let k = 0; k < 3; k++) { const a = T.pt(s + k, lat - 2, .07), c = T.pt(s + k, lat + 2, .07), d = T.pt(s + k + 1, lat + 2, .07), e = T.pt(s + k + 1, lat - 2, .07), w = g(1); b("pad").quad(a, c, d, e, w, w, w, w, [0, k * .5], [1, k * .5], [1, k * .5 + .5], [0, k * .5 + .5]); }
  { // start line and arch
    const a = T.pt(0, -9, .06), c = T.pt(0, 9, .06), d = T.pt(1.4, 9, .06), e = T.pt(1.4, -9, .06), w = g(1); b("checker").quad(a, c, d, e, w, w, w, w, [0, 0], [6, 0], [6, 1], [0, 1]);
    for (const sd of [-1, 1]) { const q = T.pt(1, sd * 11.4); S.cyl(.7, .9, 13, 8, 0xffffff, [q[0], q[1] + 6, q[2]]); for (let k = 0; k < 4; k++) S.cyl(.78, .8, 1.4, 8, 0xe23a2e, [q[0], q[1] + 1.8 + k * 3, q[2]]); S.ball(1.3, 0xffd21f, [q[0], q[1] + 13.2, q[2]]); }
    const l = T.pt(1, -11.4, 9), m = T.pt(1, 11.4, 9), hgtB = 3.2; for (const y of [0, hgtB + .8]) b("checker").quad([l[0], l[1] + y - .8, l[2]], [m[0], m[1] + y - .8, m[2]], [m[0], m[1] + y, m[2]], [l[0], l[1] + y, l[2]], w, w, w, w, [0, 0], [12, 0], [12, .5], [0, .5]);
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 36; const x = cv.getContext("2d"); x.fillStyle = "#e23a2e"; x.fillRect(0, 0, 256, 36); x.fillStyle = "#ffe14a"; x.font = "900 30px Impact, 'Arial Black', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("MOW DOWN", 128, 20, 230);
    const tx = new THREE.CanvasTexture(cv); tx.magFilter = THREE.NearestFilter; const bn = new THREE.Mesh(new THREE.PlaneGeometry(22.8, hgtB), makeMat(tx, { vc: false, lit: 0, side: 2 })); const q = T.at(1); bn.position.set(q.x, q.y + 9 + hgtB / 2, q.z); bn.rotation.y = Math.atan2(-q.tx, -q.tz); scene.add(bn); }
  // ---- islands in the road: a wall all round, planted on top
  for (const is of T.isles) { const wm = beach ? "rock" : "hedge", H = beach ? 2.4 : 1.7; for (let i = 0; i < is.n; i++) { const a = T.isleW(is, i), c = T.isleW(is, i + 1), pt = (d, l, y) => T.pt(is.s + d, is.c + l, y), lo = g(.66), hi = g(1.05), u = [[i * .3, 0], [i * .3 + .3, 0], [i * .3 + .3, 1], [i * .3, 1]];
      b(wm).quad(pt(i, a, -.1), pt(i + 1, c, -.1), pt(i + 1, c, H), pt(i, a, H), lo, lo, hi, hi, ...u); b(wm).quad(pt(i + 1, -c, -.1), pt(i, -a, -.1), pt(i, -a, H), pt(i + 1, -c, H), lo, lo, hi, hi, u[1], u[0], u[3], u[2]);
      b(D.ground).quad(pt(i, -a, H), pt(i, a, H), pt(i + 1, c, H), pt(i + 1, -c, H), hi, hi, hi, hi, [-a / 5, i * .4], [a / 5, i * .4], [c / 5, i * .4 + .4], [-c / 5, i * .4 + .4]); }
    is.top = (d, l) => T.pt(is.s + d, is.c + l, H); for (const e of [1.5, is.n - 1.5]) { const q = T.pt(is.s + e, is.c, 0); S.cyl(.2, .24, 3.4, 6, 0xffffff, [q[0], q[1] + 1.7, q[2]]); const yw = Math.atan2(P[W(is.s)].tx, P[W(is.s)].tz); for (const [o, col] of [[0, 0xffd21f], [.05, 0x1d2433]]) S.box(o ? .5 : 1.9, o ? 1.1 : 1.9, .16 + o * 2, col, [q[0], q[1] + 3.8, q[2]], [0, yw, o ? 0 : Math.PI / 4]); } }
  D.dress?.({ T, S, b, r, hh });
  for (const k in B) { const m = B[k].mesh(MAT[k]); m.matrixAutoUpdate = false; scene.add(m); }

  // windmill sails
  const sails = new GB(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; sails.box(2.6, 11, .3, 0xffffff, [Math.sin(a) * -6.5, Math.cos(a) * 6.5, 0], [0, 0, a]); sails.box(.4, 13, .5, 0x9a6238, [Math.sin(a) * -6, Math.cos(a) * 6, 0], [0, 0, a]); } sails.ball(.9, 0xd2453a, [0, 0, 0]);
  const sailM = sails.mesh(); sailM.position.copy(windmillPos); if (D.theme === "garden") scene.add(sailM);

  // sky
  const sg = new THREE.SphereGeometry(900, 24, 14), sc = [], [c1, c2, c3] = D.sky.map(h => new THREE.Color(h)), c = new THREE.Color();
  for (let i = 0; i < sg.attributes.position.count; i++) { const h = sg.attributes.position.getY(i) / 900; c.copy(c2).lerp(c1, smooth(.03, .55, h)); if (h < .16) c.lerp(c3, (D.glow ?? (beach ? .7 : .35)) * smooth(.16, .02, h)); sc.push(c.r, c.g, c.b); }
  sg.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3)); const sky = new THREE.Mesh(sg, MAT.sky); sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);
  const cl = new GB(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + r() * .3, h = 190 + r() * 190, D = 720, s = 24 + r() * 26; for (let k = 0; k < 4; k++) cl.add(new THREE.IcosahedronGeometry(s * (.6 + r() * .5), 1), 0xffffff, [Math.cos(a) * D + (k - 1.5) * s * 1.1 * -Math.sin(a), h + r() * 8, Math.sin(a) * D + (k - 1.5) * s * 1.1 * Math.cos(a)], [0, 0, 0], [1, .5, 1], .28); }
  const cm = makeMat(TX.white, { fog: .1, lit: .3 }); cm.depthWrite = false; const clouds = cl.mesh(cm); clouds.renderOrder = -1; clouds.frustumCulled = false; sky.add(clouds); if (D.skyThing) { sky.add(D.skyThing); }

  // ---- tall grass on the shoulders: mowable, cell by cell
  const cells = new Map(), list = [], cnt = { grass: 0, corn: 0, drift: 0 }; // three kinds of things to mow
  for (let i = 0; i < N; i++) { const p = P[i], kd = p.kind || D.kind || "grass"; if (p.gap || p.pier || p.ice || p.bare || (i > t0 - 3 && i < t1 + 3)) continue; for (const sd of [-1, 1]) { const w = sd < 0 ? p.sl : p.sr; for (let l = .9; l < w - .4; l += 1.5) { if (beach && noise2(i * .09, sd * 5 + 20) < .42) continue; const lat = sd * (p.hw + l + (r() - .5) * .9), q = T.pt(i + r(), lat, -.05), key = i * 64 + Math.floor(lat / 2) + 32; (cells.get(key) || cells.set(key, []).get(key)).push(list.length); list.push({ k: kd, i: cnt[kd]++, q, a: r() * TAU, s: .8 + r() * .5, c: .85 + r() * .3 }); } } }
  const tg = new GB(); for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) * .95, s = Math.sin(a) * .95, w = [1, 1, 1]; tg.quad([-c, 0, -s], [c, 0, s], [c, 1.25, s], [-c, 1.25, -s], w, w, w, w, [0, 0], [1, 0], [1, 1], [0, 1]); }
  const cgq = new GB(); for (const a of [.4, .4 + Math.PI / 2]) { const c = Math.cos(a) * 1.15, s = Math.sin(a) * 1.15, w = [1, 1, 1], d = [.7, .7, .7]; cgq.quad([-c, 0, -s], [c, 0, s], [c, 2.9, s], [-c, 2.9, -s], d, d, w, w, [0, 0], [1, 0], [1, 1], [0, 1]); }
  const dq = new GB(); dq.ball(1.05, 0xffffff, [0, .12, 0], [1.15, .8, 1.05], [7, 4]); const KIND = { grass: [tg, MAT.tuft], corn: [cgq, MAT.corn], drift: [dq, MAT.white] };
  const KM = {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), pv = new THREE.Vector3(), sv = new THREE.Vector3(), tgeo = tg.geo();
  for (const k in KIND) if (cnt[k]) { const m = KM[k] = new THREE.InstancedMesh(k === "grass" ? tgeo : KIND[k][0].geo(), KIND[k][1], cnt[k]); m.frustumCulled = false; scene.add(m); }
  const fresh = () => { for (const k in KM) KM[k].instanceMatrix.needsUpdate = true; };
  const put = (i, h) => { const t = list[i]; M.compose(pv.set(...t.q), Q.setFromAxisAngle(Y, t.a), sv.set(t.s, t.s * h, t.s)); KM[t.k].setMatrixAt(t.i, M); };
  list.forEach((t, i) => { put(i, 1); KM[t.k].setColorAt(t.i, t.k === "grass" ? new THREE.Color(t.c * D.tuft[0], t.c * D.tuft[1], t.c * D.tuft[2]) : t.k === "corn" ? new THREE.Color(t.c * 1.06, t.c * .98, t.c * .8) : new THREE.Color().setScalar(.88 + t.c * .12)); });
  const cut = new Set();
  const Grass = { cut,
    tall: (s, lat) => { const k = Math.floor(s) * 64 + Math.floor(lat / 2) + 32; return cells.has(k) && !cut.has(k); },
    mow(s, lat) { let n = 0; for (let l = -1; l <= 1; l++) { const k = Math.floor(s) * 64 + Math.floor((lat + l * .95) / 2) + 32; if (cells.has(k) && !cut.has(k)) { cut.add(k); for (const i of cells.get(k)) put(i, .16); n++; } } if (n) fresh(); return n; },
    reset() { if (!cut.size) return; for (const k of cut) for (const i of cells.get(k)) put(i, 1); cut.clear(); fresh(); } };

  // ---- rolling hay bales
  const bales = T.bales.map(b => { const G = new GB(), q = T.at(b.s); b.yaw = Math.atan2(q.tx, q.tz); G.cyl(BALE_R, BALE_R, 2.8, 12, 0xffffff, [0, 0, 0], [Math.PI / 2, 0, 0]); for (const z of [-.8, .8]) G.cyl(BALE_R + .04, BALE_R + .04, .16, 12, 0x9a6238, [0, 0, z], [Math.PI / 2, 0, 0]); const m = G.mesh(MAT.hay); scene.add(m); return m; });
  if (D.weather) scene.add(weather(...D.weather));

  // ---- crates and clovers
  const boxes = T.crates.map(c => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), MAT.crate); c.p = T.pt(c.s, c.lat, 1.35); m.position.set(...c.p); scene.add(m); c.m = m; return m; });
  const cg = new GB(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; cg.ball(.34, 0x52e052, [Math.cos(a) * .38, Math.sin(a) * .38, 0], [1, 1, .45], [6, 5]); } cg.box(.12, .6, .12, 0x2f9a3a, [.1, -.6, 0], [0, 0, .3]); const cgeo = cg.geo();
  T.clovers.forEach(c => { const m = new THREE.Mesh(cgeo, MAT.white); c.p = T.pt(c.s, c.lat, 1.0); if (c.y) c.p[1] = c.y; m.position.set(...c.p); scene.add(m); c.m = m; });
  return { Grass, sky, tuft: tgeo, bales: t => bales.forEach((m, i) => { const b = T.bales[i], l = baleLat(b, t), q = T.pt(b.s, l, BALE_R); m.position.set(...q); m.rotation.set(0, b.yaw, -l / BALE_R, "YXZ"); }), anim(t, dt) { extra?.(t); sailM.rotation.z = -t * .5; clouds.rotation.y = t * .004; T.crates.forEach((c, i) => { c.t = Math.max(0, c.t - dt); c.m.visible = !c.t; c.m.rotation.set(.12, t * 1.4 + i, 0); c.m.position.y = c.p[1] + Math.sin(t * 2.4 + i) * .15; }); T.clovers.forEach((c, i) => { c.t = Math.max(0, c.t - dt); c.m.visible = !c.t; c.m.rotation.y = t * 3 + i * .5; }); } };
}
const windmillPos = new THREE.Vector3();

function beachScenery({ T, D, b, S, hh, free, v3, r, g, scene }) {
  const { P, N } = T, [X0, Z0, NX, NZ] = D.grid, GS = 14;
  { // the sea: turquoise over the shallows, deeper further out
    const Q = 36, M = 30, sc = (x, z) => { const h = x > X0 && x < X0 + NX * GS && z > Z0 && z < Z0 + NZ * GS ? hh(x, z) : -9, k = smooth(-9, -.5, h); return [lerp(.62, 1.15, k), lerp(.86, 1.14, k), lerp(1.05, 1, k)]; }, C = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) C.push(sc((i - M / 2) * Q, (j - 9) * Q));
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i - M / 2) * Q, z = (j - 9) * Q, c = (a, e) => C[(j + e) * (M + 1) + i + a]; b("water").quad([x, 0, z + Q], [x + Q, 0, z + Q], [x + Q, 0, z], [x, 0, z], c(0, 1), c(1, 1), c(1, 0), c(0, 0), [i * 3, j * 3 + 3], [i * 3 + 3, j * 3 + 3], [i * 3 + 3, j * 3], [i * 3, j * 3]); } }
  const pick = a => a[Math.floor(r() * a.length)], HOT = [0xee483a, 0xffce28, 0x28b0ba, 0xff809e, 0x4a5abe];
  const palm = (x, y, z, s) => { const a = r() * TAU, n = 6, dx = Math.cos(a), dz = Math.sin(a); let px = x, pz = z, py = y; for (let i = 0; i < n; i++) { const t = (i + 1) / n, nx = x + dx * t * t * 3.2 * s, nz = z + dz * t * t * 3.2 * s, ny = y + t * 9.5 * s; S.cyl((.5 - t * .16) * s, (.6 - t * .16) * s, 1.75 * s, 6, i & 1 ? 0xb07a48 : 0x9a6638, [(px + nx) / 2, (py + ny) / 2, (pz + nz) / 2], [dz * t * .5, 0, -dx * t * .5]); px = nx; py = ny; pz = nz; }
    for (let i = 0; i < 8; i++) { const q = i / 8 * TAU + a, c = Math.cos(q), d = Math.sin(q), w = 1.05 * s, col = i & 1 ? [.24, .62, .24] : [.36, .76, .28], tip = col.map(v => v * 1.25), at = (l, h, k) => [px + c * l * s - d * k * w, py + h * s, pz + d * l * s + c * k * w]; let A = [at(.2, .2, .35), at(.2, .2, -.35)]; for (const [l, h, k] of [[2, .75, 1], [3.7, .1, .75], [5, -1.5, .1]]) { const B = [at(l, h, k), at(l, h, -k)]; b("white2").quad(A[0], A[1], B[1], B[0], col, col, tip, tip, [0, 0], [0, 0], [0, 0], [0, 0]); A = B; } }
    for (const q of [0, 2, 4]) S.ball(.38 * s, 0x6a4426, [px + Math.cos(q) * .5 * s, py - .25 * s, pz + Math.sin(q) * .5 * s], [1, 1, 1], [5, 4]); };
  const brolly = (x, y, z, s) => { const c = pick(HOT); S.cyl(.12 * s, .12 * s, 5 * s, 5, 0xffffff, [x, y + 2.5 * s, z]); for (let i = 0; i < 8; i++) S.add(new THREE.ConeGeometry(3 * s, 1.5 * s, 1, 1, true, i / 8 * TAU, TAU / 8), i & 1 ? 0xffffff : c, [x, y + 5 * s, z], 0, [1, 1, 1], .1); S.ball(.2 * s, c, [x, y + 5.8 * s, z], [1, 1, 1], [5, 4]); const a = r() * TAU; S.box(1.7 * s, .15, 3.6 * s, pick(HOT), [x + 2.2 * s, y + .35, z], [0, a, 0]); };
  const ball = (x, y, z, s) => { for (let i = 0; i < 6; i++) S.add(new THREE.SphereGeometry(s, 2, 7, i / 6 * TAU, TAU / 6), i & 1 ? 0xffffff : [0xee483a, 0x2c6fe0, 0xffce28][i >> 1], [x, y + s * .9, z], [.5, 0, .4], [1, 1, 1], .2); };
  const castle = (x, y, z, s) => { const c = 0xecc684; S.box(5 * s, 2.6 * s, 5 * s, c, [x, y + 1.3 * s, z], 0, [.9, .9]); for (const [q, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { S.cyl(.9 * s, 1.1 * s, 4.4 * s, 8, c, [x + q * 2.4 * s, y + 2.2 * s, z + w * 2.4 * s]); S.cone(1.1 * s, 1.5 * s, 8, 0xf6d898, [x + q * 2.4 * s, y + 5.1 * s, z + w * 2.4 * s]); } S.cyl(1.3 * s, 1.6 * s, 6 * s, 8, c, [x, y + 3 * s, z]); S.cone(1.6 * s, 2 * s, 8, 0xf6d898, [x, y + 7 * s, z]); S.cyl(.06 * s, .06 * s, 2 * s, 4, 0xffffff, [x, y + 9 * s, z]); S.box(1.2 * s, .7 * s, .06, 0xee483a, [x + .6 * s, y + 9.6 * s, z]); };
  const hut = (x, y, z, yaw) => { const c = pick(HOT), R = [0, yaw, 0], f = (l, u, w) => [x + Math.cos(yaw) * l + Math.sin(yaw) * w, y + u, z - Math.sin(yaw) * l + Math.cos(yaw) * w]; S.box(6, 6, 6, c, f(0, 3, 0), R); for (const q of [-2.25, -.75, .75, 2.25]) S.box(.7, 6, .2, 0xffffff, f(q, 3, 3.05), R); S.box(2, 4, .3, 0xffffff, f(0, 2, 3.15), R); b("roof").box(7.4, 3, 7.4, 0xffffff, f(0, 7.4, 0), R, [.04, 1]); };
  for (let i = 0; i < 230; i++) { const x = X0 + 30 + r() * (NX * GS - 60), z = Z0 + 60 + r() * (NZ * GS - 120), y = hh(x, z); if (y < 1.2 || !free(x, z, 9)) continue; const k = r(); if (k < .72) palm(x, y - .4, z, .9 + r() * .8); else if (k < .88) brolly(x, y, z, 1.1); else if (k < .95) castle(x, y, z, .8 + r()); else ball(x, y, z, 1.6 + r() * 2); }
  for (let i = 0; i < N; i += 5) for (const sd of [-1, 1]) { const p = P[i]; if (p.gap || p.pier || r() < .4 || T.nearGap(i, 6, 12)) continue; const l = sd * (p.hw + (sd < 0 ? p.sl : p.sr) + 5 + r() * 4), [x, , z] = v3(p, l, 0); if (!free(x, z, 4)) continue; const y = p.y - 1.2, k = r(); k < .5 ? palm(x, y, z, .75 + r() * .4) : k < .72 ? brolly(x, y, z, .95) : k < .86 ? ball(x, y, z, 1.3 + r()) : castle(x, y, z, .7); }
  for (let i = 0; i < 7; i++) { const p = P[T.iu(.25) + i * 5], l = -(p.hw + p.sl + 9), [x, , z] = v3(p, l, 0); hut(x, p.y - 1.8, z, Math.atan2(p.rx, p.rz)); }
  { // striped lighthouse inside the headland
    const x = -140, z = 5, y = Math.max(2, hh(x, z)) - 1; S.cyl(11, 14, 7, 9, 0xc08a68, [x, y + 1, z]); for (let i = 0; i < 6; i++) S.cyl(6 - i * .5 - .5, 6 - i * .5, 7, 10, i & 1 ? 0xee483a : 0xffffff, [x, y + 8 + i * 7, z]); S.cyl(4.6, 4.6, .8, 10, 0x33343e, [x, y + 47, z]); S.cyl(2.4, 2.4, 4, 8, 0xfff2a0, [x, y + 49.5, z], 0); S.cone(3.6, 3.6, 10, 0xee483a, [x, y + 53, z]); }
  const boat = (x, z, s, yaw, c) => { const f = (l, u, w) => [x + Math.cos(yaw) * l * s + Math.sin(yaw) * w * s, u * s, z - Math.sin(yaw) * l * s + Math.cos(yaw) * w * s], R = [0, yaw, 0]; S.box(3.4, 1.6, 8, c, f(0, .7, 0), R, [1.25, 1.2]); const j = S.p.length; S.cyl(.12 * s, .12 * s, 10 * s, 5, 0xffffff, f(0, 6, .4), 0); const w = [1, 1, .97], q = [1, .62, .5]; b("white2").quad(f(0, 2.2, .1), f(0, 2.2, -3.6), f(0, 10.6, .3), f(0, 10.6, .3), w, w, w, w, [0, 0], [0, 0], [0, 0], [0, 0]); b("white2").quad(f(0, 2.2, .7), f(0, 2.2, 3.6), f(0, 9, .7), f(0, 9, .7), q, q, q, q, [0, 0], [0, 0], [0, 0], [0, 0]); };
  for (const [x, z, s, a, c] of [[330, 160, 2.2, .6, 0xee483a], [60, 290, 2.6, 2, 0x2c6fe0], [-90, 230, 2, 4, 0xffce28], [240, 260, 1.8, 1.2, 0x28b0ba], [-290, 200, 2.4, 5, 0xffffff], [120, 95, 1.6, 2.6, 0xff809e], [165, 60, 1.4, .3, 0x28b0ba]]) boat(x, z, s, a, c);
  { // sandcastle gate across the road
    const q = T.at(T.iu(9.05)), yaw = Math.atan2(q.tx, q.tz), c = 0xecc684, L = q.hw + q.sl + 2.6; for (const sd of [-1, 1]) { const x = q.x + q.rx * L * sd, z = q.z + q.rz * L * sd; S.cyl(3, 3.6, 16, 9, c, [x, q.y + 6, z]); S.cyl(3.8, 3.8, 1.4, 9, 0xf6d898, [x, q.y + 14.5, z]); S.cone(3.6, 6, 9, 0xee483a, [x, q.y + 18.2, z]); } S.box(L * 2, 3.6, 3, c, [q.x, q.y + 11.8, q.z], [0, yaw, 0]); for (let i = -4; i <= 4; i++) S.box(1.6, 1.4, 3.2, 0xf6d898, [q.x + q.rx * i * L / 5, q.y + 14.2, q.z + q.rz * i * L / 5], [0, yaw, 0]); }
  // ferris wheel
  const x = 128, z = -160, y = hh(x, z) - 1, F = new GB(), R = 21; for (const w of [-1.6, 1.6]) { F.add(new THREE.TorusGeometry(R, .45, 5, 24), 0xffffff, [0, 0, w], 0, [1, 1, 1], 0); for (let i = 0; i < 6; i++) F.box(.4, R * 2, .4, i & 1 ? 0xee483a : 0xffce28, [0, 0, w], [0, 0, i * Math.PI / 6]); } F.cyl(1.4, 1.4, 5, 8, 0xee483a, [0, 0, 0], [Math.PI / 2, 0, 0]);
  const wheel = F.mesh(), hub = y + R + 7; wheel.position.set(x, hub, z); scene.add(wheel); for (const w of [-3, 3]) for (const q of [-1, 1]) S.cyl(.5, .7, R + 9, 6, 0x4a5abe, [x + q * 6, y + (R + 7) / 2, z + w], [0, 0, q * .42]);
  const cars = Array.from({ length: 12 }, (_, i) => { const G = new GB(); G.box(3.2, 2, 3, HOT[i % 5], [0, -2.4, 0]); G.cone(2.4, 1.4, 4, 0xffffff, [0, 0, 0], [0, Math.PI / 4, 0]); G.cyl(.1, .1, 2, 4, 0xffffff, [1.3, -1, 0]); G.cyl(.1, .1, 2, 4, 0xffffff, [-1.3, -1, 0]); const m = G.mesh(); scene.add(m); return m; });
  return t => { wheel.rotation.z = t * .16; cars.forEach((m, i) => { const a = t * .16 + i / 12 * TAU; m.position.set(x + Math.cos(a) * R, hub + Math.sin(a) * R, z); }); };
}

// the lily pond lies under both bench jumps; k is 0 in the middle and 1 at the shore
function pondOf(T) { const a = T.gaps[0], c = T.gaps[1], q = T.at((a.s + c.s + c.n) / 2), A = 52, B = 34; return { x: q.x, z: q.z, A, B, k: (x, z) => { const dx = x - q.x, dz = z - q.z, u = dx * q.tx + dz * q.tz, v = dx * q.rx + dz * q.rz; return Math.hypot(u / A, v / B); }, at: (u, v) => [q.x + q.tx * u + q.rx * v, q.z + q.tz * u + q.rz * v] }; }
function glassScenery({ T, D, b, S, hh, free, v3, r, g, scene, pond }) {
  const { P, N } = T, [X0, X1, Z0, Z1] = D.house, inside = (x, z, m) => x > X0 + m && x < X1 - m && z > Z0 + m && z < Z1 - m, W4 = [1, 1, 1], O4 = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const pick = a => a[Math.floor(r() * a.length)], POT = [0xd2693c, 0xe27d4c, 0x4a9fb8, 0xf2e6c4], HOT = [0xff5d7e, 0xffce28, 0xff8a1f, 0xb46cff, 0xffffff];
  { // the glasshouse: white ribs, brick footing, panes
    const EV = 44, RG = 92, zm = (Z0 + Z1) / 2, nx = 12, sx = (X1 - X0) / nx, IR = 0xf4f8f2, G = b("glass"), zr = [Z0, (Z0 + zm) / 2, zm, (zm + Z1) / 2, Z1], yr = [EV, (EV + RG) / 2 + 4, RG, (EV + RG) / 2 + 4, EV];
    const beam = (a, c, w) => { const A = new THREE.Vector3(...a), C = new THREE.Vector3(...c), d = C.clone().sub(A), L = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), m = A.add(C).multiplyScalar(.5); S.box(w, L, w, IR, [m.x, m.y, m.z], [e.x, e.y, e.z]); };
    for (let i = 0; i <= nx; i++) { const x = X0 + i * sx, w = i % nx ? 1.5 : 2.4; for (const z of [Z0, Z1]) beam([x, -4, z], [x, EV, z], w); for (let k = 0; k < 4; k++) beam([x, yr[k], zr[k]], [x, yr[k + 1], zr[k + 1]], w); if (i % 3 === 0) beam([x, EV, Z0], [x, EV, Z1], .9); }
    for (let k = 0; k < 5; k++) for (let i = 0; i < nx; i++) beam([X0 + i * sx, yr[k], zr[k]], [X0 + (i + 1) * sx, yr[k], zr[k]], k === 2 ? 2.2 : 1.3);
    for (let i = 0; i < nx; i++) { const a = X0 + i * sx, c = a + sx, t = i & 1 ? [.8, 1, .95] : [1, 1, 1]; for (const z of [Z0, Z1]) { G.quad([a, 5, z], [c, 5, z], [c, EV, z], [a, EV, z], t, t, t, t, ...O4); beam([a, 24, z], [c, 24, z], .8); } for (let k = 0; k < 4; k++) G.quad([a, yr[k], zr[k]], [c, yr[k], zr[k]], [c, yr[k + 1], zr[k + 1]], [a, yr[k + 1], zr[k + 1]], t, t, t, t, ...O4); }
    const nz = 12, sz = (Z1 - Z0) / nz, roofY = z => { let k = 0; while (k < 3 && z > zr[k + 1]) k++; return lerp(yr[k], yr[k + 1], (z - zr[k]) / (zr[k + 1] - zr[k])); };
    for (const x of [X0, X1]) for (let i = 0; i < nz; i++) { const a = Z0 + i * sz, c = a + sz; beam([x, -4, a], [x, roofY(a), a], 1.4); beam([x, 24, a], [x, 24, c], .8); beam([x, EV, a], [x, EV, c], 1.2); G.quad([x, 5, a], [x, 5, c], [x, roofY(c), c], [x, roofY(a), a], W4, W4, W4, W4, ...O4); }
    const BR = b("brick"), foot = (a, c) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.round(L / 20); for (let i = 0; i < n; i++) { const p = [lerp(a[0], c[0], i / n), lerp(a[1], c[1], i / n)], q = [lerp(a[0], c[0], (i + 1) / n), lerp(a[1], c[1], (i + 1) / n)], u = [[0, 0], [2.5, 0], [2.5, 1.1], [0, 1.1]]; for (const [m, o] of [[p, q], [q, p]]) BR.quad([m[0], -4, m[1]], [o[0], -4, o[1]], [o[0], 5, o[1]], [m[0], 5, m[1]], W4, W4, W4, W4, ...u); } };
    foot([X0, Z0], [X1, Z0]); foot([X1, Z0], [X1, Z1]); foot([X1, Z1], [X0, Z1]); foot([X0, Z1], [X0, Z0]);
    // hanging baskets
    for (let i = 1; i < nx; i++) for (const [k, z] of [[1, zr[1]], [2, zm], [3, zr[3]]]) { if (r() < .35) continue; const x = X0 + i * sx, y = 27 + r() * 9; S.cyl(.14, .14, yr[k] - y, 4, 0xd8dbe2, [x, (yr[k] + y) / 2, z]); S.ball(4, 0x9a6238, [x, y, z], [1, .7, 1]); S.ball(4.4, 0x52a83e, [x, y + 1.5, z], [1, .6, 1]); for (let j = 0; j < 9; j++) { const a = j / 9 * TAU, l = 2 + r() * 5; S.cone(.8, l * 1.6, 4, 0x6cc444, [x + Math.cos(a) * 3.9, y - l * .5, z + Math.sin(a) * 3.9], [Math.PI, 0, 0]); S.ball(.95, HOT[(i + j) % 5], [x + Math.cos(a) * 3.8, y + 2 + r(), z + Math.sin(a) * 3.8], [1, 1, 1], [5, 4]); } }
  }
  // the pond
  for (let j = -4; j < 4; j++) for (let i = -5; i < 5; i++) { const Q = 13, x = pond.x + i * Q, z = pond.z + j * Q, k = [i, j].map(v => v * 1.6), c = [.8, 1.02, .9]; b("water").quad([x, T.waterY, z + Q], [x + Q, T.waterY, z + Q], [x + Q, T.waterY, z], [x, T.waterY, z], c, c, c, c, [k[0], k[1] + 1.6], [k[0] + 1.6, k[1] + 1.6], [k[0] + 1.6, k[1]], [k[0], k[1]]); }
  for (let i = 0; i < 26; i++) { const a = i * 2.4, d = .25 + r() * .62, [x, z] = pond.at(Math.cos(a) * d * pond.A, Math.sin(a) * d * pond.B), s = 2 + r() * 2.6; S.add(new THREE.CylinderGeometry(s, s * .92, .35, 11, 1, false, r() * TAU, TAU * .9), i & 1 ? 0x4fae3c : 0x3b9a4a, [x, T.waterY + .2, z]); if (i % 3 === 0) for (let k = 0; k < 7; k++) { const q = k / 7 * TAU; S.cone(.5, 1.9, 4, i % 2 ? 0xffa8c8 : 0xffffff, [x + Math.cos(q) * .7, T.waterY + 1.1, z + Math.sin(q) * .7], [Math.sin(q) * .5, 0, -Math.cos(q) * .5]); } }
  // plants
  const pot = (x, y, z, s) => { const c = pick(POT); S.cyl(2.2 * s, 1.5 * s, 3.4 * s, 9, c, [x, y + 1.7 * s, z]); S.cyl(2.5 * s, 2.5 * s, .8 * s, 9, c, [x, y + 3.4 * s, z], 0, [1, 1, 1]); S.cyl(2.1 * s, 2.1 * s, .2, 9, 0x5a4028, [x, y + 3.85 * s, z]); return y + 3.8 * s; };
  const blade = (x, y, z, a, L, w, up, col, drop) => { const c = Math.cos(a), d = Math.sin(a), at = (l, h, k) => [x + c * l - d * k, y + h, z + d * l + c * k], tip = col.map(v => v * 1.25); let A = [at(0, 0, .12 * w), at(0, 0, -.12 * w)]; for (const [l, h, k] of [[.35, .75, .8], [.7, 1, 1], [1, 1 - drop, .08]]) { const B = [at(l * L, h * up, k * w), at(l * L, h * up, -k * w)]; b("white2").quad(A[0], A[1], B[1], B[0], col, col, tip, tip, ...O4); A = B; } };
  const G1 = [[.2, .56, .24], [.32, .7, .26], [.16, .48, .3]];
  const banana = (x, y, z, s) => { y = pot(x, y, z, s); S.cyl(.5 * s, .8 * s, 6 * s, 6, 0x8ab04a, [x, y + 3 * s, z]); const a = r() * TAU; for (let i = 0; i < 8; i++) blade(x, y + 5.6 * s, z, a + i / 8 * TAU, (6 + r() * 2) * s, 1.3 * s, (2.6 + (i & 1) * 2.6) * s, G1[i % 3], .9); };
  const fern = (x, y, z, s) => { const a = r() * TAU, c = pick(G1); for (let i = 0; i < 9; i++) blade(x, y, z, a + i / 9 * TAU, (3.4 + r()) * s, .55 * s, (2 + (i % 3) * .9) * s, c, .8); };
  const cactus = (x, y, z, s) => { y = pot(x, y, z, s); const c = 0x3f9a58; S.cyl(1.1 * s, 1.2 * s, 6 * s, 8, c, [x, y + 3 * s, z]); S.ball(1.1 * s, c, [x, y + 6 * s, z]); const a = r() * TAU; for (const [q, h] of [[1, 2.6], [-1, 3.8]]) { const dx = Math.cos(a) * q, dz = Math.sin(a) * q; S.ball(.75 * s, c, [x + dx * 1.7 * s, y + h * s, z + dz * 1.7 * s], [1.3, .9, 1.3]); S.cyl(.65 * s, .65 * s, 2.2 * s, 7, c, [x + dx * 2.3 * s, y + (h + 1.2) * s, z + dz * 2.3 * s]); S.ball(.65 * s, c, [x + dx * 2.3 * s, y + (h + 2.3) * s, z + dz * 2.3 * s]); } S.ball(.6 * s, 0xff6fa8, [x, y + 7.2 * s, z], [1.3, .8, 1.3], [6, 4]); };
  const tomato = (x, y, z, s) => { const a = r() * TAU; for (let i = 0; i < 3; i++) { const q = a + i / 3 * TAU; S.cyl(.16 * s, .16 * s, 13 * s, 4, 0xd8b070, [x + Math.cos(q) * 1.1 * s, y + 6.4 * s, z + Math.sin(q) * 1.1 * s], [-Math.sin(q) * .16, 0, Math.cos(q) * .16]); } for (let i = 0; i < 6; i++) { const q = a + i * 2.2, h = (1.6 + i * 1.7) * s, w = (2.1 - i * .2) * s; S.add(new THREE.IcosahedronGeometry(w, 0), i & 1 ? 0x4fae3c : 0x3b9a4a, [x + Math.cos(q) * .5 * s, y + h, z + Math.sin(q) * .5 * s], [0, q, 0], [1, .8, 1]); S.ball(.72 * s, i % 3 === 2 ? 0xffb02a : 0xee3a2c, [x + Math.cos(q) * w, y + h - .5 * s, z + Math.sin(q) * w], [1, .9, 1], [7, 5]); } };
  const bloom = (x, y, z, s) => { const c = pick(HOT), a = r() * TAU, h = 7 * s; S.cyl(.2 * s, .28 * s, h, 5, 0x4ea53a, [x, y + h / 2, z]); for (let i = 0; i < 4; i++) blade(x, y, z, a + i * 1.6, 3 * s, .7 * s, 2.4 * s, G1[1], .6); for (let i = 0; i < 6; i++) { const t = i / 6 * TAU, lx = Math.cos(t) * 1.6 * s; S.ball(.95 * s, c, [x + Math.cos(a) * lx, y + h + Math.sin(t) * 1.6 * s, z - Math.sin(a) * lx], [.9, .9, .9], [5, 4]); } S.ball(s, 0xffd21f, [x, y + h, z], [1, 1, 1], [7, 5]); };
  const any = [banana, cactus, tomato, bloom, fern, banana, tomato, fern];
  for (let i = 0; i < 560; i++) { const x = lerp(X0, X1, r()), z = lerp(Z0, Z1, r()), k = pick(any), s = .8 + r() * .7; if (inside(x, z, 10) && free(x, z, k === fern ? 6 : 11) && pond.k(x, z) > 1.12) k(x, hh(x, z) - .2, z, s); }
  for (let i = 0; i < 46; i++) { const a = r() * TAU, d = 1 + r() * .16, [x, z] = pond.at(Math.cos(a) * d * pond.A, Math.sin(a) * d * pond.B); if (free(x, z, 3) || i % 2) { if (T.P.every((p, j) => j % 2 || (p.x - x) ** 2 + (p.z - z) ** 2 > 260)) fern(x, hh(x, z) - .1, z, 1 + r() * .6); } }
  for (let i = 0; i < N; i += 5) for (const sd of [-1, 1]) { const p = P[i], u = p.u; if (p.gap || p.pier || r() < .15 || (u > 17.5 && u < 19.4)) continue; const l = sd * (p.hw + (sd < 0 ? p.sl : p.sr) + 5 + r() * 4), [x, , z] = v3(p, l, 0); if (inside(x, z, 6) && free(x, z, 4) && pond.k(x, z) > 1.1) pick([bloom, cactus, fern, tomato, bloom])(x, p.y - 1.3, z, .65 + r() * .4); }
  for (let i = 0; i < 150; i++) { const x = X0 - 230 + r() * 880, z = Z0 - 230 + r() * 820, s = 1 + r() * 1.2; if (inside(x, z, -22) || x < -455 || x > 455 || z < -412 || z > 455) continue; const y = hh(x, z) - .5; S.cyl(.5 * s, .9 * s, 5 * s, 6, 0x9a6238, [x, y + 2 * s, z]); S.add(new THREE.IcosahedronGeometry(3.6 * s, 1), pick([0x4fae3c, 0x6cc444, 0x3b9a4a]), [x, y + 6.6 * s, z], 0, [1, .9, 1], .45); }
  // clay pots and seed trays along the bench rails
  for (let i = T.iu(8.05); i < T.iu(14); i += 7) for (const sd of [-1, 1]) { const p = P[i]; if (p.gap || P[T.W(i + 2)].gap || P[T.W(i - 2)].gap) continue; const l = sd * (p.hw + (sd < 0 ? p.sl : p.sr) + 2.2), [x, , z] = v3(p, l, 0), y = p.y + .4; S.box(4.4, .5, 4.4, 0xb07a48, [x, y - .3, z], [0, Math.atan2(p.tx, p.tz), 0]); if ((i + sd) % 3) { S.cyl(1.5, 1, 2.3, 8, pick(POT), [x, y + 1.1, z]); fern(x, y + 2, z, .55); } else for (const [q, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { S.cyl(.1, .1, 1.2, 4, 0x4ea53a, [x + q, y + .6, z + w]); S.ball(.6, 0x8cd050, [x + q, y + 1.3, z + w], [1.2, .5, .8], [5, 4]); } }
  let stream; { // a giant watering can fills the pond
    const [x, z] = pond.at(4, -pond.B - 11), y = hh(x, z), [tx, tz] = pond.at(4, -10), a = Math.atan2(tx - x, tz - z), c = 0x3f8fd0, f = (w, u) => [x + Math.sin(a) * w, y + u, z + Math.cos(a) * w];
    S.box(15, 4, 15, 0xb07a48, f(0, 1.5), [0, a, 0]); S.cyl(6.4, 7, 12, 12, c, f(0, 9.5)); S.cyl(6.8, 6.8, 1, 12, 0xffd21f, f(0, 15.6)); S.cyl(5.8, 5.8, .3, 12, 0x2a5f8a, f(0, 16.1)); const sp = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(a) * .8, .75, Math.cos(a) * .8).normalize()));
    S.cyl(1.1, 1.9, 15, 8, c, f(11, 12), [sp.x, sp.y, sp.z]); S.cyl(2.8, 1.2, 2.4, 9, 0xffd21f, f(16.6, 17.4), [sp.x, sp.y, sp.z]); S.add(new THREE.TorusGeometry(6, .8, 6, 14), c, f(-4, 13), [0, a + Math.PI / 2, 0]);
    const st = new GB(); for (let k = -1; k < 2; k++) for (let i = 0; i < 9; i++) { const t = i / 9; st.ball(.55, i & 1 ? 0xd6f6fa : 0x7fd0e8, [k * (1 + t), -t * t * 21 + 1, t * 6], [.7, 1.5, .7], [5, 4]); } stream = st.mesh(); stream.position.set(...f(17.6, 17.6)); stream.rotation.y = a; scene.add(stream); }
  // fans at both gable ends
  const fans = [X0 + 2, X1 - 2].map(x => { const F = new GB(); for (let i = 0; i < 6; i++) F.box(3.4, 11, .4, 0xd8dbe2, [Math.sin(i / 6 * TAU) * 6, Math.cos(i / 6 * TAU) * 6, 0], [0, .35, -i / 6 * TAU]); F.ball(1.8, 0xee483a, [0, 0, 0]); const m = F.mesh(); m.position.set(x, 58, (Z0 + Z1) / 2); m.rotation.y = Math.PI / 2; scene.add(m); S.add(new THREE.TorusGeometry(13, 1, 6, 20), 0x4a9fb8, [x, 58, (Z0 + Z1) / 2], [0, Math.PI / 2, 0]); return m; });
  // sprinklers and the puddles they leave
  const drops = new GB(); for (let k = 0; k < 4; k++) for (let i = 1; i < 8; i++) { const a = k / 4 * TAU - i * .1, d = i * 1.35; drops.ball(.2 + i * .02, i & 1 ? 0xffffff : 0x8fdcf0, [Math.cos(a) * d, 1.5 + i * .55 - i * i * .1, Math.sin(a) * d], [1, 1, 1], [4, 3]); } const dg = drops.geo();
  const jets = T.wets.map(w => { puddle(T, b("wet"), w, [.55, .85, 1.05]);
    const q = T.at(w.s + w.n / 2), l = Math.sign(w.lat) * (q.hw + 1.1), p = T.pt(w.s + w.n / 2, l); S.cyl(.18, .3, 1.7, 6, 0x33343e, [p[0], p[1] + .8, p[2]]); S.cyl(.5, .5, .4, 7, 0xffd21f, [p[0], p[1] + 1.6, p[2]]); const m = new THREE.Mesh(dg, MAT.white); m.position.set(...p); scene.add(m); return m; });
  return t => { jets.forEach((m, i) => m.rotation.y = t * 2.6 + i); fans.forEach(m => m.rotation.z = t * 1.1); stream.scale.y = 1 + Math.sin(t * 13) * .03; };
}

const BALE_R = 1.25;
function patchScenery({ T, D, b, S, hh, free, v3, r, g, scene }) {
  const { P, N } = T, [X0, Z0, NX, NZ] = D.grid, GS = 14, pick = a => a[Math.floor(r() * a.length)], GL = b("glow"), OR = [0xf07a1c, 0xe8641a, 0xf89a2c];
  const loc = (x, y, z, a, s) => (l, u, w) => [x + (Math.cos(a) * l + Math.sin(a) * w) * s, y + u * s, z + (-Math.sin(a) * l + Math.cos(a) * w) * s];
  const pumpkin = (x, y, z, s, a = 0, face = false) => { const c = pick(OR), f = loc(x, y, z, a, s), n = 9; for (let i = 0; i < n; i++) { const q = (i + .5) / n * TAU; S.ball(.62 * s, i & 1 ? c : 0xe06a18, f(Math.sin(q) * .62, .82, Math.cos(q) * .62), [1, 1.36, 1], [7, 6]); } S.cyl(.13 * s, .2 * s, .55 * s, 5, 0x5a7a2c, f(.04, 1.82, 0), [.15, 0, .2]);
    if (face) { const F = (l, u, w, h, tilt = 0) => { const d = 1.3 - Math.abs(l) * .16 - Math.abs(u - .85) * .12; const A = f(l - w, u - h, d), B = f(l + w, u - h + tilt, d), C = f(l + w * .3, u + h, d), E = f(l - w * .3, u + h, d), k = [1, .86, .3]; GL.quad(A, B, C, E, k, k, k, k, [0, 0], [0, 0], [0, 0], [0, 0]); }; F(-.42, 1.15, .22, .2); F(.42, 1.15, .22, .2); F(0, .88, .1, .1); for (let i = -3; i <= 3; i++) F(i * .2, .5 + Math.abs(i) * .05 + (i & 1 ? .05 : 0), .12, .1); } };
  const tree = (x, y, z, s) => { const c = pick([0xe07a28, 0xd2492a, 0xe8a830, 0xb8562c]), a = r() * TAU; S.cyl(.5 * s, .9 * s, 5 * s, 6, 0x6a4630, [x, y + 2 * s, z]); S.add(new THREE.IcosahedronGeometry(3.4 * s, 1), c, [x, y + 6.4 * s, z], [0, a, 0], [1, .85, 1], .45); S.add(new THREE.IcosahedronGeometry(2.4 * s, 1), c, [x + Math.cos(a) * 2 * s, y + 8.2 * s, z + Math.sin(a) * 2 * s], [0, a, 0], [1, .85, 1], .3); };
  const bare = (x, y, z, s) => { const c = 0x4e3a34, a = r() * TAU; S.cyl(.3 * s, .7 * s, 7 * s, 6, c, [x, y + 3.5 * s, z], [.08, 0, .06]); for (let i = 0; i < 6; i++) { const q = a + i * 1.7, l = (3.4 - i * .3) * s, t = .8 + (i % 3) * .2; S.cyl(.07 * s, .22 * s, l, 4, c, [x + Math.cos(q) * l * .42, y + (3.6 + i * .7) * s, z + Math.sin(q) * l * .42], [Math.sin(q) * t, 0, -Math.cos(q) * t]); } };
  const bale = (x, y, z, s, a) => b("hay").add(new THREE.CylinderGeometry(1.7 * s, 1.7 * s, 2.8 * s, 12), 0xffffff, [x, y + 1.6 * s, z], [Math.PI / 2, 0, a]);
  const cube = (x, y, z, a) => b("hay").box(3.6, 1.7, 1.9, 0xffffff, [x, y + .85, z], [0, a, 0]);
  const crow = (x, y, z, a) => { const f = loc(x, y, z, a, 1); S.ball(.42, 0x22222c, f(0, .4, 0), [.8, .8, 1.4], [6, 5]); S.ball(.28, 0x22222c, f(0, .85, .45), [1, 1, 1], [6, 5]); S.cone(.1, .4, 4, 0xffb02a, f(0, .82, .8), [Math.PI / 2, a, 0]); };
  const scarecrow = (x, y, z, s, a) => { const f = loc(x, y, z, a, s); S.cyl(.16 * s, .16 * s, 7 * s, 5, 0x8a5a38, f(0, 3.5, 0)); const w = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2))); S.cyl(.13 * s, .13 * s, 5.4 * s, 5, 0x8a5a38, f(0, 5, 0), [w.x, w.y, w.z]); S.box(1.7 * s, 2.3 * s, .9 * s, 0x3f6ab0, f(0, 4.5, 0), [0, a, 0], [1.15, 1]); for (const q of [-1, 1]) { S.box(1.5 * s, .8 * s, .8 * s, 0xc8452e, f(q * 1.6, 5.05, 0), [0, a, 0]); for (let i = 0; i < 3; i++) S.cone(.14 * s, .8 * s, 4, 0xf0d070, f(q * 2.6, 4.8 + i * .22, (i - 1) * .2), [0, 0, q * -1.4]); } S.ball(.95 * s, 0xe8cc90, f(0, 6.7, 0), [1, 1, .95]); for (const q of [-1, 1]) S.ball(.15 * s, 0x22222c, f(q * .34, 6.85, .85), [1, 1, .5], [5, 4]); S.box(.8 * s, .1 * s, .1 * s, 0x22222c, f(0, 6.4, .86), [0, a, 0]); S.cyl(1.6 * s, 1.7 * s, .16 * s, 9, 0x9a6a34, f(0, 7.35, 0)); S.cone(.95 * s, 1.5 * s, 8, 0xa87438, f(0, 8.1, 0)); crow(...f(2.3, 5.2, 0), a); };
  const lamp = (x, y, z) => { S.cyl(.16, .22, 6.4, 5, 0x5a4030, [x, y + 3.2, z]); S.box(1.1, .16, 1.1, 0x33343e, [x, y + 6.4, z]); GL.ball(.55, 0xffd060, [x, y + 6.95, z], [1, 1.2, 1], [6, 5]); S.cone(.8, .7, 5, 0x33343e, [x, y + 7.8, z]); };
  const pool = (s, lat, R, c) => { const Q = b("pool"), at = (a, q) => T.pt(s + Math.cos(a) * R * q / T.STEP, lat + Math.sin(a) * R * q, .1), o = [0, 0, 0], m = c.map(v => v * .5), O = [[0, 0], [0, 0], [0, 0], [0, 0]]; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, e = (i + 1) / 12 * TAU; Q.quad(at(0, 0), at(a, .5), at(e, .5), at(0, 0), c, m, m, c, ...O); Q.quad(at(a, .5), at(a, 1), at(e, 1), at(e, .5), m, o, o, m, ...O); } }; // lantern light on the road
  { // the barn: walls, a two-slope roof, and a loft the road climbs onto
    const [a, e, y0] = D.barn, L = 11.8, pr = [[-L, -4], [-L, 12], [-7.6, 18.5], [0, 22], [7.6, 18.5], [L, 12], [L, -4]], B = b("barn"), w = [1, 1, 1], dk = [.5, .4, .4], at = (i, k, o) => v3(P[i], pr[k][0] * (1 + o / L), y0 + pr[k][1] + (k > 0 && k < 6 ? o : 0));
    for (let i = a; i < e; i++) for (let k = 0; k < 6; k++) { const wall = k === 0 || k === 5, u = [[i * .28, 0], [i * .28 + .28, 0], [i * .28 + .28, 1.2], [i * .28, 1.2]]; b("plank").quad(at(i, k, 0), at(i + 1, k, 0), at(i + 1, k + 1, 0), at(i, k + 1, 0), dk, dk, dk, dk, ...u); const c = wall ? w : [.86, .8, .84]; b(wall ? "barn" : "roof").quad(at(i + 1, k, wall ? .5 : 1), at(i, k, wall ? .5 : 1), at(i, k + 1, wall ? .5 : 1), at(i + 1, k + 1, wall ? .5 : 1), c, c, c, c, u[1], u[0], u[3], u[2]); }
    for (const [i, sd] of [[a, -1], [e - 1, 1]]) { const F = (l, y, o = 0) => { const p = P[i], q = v3(p, l, y0 + y); return [q[0] + p.tx * sd * (1 + o), q[1], q[2] + p.tz * sd * (1 + o)]; }, Z = (m, A, C, E, G, c) => b(m).quad(A, C, E, G, c, c, c, c, [0, 0], [2.4, 0], [2, 1], [.4, 1]); Z("barn", F(-L, 12), F(L, 12), F(7.6, 18.5), F(-7.6, 18.5), w); Z("barn", F(-7.6, 18.5), F(7.6, 18.5), F(0, 22), F(0, 22), w); if (sd > 0) Z("barn", F(-L, -4, -.6), F(L, -4, -.6), F(L, 4.6, -.6), F(-L, 4.6, -.6), w);
      for (const [l, m, h, n] of [[-L, -L + 1, -4, 12], [L - 1, L, -4, 12], [-L, L, 11.4, 12.6], [-2.6, 2.6, 14, 14.5], [-2.6, 2.6, 18, 18.5], [-2.6, -2.1, 14, 18.5], [2.1, 2.6, 14, 18.5]]) b("white2").quad(F(l, h, .12), F(m, h, .12), F(m, n, .12), F(l, n, .12), ...Array(4).fill([1, .98, .92]), [0, 0], [0, 0], [0, 0], [0, 0]); GL.ball(.7, 0xffd060, F(0, 11, .4), [1, 1.2, 1], [6, 5]); }
    for (let i = a + 5; i < e; i += 9) GL.ball(.5, 0xffc050, v3(P[i], 0, y0 + 16), [1, 1.2, 1], [6, 5]);
    { const p = P[a + 8], [x, , z] = v3(p, 27, 0), y = hh(x, z) - 1; S.cyl(6, 6, 27, 12, 0xd8dbe2, [x, y + 13.5, z]); for (let k = 1; k < 6; k++) S.cyl(6.15, 6.15, .4, 12, 0xa8aeb8, [x, y + k * 4.6, z]); S.ball(6, 0xc23c30, [x, y + 27, z], [1, .75, 1], [12, 6]); }
    const near = [P[a].x, P[a].z, P[e].x, P[e].z]; D.nb = (x, z) => Math.min((x - near[0]) ** 2 + (z - near[1]) ** 2, (x - near[2]) ** 2 + (z - near[3]) ** 2) < 700; }
  { // the giant jack-o'-lantern, and a farmhouse in the middle
    const p = P[T.iu(5.9)], [x, , z] = v3(p, -30, 0); pumpkin(x, hh(x, z) - 2, z, 9.5, Math.atan2(P[T.iu(4.9)].x - x, P[T.iu(4.9)].z - z), true);
    const hx = -20, hz = -45, y = hh(hx, hz) - 1; b("siding").box(30, 14, 18, 0xffffff, [hx, y + 7, hz]); b("roof").box(34, 9, 22, 0xffffff, [hx, y + 18.4, hz], [0, 0, 0], [.9, .02]); S.box(3, 9, 3, 0xb4553e, [hx + 9, y + 22, hz]); for (const wz of [-9.2, 9.2]) for (const [q, h] of [[-10, 9], [0, 9], [10, 9], [-10, 4], [10, 4]]) { S.box(4.4, 3.6, .3, 0xffffff, [hx + q, y + h, hz + wz]); GL.box(3.5, 2.8, .5, 0xffd070, [hx + q, y + h, hz + wz]); } }
  // corn fields behind the maze walls
  const rows = []; for (let i = T.iu(2.35); i < T.iu(9.45); i++) for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const p = P[i], l = sd * (p.hw + (sd < 0 ? p.sl : p.sr) + 3 + k * 2.6 + r()), q = v3(p, l, 0); if (free(q[0], q[2], 1.5)) rows.push([q[0], p.y - .5 - (3 + k * 2.6) * .17, q[2], r() * TAU, .95 + r() * .4]); }
  { const w = [1, 1, 1], d = [.6, .6, .6], G = new GB(); for (const a of [0, Math.PI / 2]) { const c = Math.cos(a) * 1.4, s = Math.sin(a) * 1.4; G.quad([-c, 0, -s], [c, 0, s], [c, 4.6, s], [-c, 4.6, -s], d, d, w, w, [0, 0], [1, 0], [1, 1], [0, 1]); } const m = new THREE.InstancedMesh(G.geo(), MAT.corn, rows.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color(); m.frustumCulled = false; rows.forEach(([x, y, z, a, s], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(Y, a), new THREE.Vector3(s, s, s))); m.setColorAt(i, c.setRGB(1.02 + r() * .12, .94, .76)); }); scene.add(m); }
  const corny = x => x > T.iu(2) && x < T.iu(9.8);
  for (let i = 0; i < 330; i++) { const x = X0 + r() * NX * GS, z = Z0 + r() * NZ * GS, s = .8 + r() * 1.1; if (!free(x, z, 22) || D.nb(x, z)) continue; const y = hh(x, z) - .4, k = r(); if (k < .6) tree(x, y, z, s); else if (k < .72) bare(x, y, z, s); else if (k < .88) bale(x, y, z, 1 + r() * .5, r() * TAU); else for (let q = 0; q < 5; q++) { const px = x + r() * 12 - 6, pz = z + r() * 12 - 6; pumpkin(px, hh(px, pz) - .2, pz, .8 + r() * 1.3); } }
  for (let i = 0; i < N; i += 4) { if (corny(i)) continue; for (const sd of [-1, 1]) { const p = P[i]; if (r() < .22 || (i > D.barn[0] - 5 && i < D.barn[1] + 4)) continue; const l = sd * (p.hw + (sd < 0 ? p.sl : p.sr) + 3.6 + r() * 7), [x, , z] = v3(p, l, 0); if (!free(x, z, 3)) continue; const y = p.y - .9, k = r(), a = Math.atan2(-l * p.rx, -l * p.rz); if (k < .62) pumpkin(x, y, z, .9 + r() * 1.3, a + r() - .5, k < .3); else if (k < .72) scarecrow(x, y, z, .95, a); else if (k < .84) bale(x, y, z, 1, r() * TAU); else { const q = r() * TAU; cube(x, y, z, q); cube(x + 1, y + 1.7, z, q + .3); if (r() < .5) crow(x, y + 3.4, z, r() * TAU); } } }
  for (let i = 0; i < N - 6; i += 12) for (const sd of [-1, 1]) { const p = P[i]; if ((i > D.barn[0] - 8 && i < D.barn[1] + 8) || (i / 12 + (sd > 0)) & 1) continue; const [x, , z] = v3(p, sd * (p.hw + (sd < 0 ? p.sl : p.sr) + .9), 0); lamp(x, p.y, z); pool(i, sd * (p.hw - 1), 10, [.55, .34, .12]); }
  // the moon hangs in the sky, so it follows the camera like the clouds do
  const moon = new GB(); moon.ball(46, 0xfff2c8, [0, 0, 0], [1, 1, 1], [20, 14]); for (const [q, w, s] of [[-14, 12, 9], [12, -6, 12], [-6, -18, 7], [18, 16, 5]]) moon.ball(s, 0xf2dca0, [q, w, 40], [1, 1, .5], [9, 7]); const mm = moon.mesh(MAT.glow); mm.position.set(-380, 250, -560); mm.lookAt(0, 0, 0); const st = new GB(); for (let i = 0; i < 170; i++) { const a = r() * TAU, e = .24 + r() * 1.2, d = 830; st.ball(1.2 + r() * 1.5, [0xffffff, 0xfff0c8, 0xc8d8ff][i % 3], [Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d], [1, 1, 1], [4, 3]); } const sm = st.mesh(MAT.glow); sm.frustumCulled = false; sm.renderOrder = -1.6; D.skyThing = new THREE.Group(); D.skyThing.add(sm, mm); mm.renderOrder = -1.5;
  return null;
}
// the frozen pond lies under the whole straight
function lakeOf(T) { const q = T.at(T.iu(13.75)), A = 88, B = 50; return { x: q.x, z: q.z, A, B, k: (x, z) => { const dx = x - q.x, dz = z - q.z; return Math.hypot((dx * q.tx + dz * q.tz) / A, (dx * q.rx + dz * q.rz) / B); } }; }
function frostScenery({ T, D, b, S, hh, free, v3, r, g, scene, lake }) {
  const { P, N } = T, [X0, Z0, NX, NZ] = D.grid, GS = 14, W0 = 0xf4faff, pick = a => a[Math.floor(r() * a.length)], GL = b("glow"), HOT = [0xee483a, 0x2f9a4a, 0x2c6fe0, 0xffce28, 0xb46cff], t0 = T.iu(D.log[0]), t1 = T.iu(D.log[1]);
  const loc = (x, y, z, a, s) => (l, u, w) => [x + (Math.cos(a) * l + Math.sin(a) * w) * s, y + u * s, z + (-Math.sin(a) * l + Math.cos(a) * w) * s];
  { // pond ice, with a hole where the jump is
    const Q = 7, gp = T.gaps[0], I = b("ice"), y = -1.95; for (let z = lake.z - 14 * Q; z < lake.z + 14 * Q; z += Q) for (let x = lake.x - 14 * Q; x < lake.x + 14 * Q; x += Q) { const mx = x + Q / 2, mz = z + Q / 2; if (lake.k(mx, mz) > 1.25) continue; const pr = T.project(mx, mz, gp.s + gp.n / 2), d = pr.s - gp.s; if (d > -1.5 && d < gp.n + 1.5 && Math.abs(pr.lat) < 19) continue; const c = q => g(.9 + noise2(q[0] * .05, q[1] * .05) * .24), e = [[x, z + Q], [x + Q, z + Q], [x + Q, z], [x, z]]; I.quad(...e.map(q => [q[0], y, q[1]]), ...e.map(c), ...e.map(q => [q[0] / 14, q[1] / 14])); }
    for (let i = 0; i < 9; i++) { const q = T.pt(gp.s - .5 + r() * (gp.n + 1), (r() - .5) * 26), s = 1 + r() * 1.6; S.add(new THREE.CylinderGeometry(s, s * .9, .5, 5), 0xe4f4ff, [q[0], T.waterY + .1, q[2]], [0, r() * TAU, 0]); } }
  for (const w of T.wets) if (!w.own) puddle(T, b("icy"), w, [.95, 1.02, 1.1], .3);
  const pine = (x, y, z, s) => { S.cyl(.4 * s, .6 * s, 2.4 * s, 6, 0x6a4630, [x, y + 1.2 * s, z]); for (let i = 0; i < 4; i++) { const R = (3.3 - i * .72) * s, h = 2.9 * s, u = y + (3 + i * 1.75) * s; S.cone(R, h, 8, i & 1 ? 0x2f7a5c : 0x2a6c54, [x, u, z], [0, i, 0]); S.cone(R * .74, h * .74, 8, W0, [x, u + h * .16, z], [0, i, 0]); } };
  const bare = (x, y, z, s) => { const a = r() * TAU; S.cyl(.3 * s, .7 * s, 7 * s, 6, 0x6a5650, [x, y + 3.5 * s, z]); for (let i = 0; i < 6; i++) { const q = a + i * 1.7, l = (3.6 - i * .3) * s, R = [Math.sin(q) * .9, 0, -Math.cos(q) * .9], p = [x + Math.cos(q) * l * .42, y + (3.6 + i * .7) * s, z + Math.sin(q) * l * .42]; S.cyl(.08 * s, .22 * s, l, 4, 0x6a5650, p, R); S.cyl(.1 * s, .2 * s, l * .9, 4, W0, [p[0], p[1] + .16 * s, p[2]], R); } };
  const snowman = (x, y, z, s, a) => { const f = loc(x, y, z, a, s), c = pick(HOT); S.ball(1.6 * s, W0, f(0, 1.3, 0)); S.ball(1.15 * s, W0, f(0, 3.3, 0)); S.ball(.85 * s, W0, f(0, 4.9, 0)); S.cone(.15 * s, 1.1 * s, 6, 0xf08a2c, f(0, 4.9, 1.2), [Math.PI / 2, 0, -a]); for (const q of [-1, 1]) { S.ball(.12 * s, 0x1c1a22, f(q * .3, 5.15, .76), [1, 1, 1], [5, 4]); S.cyl(.06 * s, .09 * s, 2 * s, 4, 0x6a4630, f(q * 1.7, 3.8, 0), [0, a, q * -1.1]); } for (let i = 0; i < 3; i++) S.ball(.13 * s, 0x1c1a22, f(0, 2.8 + i * .45, 1.1 - Math.abs(i - 1) * .06), [1, 1, 1], [5, 4]); S.cyl(.95 * s, .95 * s, .36 * s, 9, c, f(0, 4.15, 0)); S.box(.36 * s, 1.2 * s, .2 * s, c, f(.5, 3.6, 1), [0, a, 0]); S.cyl(1 * s, 1 * s, .14 * s, 10, 0x2a2c36, f(0, 5.6, 0)); S.cyl(.62 * s, .66 * s, 1.1 * s, 10, 0x2a2c36, f(0, 6.15, 0)); S.cyl(.68 * s, .68 * s, .24 * s, 10, c, f(0, 5.8, 0)); };
  const shed = (x, y, z, a) => { const f = loc(x, y, z, a, 1), c = pick([0x4a8a78, 0xc8503c, 0x4a74b0, 0xd8a840]), R = [0, a, 0]; S.box(8, 6.5, 7, c, f(0, 3.2, 0), R); for (let i = -3; i <= 3; i++) S.box(.14, 6.4, .1, 0xf4f0e4, f(i * 1.1, 3.2, 3.52), R); b("roof").box(9, 3.4, 8.4, 0xffffff, f(0, 8.1, 0), R, [.04, 1]); S.box(9.4, 3.1, 8.8, W0, f(0, 8.7, 0), R, [.04, 1]); S.box(2.4, 4.6, .3, 0x6a4630, f(-1.6, 2.3, 3.6), R); GL.box(2, 1.7, .3, 0xffd880, f(2, 4, 3.6), R); S.box(2.3, .3, .5, W0, f(2, 3, 3.7), R); };
  const bed = (x, y, z, a) => { const f = loc(x, y, z, a, 1), R = [0, a, 0]; S.box(7, 1.2, 3.6, 0x8a5a38, f(0, .5, 0), R); S.box(6.5, .3, 3.1, W0, f(0, 1.1, 0), R); for (let i = -2; i <= 2; i++) for (const q of [-.8, .8]) if (r() < .85) { const p = f(i * 1.3, 1.45, q); if ((i + (q > 0)) & 1) { S.ball(.55, 0x6cb45c, p, [1, .8, 1], [7, 5]); S.ball(.42, W0, [p[0], p[1] + .22, p[2]], [1, .6, 1], [6, 4]); } else { S.cone(.24, 1.1, 5, 0xf08a2c, [p[0], p[1] - .3, p[2]], [Math.PI, 0, 0]); S.cone(.4, .9, 5, 0x4ea53a, [p[0], p[1] + .45, p[2]]); } } };
  const canes = (x, y, z, a) => { const f = loc(x, y, z, a, 1); for (let i = -2; i <= 2; i++) for (const q of [-1, 1]) S.cyl(.09, .09, 6, 4, 0xc8a068, f(i * 1.5, 2.8, q * .8), [Math.cos(a) * -q * .27, 0, Math.sin(a) * q * .27]); S.box(6.8, .2, .2, W0, f(0, 5.6, 0), [0, a, 0]); };
  const gnome = (x, y, z, s, a) => { const f = loc(x, y, z, a, s); S.cyl(1.2 * s, 1.5 * s, 2.4 * s, 8, 0x2f6fd0, f(0, 1.4, 0)); S.cyl(1.25 * s, 1.25 * s, .5 * s, 8, 0xee483a, f(0, 2.5, 0)); S.ball(1.05 * s, 0xf3b88c, f(0, 3.1, 0)); S.ball(.95 * s, 0xfaf6ec, f(0, 2.4, .5), [1, 1.2, .8]); S.ball(.32 * s, 0xe8876a, f(0, 3.1, 1.05)); S.cone(1.15 * s, 2.8 * s, 8, 0x2f9a4a, f(0, 5, 0)); S.cyl(1.2 * s, 1.25 * s, .5 * s, 8, W0, f(0, 3.8, 0)); S.ball(.4 * s, W0, f(0, 6.4, 0)); for (const q of [-.4, .4]) S.ball(.17 * s, 0x1c1a22, f(q, 3.4, .92), [1, 1, 1], [5, 4]); };
  for (let i = 0; i < 330; i++) { const x = X0 + r() * NX * GS, z = Z0 + r() * NZ * GS, s = .8 + r() * 1; if (!free(x, z, 13) || lake.k(x, z) < 1.4) continue; const y = hh(x, z) - .4; r() < .82 ? pine(x, y, z, s) : bare(x, y, z, s); }
  for (let i = 0; i < N; i += 5) for (const sd of [-1, 1]) { const p = P[i]; if (p.gap || p.ice || r() < .2 || (i > t0 - 8 && i < t1 + 8)) continue; const l = sd * (p.hw + (sd < 0 ? p.sl : p.sr) + 5.5 + r() * 5), [x, , z] = v3(p, l, 0); if (!free(x, z, 5) || lake.k(x, z) < 1.15) continue; const y = p.y - 1.3, k = r(), a = Math.atan2(-l * p.rx, -l * p.rz); k < .3 ? bed(x, y, z, a) : k < .42 ? canes(x, y, z, a) : k < .6 ? snowman(x, y, z, .75 + r() * .3, a) : k < .72 ? shed(x, y, z, a) : k < .84 ? gnome(x, y, z, .8 + r() * .3, a) : pine(x, y, z, .8 + r() * .4); }
  // snowmen skate on the pond, out of reach
  for (const [s, l, a] of [[13.15, -30, 1], [13.5, 29, -1.2], [14.2, -33, 2], [14.4, 30, -.6]]) { const p = P[T.iu(s)], [x, , z] = v3(p, l, 0); snowman(x, -1.9, z, .9, a); }
  { const p = P[T.iu(8.2)], [x, , z] = v3(p, 42, 0); snowman(x, hh(x, z) - 1, z, 5.2, Math.atan2(P[T.iu(7.3)].x - x, P[T.iu(7.3)].z - z)); } // the big one
  // fairy lights between posts along the start straight
  for (const [u0, u1] of [[16.7, 17.95], [.1, 1.5]]) for (const sd of [-1, 1]) for (let i = T.iu(u0); i + 7 < T.iu(u1); i += 7) { const f = j => { const p = P[j]; return v3(p, sd * (p.hw + (sd < 0 ? p.sl : p.sr) + .9), p.y); }, a = f(i), c = f(i + 7); for (const q of [a, c]) { S.cyl(.14, .2, 7, 5, 0x6a4630, [q[0], q[1] + 3.4, q[2]]); S.ball(.34, W0, [q[0], q[1] + 7, q[2]], [1, .7, 1], [6, 4]); } for (let k = 1; k < 8; k++) { const t = k / 8; GL.ball(.26, HOT[(k + i) % 5], [lerp(a[0], c[0], t), lerp(a[1], c[1], t) + 6.6 - Math.sin(t * Math.PI) * 1.5, lerp(a[2], c[2], t)], [1, 1.2, 1], [5, 4]); } }
  return null;
}

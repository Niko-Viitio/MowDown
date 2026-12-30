// Mow Down: rules, driving, bots, sync, HUD and menus.
const $ = id => document.getElementById(id), GRAV = 30;
const store = { get(k, d) { try { return localStorage.getItem("mowdown-" + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("mowdown-" + k, v); } catch {} } };
const renderer = new THREE.WebGLRenderer({ canvas: $("c"), antialias: false, powerPreference: "high-performance" }); renderer.autoClear = false; renderer.setPixelRatio(1);
const scene = new THREE.Scene(); scene.add(Parts.mesh);
// tracks are light, so all are kept; the scenery is heavy, so only the current map's is built
const MAPS3D = LEVELS.map(D => ({ D, t: makeTrack(D), g: null, w: null }));
function unload(m) { scene.remove(m.g); m.g.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !SHARED.has(o.material)) { const x = o.material.uniforms?.map?.value; if (x?.isCanvasTexture) x.dispose(); o.material.dispose(); } }); m.g = m.w = null; m.D.skyThing = null; }
const SHARED = new Set(Object.values(MAT));
const cams = [0, 1].map(() => new THREE.PerspectiveCamera(64, 1.6, .3, 1600));
let T, LEN, world, Grass, LV = -1;
function setLevel(i) { if (i === LV) return; if (LV >= 0) unload(MAPS3D[LV]); LV = i; const m = MAPS3D[i]; m.g = new THREE.Group(); m.w = buildWorld(m.g, m.t); scene.add(m.g); for (const c of cams) c.und = undefined; T = m.t; LEN = T.N; world = m.w; Grass = world.Grass; U.uFog.value.set(m.D.fog); U.uFogR.value.set(...(m.D.fogR || [110, 430])); U.uMood.value.set(...(m.D.mood || [1, 1, 1])); }
const Opt = { char: clamp(+store.get("char", 0) | 0, 0, 7), char2: 5, laps: 3, diff: 1, cup: [0, 3, 4, 6].includes(+store.get("cup", 3)) ? +store.get("cup", 3) : 3, name: store.get("name", ""), lv: clamp(+store.get("level", 0) | 0, 0, LEVELS.length - 1) };

// ---- portraits, drawn from the real models
const FACES = (() => { const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, 1, .1, 20); c.position.set(.75, .3, 3.9); c.lookAt(0, .1, 0); renderer.setSize(80, 80, false); const snap = U.uSnap.value.clone(); U.uSnap.value.set(400, 400);
  const a = CHARS.map(ch => { const m = headGB(ch).mesh(); s.add(m); renderer.setClearColor(new THREE.Color(ch.kart).lerp(new THREE.Color(0xffffff), .35)); renderer.clear(); renderer.render(s, c); const u = renderer.domElement.toDataURL(); s.remove(m); return u; }); U.uSnap.value.copy(snap); return a; })();
// menu pictures come from shots.js. If a level's data has changed since they were taken, its picture is drawn afresh.
const shotKey = D => { const { skyThing, vol, ...d } = D; let h = 7; for (const c of JSON.stringify(d) + D.setup) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return D.name + h; };
const SHOTS = MAPS3D.map((m, i) => { const k = shotKey(m.D); if (window.MOW_SHOTS?.[k]) return window.MOW_SHOTS[k]; setLevel(i); const c = new THREE.PerspectiveCamera(62, 16 / 9, .3, 1600), [s, l, u, a] = m.D.view, q = T.pt(s, l, u), w = T.pt(s + a, 0, 2.5); renderer.setSize(320, 180, false); U.uSnap.value.set(160, 90); c.position.set(...q); c.lookAt(...w); world.sky.position.copy(c.position); world.anim(0, 0); world.bales(0); world.hazards(0, 0); mood(c, c.position.y); renderer.setClearColor(U.uFog.value); renderer.clear(); renderer.render(scene, c); return renderer.domElement.toDataURL("image/jpeg", .9); });
setLevel(Opt.lv);

// ---- game state
const G = { karts: [], t: 0, on: false, attract: true, paused: false, laps: 3, diff: 1, locals: [], rockets: [], rakes: [], patches: [], hives: [], moles: [], rex: null, order: [], fx: [], raceId: "" };
const S = { net: null, host: false, hs: null, code: "", joined: 0, seen: {}, ev: [], evn: 1, evT: [], np: 1 }; // session
const me = () => S.net ? S.net.id : "me";
const isBot = k => !k.owner, mine = k => k.owner ? k.owner === me() : (S.host || G.attract);

function mkKart(i, slot, g = i) { // g: place on the starting grid, 0 at the front
  const m = makeKart(slot[3]); scene.add(m.G, m.sh); const row = Math.floor(g / 2), s = LEN - 4 - row * 3.4 - (g & 1) * 1.6, lat = g & 1 ? 3.6 : -3.6, q = T.at(s);
  return { i, owner: slot[0], lp: slot[1], name: slot[2], ch: slot[3], m, x: q.x + q.rx * lat, z: q.z + q.rz * lat, y: q.y, yaw: Math.atan2(q.tx, q.tz), mv: Math.atan2(q.tx, q.tz), sp: 0, vy: 0, vyG: 0, s, lat, q, prog: s - LEN, ground: true, airT: 0, hop: false, armed: false,
    drift: 0, meter: 0, chain: 0, slideKey: "", boost: 0, shield: 0, ju: false, inv: 0, st: 0, stT: 0, item: 0, roll: 0, clov: 0, kos: 0, fin: 0, steer: 0, cutT: 0, px: 0, pz: 0, vis: 0, pitch: 0, rollA: 0, squash: 0, pa: false, pb: false, pi: false, lane: (i % 3 - 1) * 3, trick: 0, trT: 0, trN: 0, aiT: 2 + Math.random() * 3, aiB: 3, hopCd: 6 + Math.random() * 3, stompCd: 0, bees: 0, beeHop: 0, beeJu: 0, beeBy: -1, big: 0, bigS: 0, cloak: 0, sqT: 0, gasT: 0, net: null, I: { steer: 0 }, flags: 0, rank: i + 1, lastLap: 0 };
}
// underground it is dark, close and dry; each camera fades between the two moods by its own height
function mood(c, y) { const D = T.D; if (!D.deep) return; const w = smooth(-5, -13, y); c.und = c.und === undefined ? w : lerp(c.und, w, .09); const u = c.und, a = D.mood, e = D.deep; U.uFog.value.set(D.fog).lerp(new THREE.Color(e.fog), u); U.uMood.value.set(...a.map((v, i) => lerp(v, e.mood[i], u))); U.uFogR.value.set(lerp(D.fogR[0], e.fogR[0], u), lerp(D.fogR[1], e.fogR[1], u)); if (world.wx) world.wx.visible = u < .4; }
const statOf = k => TYPES[CHARS[k.ch].type];
function clearRace() { for (const k of G.karts) scene.remove(k.m.G, k.m.sh); for (const r of G.rockets) scene.remove(r.m); for (const r of G.rakes) scene.remove(r.m); for (const p of G.patches) dropPatch(p); for (const h of G.hives) scene.remove(h.m, h.sw); for (const m of G.moles) scene.remove(m.m); G.moles = []; G.rex = null; if (world?.rex) world.rex.visible = false; for (const f of G.fx) scene.remove(f.m); G.patches = []; G.hives = []; G.karts = []; G.rockets = []; G.rakes = []; G.fx = []; }
function startRace(hs, attract) {
  clearRace(); setLevel(clamp(hs.m | 0, 0, LEVELS.length - 1)); Grass.reset(); T.crates.forEach(c => c.t = 0); T.clovers.forEach(c => c.t = 0); T.secrets.forEach(c => c.open = c.awake = false); T.crocs.forEach(c => { c.age = 99; c.tg = -1; });
  if (attract) Snd.menu(); else Snd.song(LV); G.attract = !!attract; G.raceId = hs.id; G.t = hs.t; G.laps = hs.lp; G.diff = hs.d; G.on = true; G.paused = false; G.cd = 9; G.doneT = 0; G.watch = null; $("res").classList.remove("left"); G.karts = hs.sl.map((s, i) => { const k = mkKart(i, s, hs.cup?.grid ? hs.cup.grid.indexOf(i) : i); if (s[0] === me() && s[4] != null) dropIn(k, s[4]); return k; }); refreshLocals();
  document.body.classList.toggle("racing", !attract); $("menu").hidden = !attract; $("huds").hidden = !!attract; $("res").hidden = true; $("feed").replaceChildren(); if (hs.cup && !attract) feed(`Cup race ${hs.cup.i} of ${hs.cup.n}`);
  $("touch").hidden = !(!attract && matchMedia("(pointer:coarse)").matches); document.body.classList.toggle("touch", !$("touch").hidden);
}
function refreshLocals() { G.locals = G.attract ? [] : G.karts.filter(k => k.owner === me()).sort((a, b) => a.lp - b.lp); document.body.classList.toggle("split", G.locals.length > 1); buildHuds(); G.camS = [{}, {}]; }
function attract() { const sl = CHARS.map((c, i) => ["", 0, c.n, i]); startRace({ id: "attract", m: Opt.lv, t: 0, lp: 99, d: 1, sl }, true); G.karts.forEach((k, i) => { k.sp = 24; }); }

// ---- session: slots, host election, publishing
const people = () => S.net.peers().filter(q => q.p && typeof q.p.n === "string");
const cleanName = (n, d = "Racer") => String(n || d).replace(/[^\p{L}\p{N} _.\-']/gu, "").slice(0, 12) || d;
function openSession(net, code) { S.net = net; S.code = code; S.host = net instanceof Net.SoloLink; S.hs = null; S.joined = performance.now(); S.seen = {}; S.ev = []; S.evT = []; net.set({ n: cleanName(Opt.name, CHARS[Opt.char].n), c: Opt.char, np: S.np, c2: Opt.char2, h: 0, ev: [], st: [], hs: null }); net.peers(); }
function closeSession() { if (S.net) S.net.leave(); S.net = null; S.hs = null; S.host = false; S.code = ""; Net.lobby?.set({ rm: null }); }
function makeSlots() {
  const hum = []; for (const q of people()) { hum.push([q.id, 0, cleanName(q.p.n), q.p.c & 7]); if (q.p.np === 2) hum.push([q.id, 1, "Player 2", q.p.c2 & 7]); }
  hum.length = Math.min(hum.length, 8); const used = new Set(hum.map(h => h[3])), free = CHARS.map((_, i) => i).filter(i => !used.has(i)); const sl = []; while (sl.length + hum.length < 8) { const c = free.length ? free.shift() : sl.length; sl.push(["", 0, CHARS[c].n, c]); } return [...sl, ...hum];
}
// ---- cups: a run of 3, 4 or 6 levels, none of them twice. The eight slots stay as they are for the whole cup, so points are kept per
// slot (hs.cup.pts), and the next race lines up in the order the last one ended (hs.cup.grid, winner in front). When a race is settled its order goes into hs.cup.last; after the final one hs.cup.over puts up the standings.
const PTS = [10, 8, 6, 5, 4, 3, 2, 1], STAND_T = 8;
const cupNow = () => !G.attract && S.hs?.id === G.raceId && S.hs.cup || null, cupOver = () => !!cupNow()?.over, lastRace = c => !!c && c.i >= c.n;
const standings = c => c.pts.map((_, i) => i).sort((a, b) => c.pts[b] - c.pts[a] || (c.last ? c.last.indexOf(a) - c.last.indexOf(b) : a - b));
function lockCup() { const c = S.hs.cup; if (!c || c.last) return; c.last = G.order.map(k => k.i); c.last.forEach((i, j) => c.pts[i] += PTS[j]); }
function keepSlots(old) { // same line-up again: leavers' mowers go to bots, and anyone without a mower gets the lowest-placed bot's
  const P = people(), ids = new Set(P.map(q => q.id)), sl = old.sl.map(s => [ids.has(s[0]) ? s[0] : "", s[1], s[2], s[3]]), low = standings(old.cup).reverse();
  for (const q of P) for (let k = 0; k < (q.p.np === 2 ? 2 : 1); k++) if (!sl.some(s => s[0] === q.id && s[1] === k)) { const i = low.find(i => !sl[i][0]); if (i !== undefined) sl[i] = [q.id, k, k ? "Player 2" : cleanName(q.p.n), (k ? q.p.c2 : q.p.c) & 7]; } return sl;
}
function cleanCup(c) { if (!c || !Array.isArray(c.pts) || !Array.isArray(c.used)) return null; const order = a => Array.isArray(a) && a.length === 8 && new Set(a).size === 8 && a.every(i => Number.isInteger(i) && i >= 0 && i < 8) ? a : null; return { n: clamp(c.n | 0, 1, 6), i: clamp(c.i | 0, 1, 6), used: c.used.slice(0, 6).filter(i => LEVELS[i]), pts: Array.from({ length: 8 }, (_, i) => clamp(c.pts[i] | 0, 0, 99)), last: order(c.last), grid: order(c.grid), over: c.over ? 1 : 0 }; }
function hostStart(next) { const old = next && S.hs?.cup ? S.hs : null, cup = old ? { ...old.cup, i: old.cup.i + 1, used: [...old.cup.used, Opt.lv], grid: old.cup.last, last: null } : !next && Opt.cup ? { n: Opt.cup, i: 1, used: [Opt.lv], pts: Array(8).fill(0), last: null, over: 0 } : null;
  S.finAt = S.vl = 0; S.hs = { cup, id: Math.random().toString(36).slice(2, 8), ph: 1, t: -4.2, m: Opt.lv, lp: Opt.laps, d: Opt.diff, sl: old ? keepSlots(old) : makeSlots(), vo: lastRace(cup) ? [] : ballot(Opt.lv, cup?.used), vt: null }; startRace(S.hs); }

// ---- map vote. The host draws three maps (hs.vo) and runs the clock (hs.vt, seconds left, null until everyone is in).
// Each browser publishes its own vote as [race id, map], so it can change its mind until the clock runs out.
const VOTE_T = 15;
function ballot(m, used = []) { const a = LEVELS.map((_, i) => i).filter(i => i !== m && !used.includes(i)); for (let i = a.length; --i > 0;) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 3); }
const voters = m => people().filter(q => Array.isArray(q.p.v) && q.p.v[0] === S.hs.id && q.p.v[1] === m);
const racing = () => G.karts.filter(k => k.owner && !k.fin); // people still on the track
function castVote(m) { if (!S.net || !S.hs?.vo?.includes(m)) return; S.net.set({ v: [S.hs.id, m] }); Snd.ui(); drawVote(); }
function endVote() { lockCup(); if (lastRace(S.hs.cup)) { S.hs.cup.over = 1; S.hs.vt = null; return; } const n = S.hs.vo.map(m => voters(m).length), top = Math.max(...n), best = S.hs.vo.filter((_, i) => n[i] === top); Opt.lv = best[Math.floor(Math.random() * best.length)]; Opt.laps = S.hs.lp; Opt.diff = S.hs.d; segs.forEach(f => f()); markLevel(); hostStart(true); } // a tie, or no votes at all, is drawn by lot
function voteClock(now) {
  const hs = S.hs; if (hs.cup?.over) return; S.finAt = G.karts.some(k => k.owner) && !racing().length ? S.finAt || now : 0; const home = S.finAt && now - S.finAt > 2600; if (home) lockCup();
  if (hs.vt === null) { if (home) { hs.vt = lastRace(hs.cup) ? STAND_T : VOTE_T; S.vl = now; } } // the pause lets the last one home see the full 15 seconds
  else { hs.vt = Math.max(0, hs.vt - Math.min(1, (now - (S.vl || now)) / 1000)); S.vl = now; if (!hs.vt) endVote(); }
}
function session(now) {
  if (!S.net) return; const P = people(), id = me(); if (id == null) return;
  if (!(S.net instanceof Net.SoloLink)) {
    const claim = P.filter(q => q.p.h && q.id !== id).map(q => q.id).sort();
    if (S.host) { if (claim.length && claim[0] < id) { S.host = false; S.net.set({ h: 0, hs: null }); } }
    else if (!claim.length && now - S.joined > 2500 && P.map(q => q.id).sort()[0] === id) { S.host = true; S.net.set({ h: 1 }); }
    if (!S.host && claim.length) { const hs = P.find(q => q.id === claim[0]).p.hs;
      if (hs && Array.isArray(hs.sl) && (hs.sl.length === 8 || !hs.ph) && hs !== S.lastHs) { S.lastHs = hs; const h = { id: String(hs.id), ph: hs.ph | 0, m: clamp(hs.m | 0, 0, LEVELS.length - 1), t: +hs.t || 0, lp: clamp(hs.lp | 0, 1, 9), d: clamp(hs.d | 0, 0, 2), sl: hs.sl.map(s => [String(s[0]), s[1] | 0, cleanName(s[2]), s[3] & 7, Number.isFinite(s[4]) ? s[4] : null]), vo: (Array.isArray(hs.vo) ? hs.vo : []).slice(0, 3).filter(i => LEVELS[i]), vt: Number.isFinite(hs.vt) ? hs.vt : null, cup: cleanCup(hs.cup) }; S.hs = h;
        if (h.ph === 1) { if (h.id !== G.raceId) startRace(h); else { const d = h.t - G.t; G.t += Math.abs(d) > .6 ? d : d * .06; applySlots(h.sl); } } } }
  }
  if (S.host && S.hs?.ph === 1 && G.raceId === S.hs.id) { // keep slots honest: leavers become bots, newcomers take over a bot
    const ids = new Set(P.map(q => q.id)); let ch = false; for (const s of S.hs.sl) if (s[0] && !ids.has(s[0])) { s[0] = ""; ch = true; }
    if (now - S.joined > 3000 && !S.hs.cup?.over) for (const q of P) for (let k = 0; k < (q.p.np === 2 ? 2 : 1); k++) if (!S.hs.sl.some(s => s[0] === q.id && s[1] === k)) { const b = G.karts.filter(x => isBot(x) && !x.fin).sort((a, b) => b.rank - a.rank)[0]; if (b) { S.hs.sl[b.i] = [q.id, k, k ? "Player 2" : cleanName(q.p.n), (k ? q.p.c2 : q.p.c) & 7, Math.round(b.prog)]; ch = true; applySlots(S.hs.sl); } }
    if (ch) applySlots(S.hs.sl); S.hs.t = G.t; voteClock(now);
  }
  // hear everyone else
  for (const q of P) { if (q.id === id) continue; const ev = Array.isArray(q.p.ev) ? q.p.ev : []; if (!(q.id in S.seen)) S.seen[q.id] = ev.reduce((a, e) => Math.max(a, +e[0] || 0), 0);
    if (q.p.r === G.raceId) { for (const e of ev) if (e[0] > S.seen[q.id]) { S.seen[q.id] = e[0]; onEvent(e[1], e.slice(2)); }
      if (Array.isArray(q.p.st) && q.p.st !== q._s) for (const a of q.p.st) { const k = G.karts[a[0]]; if (k && !mine(k) && (k.owner === q.id || (!k.owner && q.p.h)) && k.netRaw !== a && a.every(Number.isFinite)) { k.netRaw = a; netState(k, a); } } } }
  // publish
  if (now - (S.pub || 0) > 45) { S.pub = now; while (S.evT.length && now - S.evT[0] > 2500) { S.evT.shift(); S.ev.shift(); }
    const o = { r: G.raceId, ev: S.ev.slice(-14), h: S.host ? 1 : 0, st: G.attract ? [] : G.karts.filter(mine).map(pack) }; o.hs = S.host ? S.hs?.ph === 1 ? S.hs : { id: "", ph: 0, t: 0, m: Opt.lv, lp: Opt.laps, d: Opt.diff, cn: Opt.cup, sl: [] } : null; S.net.set(o); }
}
function applySlots(sl) { let ch = false; sl.forEach((s, i) => { const k = G.karts[i]; if (k && (k.owner !== s[0] || k.lp !== s[1])) { const was = mine(k); k.owner = s[0]; k.lp = s[1]; k.name = s[2]; if (k.ch !== s[3]) { scene.remove(k.m.G, k.m.sh); k.ch = s[3]; k.m = makeKart(k.ch); scene.add(k.m.G, k.m.sh); } if (!was && mine(k) && s[0] && s[4] != null) dropIn(k, s[4]); else if (!was && mine(k)) { k.sp = Math.hypot(k.nvx || 0, k.nvz || 0); k.mv = k.yaw; k.net = null; } ch = true; } }); if (ch && !G.attract) refreshLocals(); }
// a late joiner takes over a bot where it was
function dropIn(k, prog) { const s = ((prog % LEN) + LEN) % LEN, q = T.at(s); const l0 = T.push(s, 0, 3); Object.assign(k, { prog, s, lat: l0, q, x: q.x + q.rx * l0, z: q.z + q.rz * l0, y: T.height(q, l0) + 4, vy: 0, ground: false, launched: true, sp: 24, inv: 2.5, st: 0, net: null, yaw: Math.atan2(q.tx, q.tz) }); k.mv = k.yaw; }
const r2 = v => Math.round(v * 100) / 100;
function pack(k) { const f = (k.ground ? 1 : 0) | (k.boost > 0 ? 2 : 0) | (k.shield > 0 ? 4 : 0) | (k.cutT > 0 ? 8 : 0) | (k.inv > 0 ? 16 : 0) | (k.drift < 0 ? 32 : 0) | (k.drift > 0 ? 64 : 0) | k.trick << 7 | (k.bees > 0 ? 512 : 0) | (k.big > 0 ? 1024 : 0) | (k.cloak > 0 ? 2048 : 0) | (k.lat > 500 ? 4096 : 0); return [k.i, r2(k.x), r2(k.y), r2(k.z), r2(k.yaw), r2(Math.sin(k.mv) * k.sp), r2(k.vy), r2(Math.cos(k.mv) * k.sp), r2(k.prog), f, r2(k.steer), k.st, k.kos, r2(k.fin), k.clov]; }
function netState(k, a) { const n = k.net = { x: a[1], y: a[2], z: a[3], yaw: a[4], vx: a[5], vy: a[6], vz: a[7], prog: a[8], t: performance.now() }; k.nvx = n.vx; k.nvz = n.vz; k.sp = Math.hypot(n.vx, n.vz); const f = a[9]; k.ground = !!(f & 1); k.boost = f & 2 ? .2 : 0; k.shield = f & 4 ? 1 : 0; k.cutT = f & 8 ? .1 : 0; k.inv = f & 16 ? .2 : 0; k.drift = f & 32 ? -1 : f & 64 ? 1 : 0; const tr = f >> 7 & 3; if (tr !== k.trick) { k.trick = tr; k.trT = 0; } k.bees = f & 512 ? .3 : 0; k.big = f & 1024 ? .3 : 0; k.cloak = f & 2048 ? .3 : 0; k.steer = clamp(a[10], -1, 1); n.cut = !!(f & 4096); if (k.st !== a[11]) { k.st = a[11] | 0; k.stT = 0; } k.kos = a[12] | 0; k.fin = a[13]; k.clov = a[14] | 0; }
function remote(k, dt) { const n = k.net; if (!n) return; const age = Math.min(.3, (performance.now() - n.t) / 1000), tx = n.x + n.vx * age, tz = n.z + n.vz * age; k.stT += dt; k.trT += dt; const far = (tx - k.x) ** 2 + (tz - k.z) ** 2 > 150, f = far ? 1 : 1 - Math.exp(-13 * dt);
  k.x = lerp(k.x + n.vx * dt, tx, f); k.z = lerp(k.z + n.vz * dt, tz, f); const oy = k.y, sw = n.cut !== k.lat > 500; if (sw) k.lat = n.cut ? CUT : 0; const pr = T.project(k.x, k.z, far || sw ? ((n.prog % LEN) + LEN) % LEN : k.s, k.lat); k.s = pr.s; k.lat = pr.lat; k.q = pr.q; const g = T.height(k.q, k.lat); if (k.ground) k.y = lerp(k.y, g, 1 - Math.exp(-20 * dt)); else k.y = Math.max(q0(g, k), lerp(k.y, n.y + n.vy * age - 15 * age * age, 1 - Math.exp(-16 * dt))); k.vy = (k.y - oy) / dt; k.yaw += wrapA(n.yaw - k.yaw) * f; k.mv = k.sp > 1 ? Math.atan2(n.vx, n.vz) : k.yaw; k.prog = n.prog; }
const q0 = (g, k) => k.q.gap ? -1e3 : g;

// ---- events: shared, small, applied once by everyone
function emit(type, ...a) { S.ev.push([S.evn++, type, ...a]); S.evT.push(performance.now()); onEvent(type, a); }
const camNear = (x, z) => (G.watch ? [G.watch] : G.locals).some(k => (k.x - x) ** 2 + (k.z - z) ** 2 < 3600);
function onEvent(type, a) {
  const K = G.karts;
  if (type === "rake") { const [id, x, y, z, s, lat, yaw, ju, ow] = a; if (![x, y, z, s, lat, yaw].every(Number.isFinite)) return; const m = new THREE.Mesh(RAKE, MAT.white); m.position.set(x, y, z); m.rotation.y = yaw; if (ju) m.scale.setScalar(1.35); scene.add(m); G.rakes.push({ id, x, y, z, s, lat, ju, ow, m, age: 0 }); if (camNear(x, z)) Snd.tick(); }
  else if (type === "rocket") { const [id, s, lat, tg, ow, ju] = a; if (!Number.isFinite(s) || !Number.isFinite(lat)) return; const m = new THREE.Mesh(ROCKET, MAT.white); scene.add(m); G.rockets.push({ id, s, lat, tg, ow, ju, m, age: 0, y: null }); if (camNear(...T.pt(s, lat).filter((v, i) => i !== 1))) Snd.rocket(); }
  else if (type === "croc") { const c = T.crocs[a[0]], k = K[a[1]]; if (!c || !k || c.age < CROC_BUSY - .5 || !Number.isFinite(a[2]) || !Number.isFinite(a[3])) return; c.age = 0; c.tg = k.i; c.ds = clamp(a[2], -4, 4); c.tl = clamp(a[3], c.lat - 10.5, c.lat + 10.5); const p = T.pt(c.s, c.lat, .2); if (camNear(p[0], p[2])) Snd.growl(); }
  else if (type === "smash") { const c = T.secrets[a[0]]; if (!c?.smash || c.open) return; c.open = true; const q = T.at(c.s0), l = c.side * (q.hw + (c.side < 0 ? q.sl : q.sr)); for (const u of [-5, 0, 5]) Parts.burst(q.x + q.rx * l + q.tx * u, q.y + 1.6, q.z + q.rz * l + q.tz * u, 22, c.leaf, 12, .9, 1.1, 20); if (camNear(q.x, q.z)) { Snd.boom(); Snd.thud(.6); } }
  else if (type === "unrake") { const i = G.rakes.findIndex(r => r.id === a[0]); if (i >= 0) { const r = G.rakes[i]; scene.remove(r.m); G.rakes.splice(i, 1); Parts.burst(r.x, r.y + .5, r.z, 10, [0xc88a4c, 0xe23a2e], 7, .35, .6); if (camNear(r.x, r.z)) Snd.rake(); } }
  else if (type === "blow") { const [i, x, y, z, ju] = a, by = K[i]; if (!by || ![x, y, z].every(Number.isFinite)) return; gust(x, y, z, ju); if (camNear(x, z)) Snd.blow();
    for (const o of K) { if (o === by || !mine(o) || o.st === 3 || o.inv > 0 || o.big > 0 || o.cloak > 0) continue; const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz) || .1; if (d > blowR(ju) || Math.abs(o.y - y) > 7) continue; if (o.shield > 0) { o.shield = 0; if (G.locals.includes(o)) { Snd.fizzle(); pop(o, "Blocked!", .8); } continue; }
      o.px += dx / d * 42; o.pz += dz / d * 42; o.sp *= .5; o.drift = o.meter = o.boost = 0; if (o.ground) { o.ground = false; o.hop = false; o.airT = 0; o.vy = 7; } if (G.locals.includes(o)) pop(o, "Blown away!", 1.2, "#ff8a70"); if (G.locals.includes(by)) pop(by, `Blew ${o.name} away!`, 1.2, "#ffd21f"); } }
  else if (type === "mole") { const [id, p, lat, tg, ow, ju] = a; if (!K[tg] || !K[ow] || !Number.isFinite(p) || !Number.isFinite(lat)) return; const m = new THREE.Mesh(MOLE, MAT.white); scene.add(m); G.moles.push({ id, p, p0: p, lat, tg, ow, ju, m, y: null, age: 0, done: new Set([ow]), rum: 0 }); if (camNear(K[ow].x, K[ow].z)) Snd.mole(.5); }
  else if (type === "moletg") { const m = G.moles.find(m => m.id === a[0]); if (m && K[a[1]]) m.tg = a[1]; }
  else if (type === "moleend") { const m = G.moles.find(m => m.id === a[0]); if (m) m.over = true; }
  else if (type === "back") { const [id, s, lat, tg, ow, dir] = a, r = G.rockets.find(r => r.id === id); if (r && K[tg] && Number.isFinite(s) && Number.isFinite(lat)) { r.s = s; r.lat = lat; r.tg = tg; r.ow = ow; r.dir = dir < 0 ? -1 : 1; r.age = 0; } } // a gnome sent home
  else if (type === "fert") { const [id, s, lat, ju, ow] = a; if (Number.isFinite(s) && Number.isFinite(lat)) { addPatch(id, s, lat, ju, ow); const q = T.at(s); if (camNear(q.x, q.z)) Snd.grow(); } }
  else if (type === "hive") { const [id, s, lat, ds, tl, ow, ju] = a; if (![s, lat, ds, tl].every(Number.isFinite)) return; const h = newHive(id, s, lat, ow, ju); h.s0 = s; h.l0 = lat; h.ds = ds; h.tl = tl; const q = T.at(s); if (camNear(q.x, q.z)) Snd.hop(); }
  else if (type === "bees") { const [id, tg, s, lat, ow, ju] = a; if (!K[tg] || !Number.isFinite(s) || !Number.isFinite(lat)) return; const h = G.hives.find(h => h.id === id) || newHive(id, s, lat, ow, ju); h.ph = 2; h.age = 0; h.tg = tg; h.ow = ow; h.ju = ju; h.s = s; h.lat = lat; }
  else if (type === "stomp") { const v = K[a[0]], by = K[a[1]]; if (v && by && mine(v) && !(v.big > 0)) { if (v.shield > 0) { v.shield = 0; } else if (v.st !== 3 && v.inv <= 0) kill(v, by.i, "stomp"); } }
  else if (type === "ko") { const v = K[a[0]], by = K[a[1]], how = a[2]; if (!v) return; const verb = { stomp: "mowed down", rocket: "gnomed", rake: "raked", ram: "bounced", bees: "stung", mole: "undermined", foot: "", rock: "", rex: "", bale: "", mill: "", water: "", crab: "", tyre: "", burrow: "" }[how] ?? "got";
    if (by && by !== v && how === "stomp" && mine(by)) by.kos++;
    if (!G.attract) { feed(how === "water" ? T.D.lava ? `${v.name} fell in the lava` : `${v.name} went for a swim` : how === "foot" ? `${v.name} was ${T.D.hands ? "patted flat" : "stepped on"}` : how === "croc" ? `${v.name} was bitten by a crocodile` : how === "crab" ? T.D.frog ? `${v.name} was squashed by a frog` : `${v.name} got snapped by a crab` : how === "tyre" ? `${v.name} was walloped by the tyre` : how === "burrow" ? `${v.name} hit a mole` : how === "rock" ? `${v.name} caught a lava rock` : how === "rex" ? `${v.name} got chomped by the T. rex` : how === "bale" ? `${v.name} ${T.D.egg ? "got egged" : T.D.barrel ? "got barrelled" : T.D.ball ? "missed the shout of Fore" : T.D.logs ? "was flattened by a log" : T.D.marble ? "was bowled over by a marble" : "got baled"}` : how === "mill" ? `${v.name} got ${T.D.fan ? "caught in the fan" : T.D.diggers ? "scooped up by the digger" : "swatted by the windmill"}` : by && by !== v ? `${by.name} ${verb} ${v.name}` : `${v.name} found a rake`); for (const k of G.locals) { if (by === k && v !== k) pop(k, how === "stomp" ? `Mowed down ${v.name}!` : `${how === "bees" ? "Stung" : "Got"} ${v.name}!`, 1.4, "#ffd21f"); if (v === k) pop(k, { stomp: by ? `Mowed down by ${by.name}` : "Mowed down", rocket: "Gnomed!", rake: "Raked!", ram: "Bounced!", bees: `Bees! Hop ${BEE_HOPS} times in a row`, bale: T.D.egg ? "Egged!" : T.D.barrel ? "Barrelled!" : T.D.ball ? "Fore!" : T.D.logs ? "Logged!" : T.D.marble ? "Marbled!" : "Baled!", mole: "Moled!", foot: T.D.hands ? "Patted flat!" : "Stepped on!", croc: "Chomped!", crab: T.D.frog ? "Ribbit!" : "Snapped!", tyre: "Walloped!", burrow: "Mole!", rock: "Hot rock!", rex: "Chomped!", mill: T.D.fan ? "Fanned!" : T.D.diggers ? "Scooped!" : "Swatted!", water: T.D.lava ? "Toasted!" : "Splash!" }[how] || "Ouch!", 1.5, "#ff8a70"); } }
    const n = camNear(v.x, v.z); if (how === "stomp" || how === "foot") { deathFx(v); if (n) Snd.stomp(); } else if (how === "water" && T.D.lava) { Parts.burst(v.x, T.waterY + .8, v.z, 46, [0xffd040, 0xff7a20, 0xe23a1e, 0x3a2a2a], 14, .8, 1); if (n) Snd.boom(); } else if (how === "rock") { Parts.burst(v.x, v.y + 1, v.z, 36, [0xffb030, 0xff6a20, 0x4a3630], 13, .7, .9); if (n) Snd.boom(); } else if (how === "rex") { Parts.burst(v.x, v.y + 1.4, v.z, 24, [0xffffff, 0xffe14a, 0xe23a2e], 11, .5, .7); if (n) Snd.chomp(); } else if (how === "water") { Parts.burst(v.x, T.waterY + .5, v.z, 40, [0xd6f6fa, 0x54bedc, 0xffffff], 13, .8, .9); if (n) Snd.splash(); } else if (how === "rocket") { Parts.burst(v.x, v.y + 1, v.z, 34, [0xffd21f, 0xff6e1e, 0xffffff, 0x555560], 12, .9, .7); if (n) Snd.boom(); } else if (how === "mole") { Parts.burst(v.x, v.y + .6, v.z, 48, [0x8a5a34, 0x6e4626, 0xb07a48, 0x6ccc3c], 15, .7, 1, 22); if (n) Snd.boom(); } else if (how === "croc") { Parts.burst(v.x, v.y + 1, v.z, 30, [0x6a7a4a, 0xfffbe8, 0x5a7a3a], 11, .55, .8); if (n) Snd.chomp(); } else if (how === "crab" || how === "tyre" || how === "burrow") { Parts.burst(v.x, v.y + 1, v.z, 24, how === "crab" ? [0xecc684, 0xee5a34, 0xffffff] : how === "tyre" ? [0x3c3c44, 0xf4f0e4, 0xffe14a] : [0x8a5a34, 0x6e4626, 0x6ccc3c], 9, .45, .8); if (n) how === "crab" ? Snd.chomp() : how === "tyre" ? Snd.boing() : Snd.rake(); } else if (how === "bale" || how === "mill") { Parts.burst(v.x, v.y + 1, v.z, 26, T.D.egg ? [0xf6eed8, 0xffd040, 0x4a9ab0] : T.D.barrel ? [0x3f7f8c, 0xd8a83a, 0x9fe0f4] : T.D.ball ? [0xffffff, 0x8cd050, 0xd8e0ec] : [0xe8be5c, 0xc8963c, 0xfff0a8], 9, .45, .8); if (n) Snd.rake(); } else if (how === "bees") { Parts.burst(v.x, v.y + 1.5, v.z, 16, [0xffce28, 0x1c1a22, 0xffffff], 7, .3, .6, 4); if (n) Snd.bees(.25); } }
}
function deathFx(k) { const c = CHARS[k.ch]; Parts.burst(k.x, k.y + .8, k.z, 46, [c.kart, 0xffe14a, 0x33343e, 0x6ccc3c, 0xffffff], 14, .6, 1.1, 24); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(k.m.wheels[i].spin.geometry, MAT.white); m.position.set(k.x, k.y + 1, k.z); scene.add(m); const a = i / 4 * TAU + .5; G.fx.push({ m, vx: Math.cos(a) * 7 + (k.nvx || Math.sin(k.mv) * k.sp) * .4, vy: 9 + i, vz: Math.sin(a) * 7 + (k.nvz || Math.cos(k.mv) * k.sp) * .4, t: 1.8, g: k.y + .4 }); } }

// ---- fertilizer: a patch of tall grass on the road, mown cell by cell by whoever drives through
const ROW = 1.2;
function addPatch(id, s, lat, ju, ow) {
  const s0 = Math.floor(s), Q0 = T.at(s, lat), c0 = Q0.c0 || 0, hw = Q0.hw, fk = T.isleAt(s)?.fork, w = ju && !fk ? hw - .3 : ju ? 5 : 4, c = fk ? lat : ju ? c0 : c0 + clamp(lat - c0, Math.min(0, 4 - hw), Math.max(0, hw - 4)), rows = [], n = ju ? 15 : 9; for (let i = 0; i < 26 && rows.length < n; i++) if (!T.at(s0 - i, lat).gap && (T.at(s0 - i, lat).c0 || 0) === c0) rows.push(T.W(s0 - i));
  if (!rows.length) return; const cells = new Map(), list = [], cols = Math.floor(w * 2 / ROW);
  for (const r of rows) for (let j = 0; j < cols; j++) { const l = c - w + (j + .5) * ROW, e = { cut: 0, i: list.length }; cells.set(r * 64 + j, e); for (let q = 0; q < 2; q++) { const ss = r + Math.random(), ll = l + (Math.random() - .5) * .9, o = T.at(ss, lat); list.push({ e, x: o.x + o.rx * ll, y: o.gap ? -99 : T.height(o, ll) - .05, z: o.z + o.rz * ll, a: Math.random() * TAU, s: 1 + Math.random() * .5 }); } }
  const m = new THREE.InstancedMesh(world.tuft, MAT.tuft, list.length), col = new THREE.Color(); m.frustumCulled = false; list.forEach((t, i) => m.setColorAt(i, col.setRGB(.95 + Math.random() * .3, 1.12, .55))); scene.add(m);
  const p = { id, ow, c, w, ju, cols, cells, list, m, s0: rows[rows.length - 1], n: rows.length, age: 0, life: ju ? 28 : 20, dirty: true }; G.patches.push(p); drawPatch(p); while (G.patches.length > 12) dropPatch(G.patches.shift());
  for (let i = 0; i < 24; i++) { const t = list[Math.floor(Math.random() * list.length)]; Parts.add(t.x, t.y + .4, t.z, 0, 3 + Math.random() * 4, 0, i & 1 ? 0x8cf06a : 0xb07a48, .45, .6, 10); }
}
function dropPatch(p) { scene.remove(p.m); p.m.dispose(); }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function drawPatch(p) { const u = clamp(p.age / .35, .02, 1), h = u * (1 + Math.sin(u * Math.PI) * .4) * clamp((p.life - p.age) / .5, .02, 1); p.list.forEach((t, i) => p.m.setMatrixAt(i, _m.compose(_p.set(t.x, t.y, t.z), _q.setFromAxisAngle(UP, t.a), _s.set(t.s, t.s * 1.25 * h * (t.e.cut ? .14 : 1), t.s)))); p.m.instanceMatrix.needsUpdate = true; p.dirty = false; }
const cellAt = (p, s, lat) => { const j = Math.floor((lat - p.c + p.w) / ROW); return j < 0 || j >= p.cols ? null : p.cells.get(T.W(Math.floor(s)) * 64 + j); };
const fertTall = (s, lat) => G.patches.some(p => { const e = cellAt(p, s, lat); return e && !e.cut; });
function fertMow(s, lat) { let n = 0; for (const p of G.patches) for (const l of [-1.1, 0, 1.1]) { const e = cellAt(p, s, lat + l); if (e && !e.cut) { e.cut = 1; p.dirty = true; n++; } } return n; }
function patches(dt) { for (let i = G.patches.length; i--;) { const p = G.patches[i]; p.age += dt; if (p.age >= p.life) { dropPatch(p); G.patches.splice(i, 1); } else if (p.dirty || p.age < .5 || p.life - p.age < .5) drawPatch(p); } }

// ---- leaf blower: shoves everyone nearby, and turns gnomes and bees round on whoever sent them
const blowR = ju => ju ? 24 : 15;
function gust(x, y, z, ju) { const n = ju ? 90 : 60, L = [0x6ccc3c, 0xe8a830, 0xc8642c, 0xb4e868, 0xffffff]; for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * .1, v = (ju ? 34 : 23) * (.6 + Math.random() * .5); Parts.add(x + Math.cos(a) * 1.5, y + .4 + Math.random() * 1.8, z + Math.sin(a) * 1.5, Math.cos(a) * v, 1 + Math.random() * 3, Math.sin(a) * v, L[i % 5], .35 + Math.random() * .35, .55 + Math.random() * .3, 3); } }
function blow(k, ju) {
  const R = blowR(ju); emit("blow", k.i, r2(k.x), r2(k.y), r2(k.z), ju);
  const near = (s, lat) => Math.hypot(gapS(s, k.s) * T.STEP, lat - k.lat) < R + 6; let n = 0;
  for (const r of G.rockets) if (r.ow !== k.i && near(r.s, r.lat)) { const o = G.karts[r.ow]; emit("back", r.id, r2(r.s), r2(r.lat), r.ow, k.i, o && gapS(o.s, r.s) < 0 ? -1 : 1); n++; }
  for (const h of [...G.hives]) if (h.ph > 0 && h.ow !== k.i && near(h.s, h.lat)) { emit("bees", h.id, h.ow, r2(h.s), r2(h.lat), k.i, 0); n++; }
  for (const m of [...G.moles]) if (m.ow !== k.i && !m.over && near(((m.p % LEN) + LEN) % LEN, m.lat)) { emit("moleend", m.id); n++; } // too heavy to send back, but it gives up
  for (const r of [...G.rakes]) if (r.ow !== k.i && near(r.s, r.lat)) emit("unrake", r.id); if (n && G.locals.includes(k)) pop(k, "Return to sender!", 1.2, "#8cf06a");
}
// ---- mole express: digs along under the road to whoever is first. Powered up, it throws everyone on the way as well.
// Its position is counted in race distance, so it finds a leader who is more than half a lap away. The thrower's browser
// names the leader, and each victim's browser decides its own hit.
const leader = k => G.order.find(o => o !== k && !o.fin);
function moles(dt) {
  for (let i = G.moles.length; i--;) { const m = G.moles[i], K = G.karts, ow = K[m.ow]; m.age += dt; if (mine(ow) && !m.over) { const l = leader(ow); if (l && l.i !== m.tg && l.prog > m.p) emit("moletg", m.id, l.i); }
    const o = K[m.tg], rem = o.prog - m.p; m.p += Math.max(84, rem * T.STEP / 2.4) / T.STEP * dt; const s = ((m.p % LEN) + LEN) % LEN, oc = o.lat > 500; if (oc && m.lat < 500 && T.at(s, CUT).cut) m.lat = CUT; const mc = m.lat > 500;
    if (rem < 45 && oc === mc) m.lat += clamp(o.lat - m.lat, -26 * dt, 26 * dt); else m.lat += (Math.sin(m.age * 2.4) * 2.5 + (mc ? CUT : 0) - m.lat) * (1 - Math.exp(-1.5 * dt)); m.lat = T.push(s, m.lat, 1.2); const q = T.at(s, m.lat);
    for (const v of K) if (!m.done.has(v.i) && (m.ju || v.i === m.tg) && v.prog > m.p0 && m.p >= v.prog - .6) { m.done.add(v.i); if (mine(v) && v.st !== 3 && !v.fin) hurt(v, m.ow, "mole"); if (v.i === m.tg) m.over = true; }
    if (o.fin || rem < -3 || m.age > 25) m.over = true;
    const y = q.gap ? q.y + 1.5 : T.height(q, m.lat) - .15; m.y = m.y === null ? y : lerp(m.y, y, 1 - Math.exp(-16 * dt)); const x = q.x + q.rx * m.lat, z = q.z + q.rz * m.lat; m.m.position.set(x, m.y + Math.abs(Math.sin(m.age * 13)) * .28, z); m.m.rotation.set(Math.sin(m.age * 13) * .14, Math.atan2(q.tx, q.tz) + Math.sin(m.age * 9) * .18, 0);
    if (!q.gap) for (let j = 0; j < 2; j++) Parts.add(x + (Math.random() - .5) * 2.2, m.y + .2, z + (Math.random() - .5) * 2.2, (Math.random() - .5) * 5 - q.tx * 6, 3 + Math.random() * 5, (Math.random() - .5) * 5 - q.tz * 6, [0x8a5a34, 0x6e4626, 0xb07a48][j + (Math.random() * 2 | 0)], .6, .75, 16);
    m.rum -= dt; if (m.rum < 0) { m.rum = .16; if (camNear(x, z)) Snd.mole(.22); }
    if (m.over) { scene.remove(m.m); G.moles.splice(i, 1); if (camNear(x, z)) Parts.burst(x, m.y + .5, z, 18, [0x8a5a34, 0x6e4626], 8, .55, .7, 18); } }
}
// ---- T. rex: waits in the trees by the home straight and goes for the race leader, once a lap. He is a little faster than a
// mower but slower than a boost. Everyone runs their own copy from the leader's position; the victim's browser decides the bite.
const REX_V = 40;
function hunt(dt) {
  if (!T.rex) return; const m = world.rex, r = G.rex; if (!r || r.gone) { const l = G.order.find(o => !o.fin); if (l && l.prog > 0 && l.st !== 3) { const lap = Math.floor(l.prog / LEN), d = gapS(l.s, T.rex[0]); if (d >= 0 && d < 12 && G.rexLap !== G.raceId + lap) { G.rexLap = G.raceId + lap; G.rex = { tg: l.i, p: l.prog - 11, lat: -22, t: 0, bite: 0, gone: false, out: 0 }; if (camNear(l.x, l.z)) Snd.roar(); } } if (!G.rex || G.rex.gone) { m.visible = false; return; } }
  const R = G.rex, o = G.karts[R.tg], end = Math.floor((R.p + 40) / LEN) * LEN + T.rex[1]; R.t += dt; R.bite = Math.max(0, R.bite - dt * 1.6); const rem = o.prog - R.p; if (R.out > 0 || o.fin || o.st === 3 || R.p > end || rem < -2) R.out += dt;
  R.p += REX_V * (R.out ? .75 : 1) / T.STEP * dt; if (R.t < 1.1 && !R.out) R.p = Math.min(R.p, o.prog - 4.5); /* line up before lunging */ const want = R.out ? -26 : clamp(o.lat, -11, 11); R.lat += clamp(want - R.lat, -(R.t < 1 ? 26 : 13) * dt, (R.t < 1 ? 26 : 13) * dt);
  if (!R.out && rem < 3.4 && Math.abs(o.lat - R.lat) < 3.4) { R.out = .01; R.bite = 1; if (mine(o)) hurt(o, -1, "rex"); }
  const s = ((R.p % LEN) + LEN) % LEN, q = T.at(s); m.visible = true; m.position.set(q.x + q.rx * R.lat, T.height(q, clamp(R.lat, -q.hw, q.hw)) + Math.abs(Math.sin(R.t * 11)) * .35, q.z + q.rz * R.lat); m.rotation.y = Math.atan2(q.tx, q.tz) + (R.out ? .35 : 0); m.run(R.t, R.bite);
  R.st = (R.st || 0) - dt; if (R.st < 0) { R.st = .285; if (camNear(m.position.x, m.position.z)) Snd.thud(.45); for (let i = 0; i < 5; i++) Parts.add(m.position.x + (Math.random() - .5) * 3, m.position.y + .3, m.position.z + (Math.random() - .5) * 3, (Math.random() - .5) * 6, 2 + Math.random() * 3, (Math.random() - .5) * 6, 0xc89a64, .8, .6, 6, 1); }
  if (R.out > 1.6) { R.gone = true; m.visible = false; }
}
// ---- hedge cloak: rivals' items cannot find you. Hopping on you still works, if they can spot you.
function ghost(k, m) { if (k.m.gh === m) return; k.m.gh = m; for (const root of [k.m.body, ...k.m.wheels]) root.traverse(o => { if (!o.isMesh) return; o.userData.mat ??= o.material; o.material = m === 1 ? MAT.ghost : m === 2 ? MAT.ghost2 : o.userData.mat; }); }

// ---- beehive: 0 thrown, 1 hovering where it burst, 2 chasing. The thrower's browser picks the target, the target's browser decides the sting.
const BEE_V = 48; // faster than a boosting mower, so nobody outruns them
const BEE_HOPS = 3, BEE_GAP = .7; // only hops in a row shake a swarm off, with no more than this many seconds on the ground between them
const gapS = (a, b) => { let d = a - b; if (d > LEN / 2) d -= LEN; if (d < -LEN / 2) d += LEN; return d; };
function newHive(id, s, lat, ow, ju) { const h = { id, ph: 0, s, lat, ow, ju, tg: -1, age: 0, y: null, sent: false, m: new THREE.Mesh(HIVE, MAT.white), sw: makeSwarm() }; h.m.visible = h.sw.visible = false; scene.add(h.m, h.sw); G.hives.push(h); return h; }
function nearKart(s, lat, range, ...not) { let b = null, bd = range; for (const o of G.karts) { if (not.includes(o.i) || o.cloak > 0 || o.st === 3 || o.fin || o.bees > 0) continue; const d = Math.hypot(gapS(o.s, s) * T.STEP, o.lat - lat); if (d < bd) { bd = d; b = o; } } return b; }
function sting(k, by, ju) { if (k.big > 0 || k.cloak > 0) return; if (k.shield > 0) { k.shield = 0; k.inv = .5; if (G.locals.includes(k)) { Snd.fizzle(); pop(k, "Blocked!", .8); } return; } k.bees = 4; k.beeHop = k.beeG = 0; k.beeJu = ju; k.beeBy = by; emit("ko", k.i, by, "bees"); }
function shake(k, won) { if (!(k.bees > 0) && won) return; k.bees = 0; if (won && G.locals.includes(k)) { pop(k, "Shook them off!", .9, "#8cf06a"); Snd.pick(); } if (k.beeJu) { k.beeJu = 0; const o = nearKart(k.s, k.lat, 45, k.i, k.beeBy); if (o) emit("bees", k.i * 1e5 + uid++, o.i, r2(k.s), r2(k.lat), k.beeBy, 0); } }
function hives(dt) {
  for (let i = G.hives.length; i--;) { const h = G.hives[i], o = G.karts[h.tg]; h.age += dt; let gone = false, q, y;
    if (h.ph === 0) { const u = Math.min(1, h.age / .85); h.s = T.W(h.s0 + h.ds * u); h.lat = T.push(h.s, lerp(h.l0, h.tl, u), u > .8 ? 1.5 : 0); q = T.at(h.s, h.lat); y = (q.gap ? q.y : T.height(q, h.lat)) + 1.4 + Math.sin(u * Math.PI) * 5; h.y = y; if (u >= 1) { h.ph = 1; h.age = 0; Parts.burst(q.x + q.rx * h.lat, y, q.z + q.rz * h.lat, 18, [0xffce4a, 0xf0a820, 0x7a4a2a], 8, .45, .6); if (camNear(q.x, q.z)) { Snd.crate(); Snd.bees(.2); } } }
    else { if (h.ph === 1) { gone = h.age > 7; if (!h.sent && G.karts[h.ow] && mine(G.karts[h.ow])) { const t = nearKart(h.s, h.lat, h.age < .1 ? 40 : 14, h.ow); if (t) { h.sent = true; emit("bees", h.id, t.i, r2(h.s), r2(h.lat), h.ow, h.ju); } } }
      else { const d = gapS(o.s, h.s), st = BEE_V / T.STEP * dt; h.s = (h.s + clamp(d, -st, st) + LEN) % LEN; h.lat = T.push(h.s, h.lat + (o.lat > 500 === h.lat > 500 ? clamp(o.lat - h.lat, -16 * dt, 16 * dt) : 0), .8); gone = h.age > 6 || o.cloak > 0 || o.st === 3 || (!mine(o) && o.bees > 0); if (!gone && mine(o) && Math.abs(d) < 1 && Math.abs(o.lat - h.lat) < 2 && Math.abs(o.y + 1.4 - h.y) < 2.4 && !o.st && !(o.inv > 0)) { gone = true; sting(o, h.ow, h.ju); } }
      q = T.at(h.s, h.lat); y = (q.gap ? q.y : T.height(q, h.lat)) + 1.5; h.y = h.y === null ? y : lerp(h.y, y, 1 - Math.exp(-12 * dt)); }
    const x = q.x + q.rx * h.lat, z = q.z + q.rz * h.lat; h.m.visible = h.ph === 0; h.sw.visible = h.ph > 0; h.m.position.set(x, h.y, z); h.m.rotation.set(h.age * 7, h.age * 3, 0); h.sw.position.set(x, h.y, z); h.sw.spin(G.t);
    if (gone) { scene.remove(h.m, h.sw); G.hives.splice(i, 1); } }
}

// ---- hits
function hurt(k, by, how) { if (star(k) || k.st || k.inv > 0 || k.big > 0 || (k.cloak > 0 && how !== "bale" && how !== "mill" && how !== "rock" && how !== "crab" && how !== "tyre" && how !== "burrow")) return false; k.trick = k.trN = 0; if (k.shield > 0) { k.shield = 0; k.inv = .5; if (G.locals.includes(k)) { Snd.fizzle(); pop(k, "Blocked!", .8); } return false; }
  k.bees = 0; k.drift = 0; k.meter = 0; k.boost = 0; k.stT = 0; k.clov = Math.max(0, k.clov - 3); if (how === "rocket" || how === "blast" || how === "mole" || how === "rock" || how === "rex") { k.st = 2; k.vy = 13; k.ground = false; k.sp *= .35; } else k.st = 1; emit("ko", k.i, by, how === "blast" ? "rake" : how); return true; }
function kill(k, by, how) { k.trick = k.trN = 0; k.st = 3; k.bees = k.big = k.cloak = 0; k.stT = 0; k.drift = 0; k.meter = 0; k.boost = 0; k.shield = 0; k.clov = Math.max(0, k.clov - 3); emit("ko", k.i, by, how); k.sp = 0; }
function respawn(k) { let s = k.s; for (const g of [...T.gaps, ...(T.geyser ? [{ s: T.geyser.s, n: 20 }] : []), ...(T.skips || [])]) if (((k.s - g.s + 4) % LEN + LEN) % LEN < g.n + 5) s = g.s + g.n + 4; let ds = s - k.s; if (ds > LEN / 2) ds -= LEN; if (ds < -LEN / 2) ds += LEN; k.prog += ds; const q = T.at(s); k.s = ((s % LEN) + LEN) % LEN; k.lat = T.push(s, 0, 3); k.q = q; k.x = q.x + q.rx * k.lat; k.z = q.z + q.rz * k.lat; k.y = T.height(q, k.lat) + 5; k.vy = 0; k.ground = false; k.hop = false; k.airT = 0; k.yaw = k.mv = Math.atan2(q.tx, q.tz); k.sp = 14; k.st = 0; k.inv = 2.2; k.px = k.pz = 0; k.jump = null; }
const star = k => G.attract && k.ch === reel.ch; // the racer on show in the menu stays in one piece
const vuln = k => k.st !== 3 && !(k.inv > 0) && !star(k);
function boost(k, t) { k.boost = Math.min(3.2, Math.max(k.boost, 0) + t); k.bPop = .25; if (G.locals.includes(k)) Snd.boost(1 + k.chain * .15); }
function stompTarget(k) { let b = null, bd = 1e9; for (const o of G.karts) { if (o === k || !vuln(o) || o.big > 0 || o.cloak > 0 || o.y - k.y > 2 || k.y - o.y > 8) continue; const dx = o.x - k.x, dz = o.z - k.z, f = dx * Math.sin(k.mv) + dz * Math.cos(k.mv), r = Math.abs(dx * Math.cos(k.mv) - dz * Math.sin(k.mv)); if (f > -.5 && f < 8.5 && r < 3.2) { const d = f + r * 1.5; if (d < bd) { bd = d; b = o; } } } return b; }
let uid = 1;
function useItem(k) {
  const it = k.item, ju = k.clov >= 10; k.item = 0; const loc = G.locals.includes(k);
  if (it === 1) boost(k, ju ? 2.4 : 1.6); else if (it === 2) { k.shield = ju ? 14 : 8; if (loc) Snd.shield(); }
  else if (it === 3) { const p = T.project(k.x - Math.sin(k.mv) * 3.2, k.z - Math.cos(k.mv) * 3.2, k.s, k.lat); if (p.q.gap) return; emit("rake", k.i * 1e5 + uid++, r2(p.q.x + p.q.rx * p.lat), r2(T.height(p.q, p.lat)), r2(p.q.z + p.q.rz * p.lat), r2(p.s), r2(p.lat), r2(k.yaw), ju ? 1 : 0, k.i); }
  else if (it === 4) { let tg = -1, bd = 170; for (const o of G.karts) { const d = ((o.s - k.s) % LEN + LEN) % LEN; if (o !== k && o.st !== 3 && !o.fin && !(o.cloak > 0) && d < bd) { bd = d; tg = o.i; } } emit("rocket", k.i * 1e5 + uid++, r2(k.s + 1.6), r2(k.lat), tg, k.i, ju ? 1 : 0); }
  else if (it === 5) emit("fert", k.i * 1e5 + uid++, r2(((k.s - 2) % LEN + LEN) % LEN), r2(k.lat), ju ? 1 : 0, k.i);
  else if (it === 8) blow(k, ju ? 1 : 0);
  else if (it === 10) { const l = leader(k); if (!l || l.prog <= k.prog) { k.item = 10; if (loc) pop(k, "Nobody ahead!", .8); return; } emit("mole", k.i * 1e5 + uid++, r2(k.prog + 1.5), r2(k.lat), l.i, k.i, ju ? 1 : 0); if (loc) pop(k, "Mole Express!", 1.1, "#ffd21f"); }
  else if (it === 9) { k.cloak = ju ? 10 : 7; if (loc) { Snd.cloak(true); pop(k, "Hedge Cloak!", 1, "#8cf06a"); } Parts.burst(k.x, k.y + 1, k.z, 26, [0x4a9a3c, 0x8cd050, 0x2f7a3c], 7, .45, .7, 6); }
  else if (it === 7) { k.big = ju ? 11 : 7; if (loc) { Snd.mega(); pop(k, "Monster mower!", 1.2, "#ffd21f"); } }
  else if (it === 6) { let d = 22, tl = k.lat, bd = 45; for (const o of G.karts) { const a = ((o.s - k.s) % LEN + LEN) % LEN; if (o !== k && o.st !== 3 && !o.fin && !(o.cloak > 0) && a > 2 && a < bd && o.lat > 500 === k.lat > 500) { bd = a; d = a + o.sp * .85 / T.STEP; tl = o.lat; } } emit("hive", k.i * 1e5 + uid++, r2(k.s), r2(k.lat), r2(d), r2(k.lat > 500 ? clamp(tl, CUT - 3, CUT + 3) : clamp(tl, -7, 7)), k.i, ju ? 1 : 0); }
}
// Chance of each item for the leader and for last place; everyone between gets a mix. Only the proportions matter.
// Leaders defend (shield, rake, fertilizer), the back of the pack gets speed and things to throw.
const ODDS = [ // [item, first, last]
  [1, 4, 25],   // boost
  [2, 28, 4],   // shield
  [3, 25, 3],   // rake
  [4, 3, 22],   // gnome rocket
  [5, 24, 3],   // fertilizer
  [6, 2, 14],   // beehive
  [8, 6, 5],    // leaf blower
  [9, 7, 5]];   // hedge cloak
const MOLE_ODDS = { 7: 8, 8: 13 }; // mole express: second-to-last and last only, and one at a time
const MEGA_ODDS = [0, 3, 9, 14, 14, 9, 5, 3]; // monster mower, first place to last: never for the leader, most often mid-pack
const RANK_ODDS = { 1: { 2: .5, 9: 0 }, 2: { 4: 7.5 } }; // by place: the leader gets half the shields and no cloak, second place gets far more gnome rockets (about 1 roll in 3)
function rollItem(k) { const p = (k.rank - 1) / 7, w = ODDS.map(([it, a, b]) => [it, lerp(a, b, p) * (RANK_ODDS[k.rank]?.[it] ?? 1)]); w.push([7, MEGA_ODDS[k.rank - 1] ?? 0]); if (MOLE_ODDS[k.rank] && !G.moles.length) w.push([10, MOLE_ODDS[k.rank]]); let r = Math.random() * w.reduce((s, e) => s + e[1], 0); for (const [it, v] of w) if ((r -= v) < 0) return it; return 1; }

// ---- driving
function physics(k, I, dt) {
  if (k.gy > G.t) I = { ...I, gas: true, brake: false }; const live = G.t >= 0; k.inv = Math.max(0, k.inv - dt); k.shield = Math.max(0, k.shield - dt); k.cutT = Math.max(0, k.cutT - dt); k.stompCd = Math.max(0, k.stompCd - dt); k.stT += dt; const loc = G.locals.includes(k);
  if (k.st === 3) { if (k.stT > 2.1) respawn(k); return; }
  if (k.st === 1 && k.stT > 1.15 || k.st === 2 && k.stT > 1.7 && k.ground) { k.st = 0; k.inv = 1.3; }
  const ctl = live && !k.st; if (!live) { k.gasT = I.gas ? k.gasT + dt : 0; k.pa = I.a; k.pb = I.b; k.pi = I.i; k.steer = I.steer; return; }
  if (!k.launched) { k.launched = true; if (k.gasT > .1 && k.gasT < .75) { boost(k, 1); if (loc) pop(k, "Perfect start!", 1); } else if (G.t < 1) k.sp = 0; }
  const aP = ctl && I.a && !k.pa, bP = ctl && I.b && !k.pb, iP = ctl && I.i && !k.pi; k.pa = I.a; k.pb = I.b; k.pi = I.i;
  if (k.cloak > 0) { k.cloak -= dt; if (k.cloak <= 0) { k.cloak = 0; if (loc) Snd.cloak(false); } }
  if (k.big > 0) { k.big -= dt; if (k.big <= 0) { k.big = 0; k.inv = Math.max(k.inv, 1); if (loc) Snd.shrink(); } }
  if (k.bees > 0) { if (loc && Math.floor(k.bees * 5) !== Math.floor((k.bees - dt) * 5)) Snd.bees(.1); k.bees -= dt; if (k.ground && (k.beeG += dt) > BEE_GAP) k.beeHop = 0; if (k.bees <= 0) shake(k, false); }
  const st = ctl ? clamp(I.steer + (k.bees > 0 ? Math.sin(G.t * 9 + k.i) * .4 : 0), -1, 1) : 0; k.steer += (st - k.steer) * (1 - Math.exp(-(k.drift ? 8 : 12) * dt));
  if (k.roll > 0) { k.roll -= dt; if (loc && Math.floor(k.roll * 12) !== Math.floor((k.roll + dt) * 12)) Snd.tick(); if (k.roll <= 0) { k.roll = 0; k.item = rollItem(k); if (loc) Snd.got(); } }
  if (iP && k.item && !k.roll) useItem(k);

  // hop, slide, turbo
  const turbo = () => { k.chain++; boost(k, .55 + k.meter * .65); if (loc && k.chain === 3) pop(k, "Triple turbo!", .9); };
  if (k.drift) { const held = k.slideKey === "a" ? I.a : I.b, tap = k.slideKey === "a" ? bP : aP;
    if (!held || k.sp < 9 || !ctl) { if (!held && ctl && k.sp >= 9 && k.meter > .5 && k.chain < 3) turbo(); /* letting go in the green fires it */ k.yaw += wrapA(k.mv - k.yaw) * .6; k.drift = 0; k.meter = 0; k.armed = false; }
    else { if (k.chain < 3) k.meter = Math.min(1, k.meter + dt / 1.25);
      if (tap && k.chain < 3) { if (k.meter > .5) turbo(); else { k.chain = 3; if (loc) Snd.fizzle(); } k.meter = 0; }
    } }
  else if ((aP || bP) && k.ground) { k.ground = false; k.hop = true; k.airT = 0; k.vy = 10 + clamp(k.vyG, 0, 6) * .7; offRamp(k); k.armed = true; k.slideKey = aP ? "a" : "b"; k.squash = -.2; if (loc) Snd.hop(); if (k.bees > 0) { k.beeG = 0; if (++k.beeHop >= BEE_HOPS) shake(k, true); } }
  else if ((aP || bP) && !k.ground && !k.trick && ctl && airLeft(k) > TRICK + .06) { k.trick = Math.abs(st) < .3 ? 1 : st < 0 ? 2 : 3; k.trT = 0; k.armed = true; k.slideKey = aP ? "a" : "b"; if (loc) Snd.tone(420, 1100, .3, "triangle", .3); }
  if (k.trick) { k.trT += dt; if (k.trT >= TRICK) { if (loc) { pop(k, k.trN ? `Stunt x${k.trN + 1}!` : k.trick === 1 ? "Flip!" : "Barrel roll!", .7, "#ffd21f"); Snd.pick(); } k.trick = 0; k.trN++; } }
  // a slide starts if a hop key is down at touchdown; letting go and pressing again in the air is fine
  if (!k.ground && ctl && !k.drift && (I.a || I.b)) { k.armed = true; if (!(k.slideKey === "a" ? I.a : I.b)) k.slideKey = I.a ? "a" : "b"; }
  if (k.armed && !(k.slideKey === "a" ? I.a : I.b)) k.armed = false;
  if (k.armed && k.ground && Math.abs(st) > .3 && k.sp > 13 && !k.drift) { k.drift = Math.sign(st); k.meter = 0; k.chain = 0; }

  // speed
  const off = Math.abs(k.lat - (k.q.c0 || 0)) > k.q.hw, tall = k.ground && (off && Grass.tall(k.s + 1, k.lat) || !(k.cloak > 0) && fertTall(k.s + 1, k.lat) || T.sandAt(k.s, k.lat)), bo = k.boost > 0;
  const stat = statOf(k); let top = (30 * stat.top + k.clov * .15) * (k.aiK || 1) + (bo ? 12 : 0) + (k.big > 0 ? 13 : 0); if (tall && !(k.big > 0)) { k.slow = .12; } k.slow = Math.max(0, (k.slow || 0) - dt); if (k.slow) top *= bo ? .84 : .52; else if (off) top *= .95; if (k.drift) top *= .97; if (k.bees > 0) top *= .74; k.wet = k.ground && T.wetAt(k.s, k.lat) ? .25 : Math.max(0, (k.wet || 0) - dt);
  k.boost = Math.max(0, k.boost - dt); k.bPop = Math.max(0, (k.bPop || 0) - dt);
  if (k.st) k.sp *= Math.exp(-(k.st === 1 ? 2.2 : 1.2) * dt);
  else if (I.brake && ctl) k.sp = k.sp > 0 ? k.sp - 42 * dt : Math.max(-9, k.sp - 14 * dt);
  else if (I.gas || bo) k.sp += (top - k.sp) * (1 - Math.exp(-(bo ? 5 : k.sp > top ? (k.slow ? 3.4 : 1.1) : 1.25) * dt));
  else k.sp *= Math.exp(-.9 * dt);
  const grip = Math.min(1, Math.abs(k.sp) / 9) * Math.sign(k.sp);
  const into = k.steer * k.drift, rate = k.drift ? k.drift * (.62 + into * (into > 0 ? .75 : .85)) : k.steer * (k.ground ? 1.6 : k.armed ? .6 : 1.3) * (I.brake && k.sp > 4 ? 1.35 : 1);
  k.yaw -= rate * stat.turn * grip * dt; k.mv += wrapA(k.yaw - k.mv) * (1 - Math.exp(-(k.wet ? 1.9 : k.drift ? 6 : k.ground ? 9 : 3) * dt));

  // hop assist: a small tug towards a rival you are leaping at
  if (k.hop && !k.ground && k.airT > .08) { const o = stompTarget(k); if (o) { const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz) || 1, v = Math.min(d / dt, 11); k.x += dx / d * v * dt; k.z += dz / d * v * dt; } }
  k.x += (Math.sin(k.mv) * k.sp + k.px) * dt; k.z += (Math.cos(k.mv) * k.sp + k.pz) * dt; k.px *= Math.exp(-5 * dt); k.pz *= Math.exp(-5 * dt);

  let pr = T.project(k.x, k.z, k.s, k.lat); const c = pr.q.cut;
  if (c) { if (pr.q.d > c.n - .7 || pr.q.d > c.g1 && k.y < c.ye + .6) { pr = T.project(k.x, k.z, c.s1); k.ground = false; } else if (pr.q.d > c.g1 - 5 && !pr.q.gap && k.sp > 3 && !k.st) k.sp = Math.max(k.sp, 23); } // back over the fence
  else if (k.jump && !k.ground && !k.st && k.owner && (k.jumpB || k.boost > 0) && pr.lat * k.jump.side > pr.q.hw + (k.jump.side < 0 ? pr.q.sl : pr.q.sr) - 1.4 && Math.abs(gapS(pr.s, k.jump.s0)) < 15 && k.y > T.height(pr.q, k.jump.side * pr.q.hw) + 2.7) { // cleared the fence with a boost: into the shortcut
    const j = k.jump; k.jump = null; pr = T.project(k.x, k.z, j.s0, CUT); k.vy = Math.max(k.vy, 6.5); k.sp = Math.max(k.sp, 36); if (loc) { pop(k, "Secret shortcut!", 1.4, "#ffd21f"); Snd.secret(); } }
  else if (T.secrets[0]?.smash && !k.st && k.sp > 12) { // the weak castle wall: a boost breaks it, and it stays broken
    const n = T.secrets.findIndex(j => Math.abs(gapS(pr.s, j.s0)) < j.smash - .3 && pr.lat * j.side > pr.q.hw + (j.side < 0 ? pr.q.sl : pr.q.sr) - 1.4), j = T.secrets[n]; if (j && (j.open || k.boost > 0 || k.big > 0) && (Math.sin(k.mv) * pr.q.rx + Math.cos(k.mv) * pr.q.rz) * j.side > .05) {
      if (!j.open) emit("smash", n); pr = T.project(k.x, k.z, j.s0, CUT); const f = j.P[Math.min(j.n, j.g0 + 2)]; k.sp = Math.max(k.sp, 36); const tm = Math.max(.35, (j.g0 + 3 - pr.q.d) * T.STEP / k.sp); k.vy = Math.max(9, (f.y + .6 - k.y) / tm + 15 * tm); k.ground = false; k.hop = false; k.airT = .1; k.drift = 0; k.mv = k.yaw = Math.atan2(f.x - k.x, f.z - k.z); if (loc) { pop(k, "Secret shortcut!", 1.4, "#ffd21f"); Snd.secret(); } } }
  const c0 = pr.q.c0 || 0, lim = pr.q.hw + (pr.lat < c0 ? pr.q.sl : pr.q.sr) - (k.big > 0 ? 1.3 : 1);
  if (Math.abs(pr.lat - c0) > lim) { const sd = Math.sign(pr.lat - c0), q = pr.q; k.x = q.x + q.rx * (c0 + sd * lim); k.z = q.z + q.rz * (c0 + sd * lim); const al = Math.sin(k.mv) * q.tx + Math.cos(k.mv) * q.tz, out = (Math.sin(k.mv) * q.rx + Math.cos(k.mv) * q.rz) * sd * Math.sign(k.sp || 1);
    if (out > 0) { const ty = Math.atan2(q.tx, q.tz) + (al < 0 ? Math.PI : 0); k.mv = ty; k.yaw += wrapA(ty - k.yaw) * Math.min(1, 5 * dt + out * .12); if (out > .35 && Math.abs(k.sp) > 10) { k.sp *= 1 - out * .55; k.px = -q.rx * sd * 6; k.pz = -q.rz * sd * 6; Parts.burst(k.x + q.rx * sd, k.y + .8, k.z + q.rz * sd, 8, T.D.theme === "sandbox" ? T.D.clip : [0x4a9a3c, 0x8cd050, 0xffffff], 6, .3, .5); if (loc) Snd.land(); if (out > .6) k.drift = 0; } else k.sp *= Math.exp(-1.1 * dt); } pr.lat = c0 + sd * lim; }
  if (!c0) { // islands: slide round the side, with a thump if you drive straight in
    const M = k.big > 0 ? 1.8 : 1.2, nl = T.push(pr.s, pr.lat, M); if (nl !== pr.lat) { const q = pr.q, sd = nl > pr.lat ? 1 : -1, fw = Math.sin(k.mv) * q.tx + Math.cos(k.mv) * q.tz < 0 ? -1 : 1, m = clamp((T.push(pr.s + .4 * fw, nl - sd * .3, M) - nl) / (.4 * T.STEP), -.8, .8) * (T.isleAt(pr.s + .4 * fw) ? 1 : 0), ty = Math.atan2(q.tx * fw + q.rx * m, q.tz * fw + q.rz * m), da = wrapA(ty - k.mv);
      k.x = q.x + q.rx * nl; k.z = q.z + q.rz * nl; pr.lat = nl; if (da * sd * fw < 0 && k.sp > 0) { const h = Math.abs(da); k.mv = ty; k.yaw += wrapA(ty - k.yaw) * Math.min(1, 6 * dt + h * .2); if (h > .3 && k.sp > 10 && !(k.bumpT > G.t)) { k.bumpT = G.t + .5; k.sp *= 1 - Math.min(.5, h * .6); Parts.burst(k.x - q.rx * sd, k.y + .9, k.z - q.rz * sd, 9, T.D.theme === "beach" ? [0xe8c890, 0xc89870] : T.D.theme === "sandbox" ? [0xf6dca4, 0xe2b878, 0xd4a058] : [0x4a9a3c, 0x8cd050, 0xffffff], 6, .3, .5); if (loc) Snd.land(); } else k.sp *= Math.exp(-.7 * dt); } } }
  let ds = pr.s - k.s; if (ds > LEN / 2) ds -= LEN; if (ds < -LEN / 2) ds += LEN; k.prog += ds; k.s = pr.s; k.lat = pr.lat; k.q = pr.q;

  // ground and air
  const g = T.height(k.q, k.lat);
  if (k.ground) { const v = clamp((g - k.y) / dt, -30, 14), yb = k.y + k.vyG * dt - .5 * GRAV * dt * dt; if ((yb > g + .05 && k.vyG > 2.2) || g < k.y - .7) { k.ground = false; k.hop = false; k.airT = 0; k.vy = Math.max(k.vyG, 0); offRamp(k); } else { k.y = g; k.vyG = lerp(k.vyG, v, 1 - Math.exp(-25 * dt)); } }
  else { k.vy -= GRAV * dt; k.y += k.vy * dt; k.airT += dt;
    if ((k.y < T.waterY + .3 || c0 && k.y < k.q.y - 6) && k.q.gap) { kill(k, -1, "water"); return; }
    if (k.y <= g && (k.airT > .1 || k.vy < 0)) { if (g - k.y > 1.8) { kill(k, -1, "water"); return; } k.y = g; k.ground = true; k.jump = null; k.vyG = 0; k.squash = clamp(-k.vy * .03, .1, .45); if (k.airT > .74 && !k.st) { boost(k, clamp(k.airT * .8, .5, 1.3) + k.trN * .5); if (loc && !k.trN) pop(k, "Big air!", .7); } k.trick = k.trN = 0; if (loc) Snd.land(); if (k.st === 2 && k.stT < 1) { k.vy = 6; k.ground = false; } else { k.vy = 0; k.hop = false; } } }
  for (const p of T.pads) { const d = ((k.s - p.s) % LEN + LEN) % LEN; if (d < 3 && Math.abs(k.lat - p.lat) < 2.8 && k.ground && !k.st) { if (k.boost < .7) boost(k, 1.1 - k.boost); } }
  if (!k.fin && k.prog >= G.laps * LEN && !G.attract) { k.fin = G.t; if (loc) { Snd.win(); pop(k, k.rank === 1 ? "You win!" : ord(k.rank) + " place!", 3, "#ffd21f"); } }
}
const TRICK = .5; // seconds per stunt
// leaving the ground from a ramp that points at a hidden shortcut; only a boost gets anyone over the fence
function offRamp(k) { k.jump = null; for (const c of T.secrets) { const d = gapS(k.s, c.kick.s); if (d > c.kick.l * .55 && d < c.kick.l + 2.5 && Math.abs(k.lat - c.kick.lat) < c.kick.w + .8) { k.jump = c; k.jumpB = k.boost > 0; } } }
function airLeft(k) { const d = (Math.sin(k.mv) * k.q.tx + Math.cos(k.mv) * k.q.tz) * k.sp / T.STEP; for (let t = .1; t < 1.7; t += .1) { const q = T.at(k.s + d * t * (k.q.m || 1), k.lat); if (!q.gap && k.y + k.vy * t - 15 * t * t <= T.height(q, k.lat)) return t; } return 1.7; }
const ord = n => n + (["st", "nd", "rd"][n - 1] || "th");

// bots, and finished players
function bot(k, dt) {
  const I = { steer: 0, gas: true, brake: false, a: false, b: false, i: false }; if (G.t < 0) { I.gas = G.t > -.5; return I; }
  const hum = G.locals.length || G.karts.some(o => o.owner) ? Math.max(...G.karts.filter(o => o.owner).map(o => o.prog)) : k.prog; k.aiK = [.86, .94, 1.0][G.diff] + clamp((hum - k.prog) / 700, -.09, .07) + (k.i * 37 % 8) * .006 - .02 + (1 - statOf(k).top) * .95; if (k.fin) k.aiK = .8;
  k.aiT -= dt; let lane = k.lane + Math.sin(G.t * .3 + k.i * 2) * 1.6; const ahead = o => ((o - k.s) % LEN + LEN) % LEN;
  if (!k.item && !k.roll) { let b = 24, bl = null; for (const c of T.crates) { const d = ahead(c.s); if (d > 2 && d < b + .1 && !c.t && (bl === null || Math.abs(c.lat - k.lat) < Math.abs(bl - k.lat))) { b = d; bl = c.lat; } } if (bl !== null) lane = bl; }
  for (const p of T.pads) { const d = ahead(p.s); if (d < 26 && k.i % 2 === 0) lane = p.lat; }
  for (const r of G.rakes) { const d = ahead(r.s); if (d < 16 && Math.abs(r.lat - k.lat) < 2.4 && (r.id + k.i) % 4) lane = r.lat + (r.lat > 0 ? -4 : 4); }
  for (const p of G.patches) { const d = ahead(p.s0); if (!p.ju && d < 28 && (p.id + k.i) % 3) lane = p.c > 0 ? p.c - p.w - 1.6 : p.c + p.w + 1.6; }
  for (const b of T.bales) { const d = ahead(b.s); if (d < 30 && k.i % 4) { const l = baleLat(b, G.t + d * T.STEP / Math.max(k.sp, 12)); if (Math.abs(l - lane) < 4) lane = l > 0 ? l - 5.5 : l + 5.5; } }
  for (const w of T.sand) { const d = ahead(w.s); if ((d < 24 || d > LEN - w.n) && Math.abs(lane - w.lat) < w.w + 1 && k.i % 4) lane = w.lat + (w.lat > 0 ? -1 : 1) * (w.w + 1.8); }
  for (const m of T.mills) { const d = ahead(m.s); if (d < 26) { const l = millLat(m, G.t + d * T.STEP / Math.max(k.sp, 12)); if (l !== null && Math.abs(l - lane) < 4 && k.i % 5) lane = l > 0 ? l - 6 : l + 6; } }
  for (const b of T.burrows) { const d = ahead(b.s); if (d < 24 && Math.abs(lane - b.lat) < 3 && (k.i + b.s) % 5 && burrowOut(burrowQ(b, G.t + d * T.STEP / Math.max(k.sp, 12)))) lane = b.lat + (b.lat > 0 ? -3.4 : 3.4); }
  for (const c of T.crabs) { const d = ahead(c.s); if (d < 26 && (k.i + c.s) % 5) { const l = crabLat(c, G.t + d * T.STEP / Math.max(k.sp, 12)); if (Math.abs(l - lane) < 4) lane = l > 0 ? l - 5 : l + 5; } }
  if (T.tyre) { const d = ahead(T.tyre.s); if (d < 26 && k.i % 5) { const l = tyreAt(G.t + d * T.STEP / Math.max(k.sp, 12)).lat; if (Math.abs(l - lane) < 4) lane = l > 0 ? l - 5.5 : l + 5.5; } }
  if (k.ground && T.surge.length) { const w = T.surge.find(w => { const d = gapS(k.s, w.s); return d >= 0 && d < SURGE_N; }), v = w && surgeAt(w, G.t, T.at(k.s).hw), x = v && (k.lat - v.lat) * v.dir; if (v && x > 2.4 && x < 4.4 && (k.i + Math.floor(G.t / WAVE)) % 3) { I.a = true; k.pa = false; } }
  for (const g of T.diggers) { const d = ahead(g.s); if (d < 30 && (k.i + g.s) % 5) { const l = digLat(g, G.t + d * T.STEP / Math.max(k.sp, 12)); if (Math.abs(l - lane) < 5) lane = l > 0 ? l - 6.4 : l + 6.4; } }
  for (const c of T.crocs) { const d = ahead(c.s); if (d < 26 && (k.i + c.s) % 4 && c.age > HOME) { const x = lane * c.side; if (x > -.5) lane = c.side * (-.5 - (k.i % 3)); } }
  for (const h of T.hands) { const d = ahead(h.s); if (d < 30 && (k.i + h.s) % 6) { const t = G.t + d * T.STEP / Math.max(k.sp, 12), q = handQ(h, t), l = handLat(h, t); if (q > 1.7 && q < 3.8 && Math.abs(l - lane) < 6) lane = l > 0 ? l - 7 : l < 0 ? l + 7 : k.i & 1 ? 7 : -7; } }
  let cutIn = 0; for (const c of T.secrets) if (c.open && !k.q.c0 && ((k.i * 3 + Math.floor(k.prog / LEN)) & 3) === 0) { const d = ahead(c.s0 + 1); if (d < 23) cutIn = c.side; } // now and then a bot uses the hole someone made
  for (const n of T.necks) { const d = ahead(n.s); if (d < 32 && k.i % 5) lane = (k.i % 3 - 1) * .8; } // straight down the middle, between the feet
  if (G.rex && !G.rex.gone && G.rex.tg === k.i && k.item === 1 && Math.random() < dt * 4) { I.i = true; k.pi = false; }
  for (const v of T.vents) { const d = ahead(v.s); if (d < 20 && Math.abs(lane - v.lat) < 3 && k.i % 4) lane = v.lat + (v.lat > 0 ? -3.9 : 3.9); }
  for (const s of T.shrooms) { const d = ahead(s.s); if (d < 22 && Math.abs(lane - s.lat) < s.r + 2 && (k.i + s.s) % 7) lane = s.lat + (lane < s.lat ? -1 : 1) * (s.r + 2.4) * (Math.abs(s.lat + (lane < s.lat ? -1 : 1) * (s.r + 2.4)) > 7.4 ? -1 : 1); }
  for (const c of T.kicks) { const d = ahead(c.s); if (d < 24 && (k.i + c.s) % 3 === 0) lane = c.lat; }
  let side = null; for (const is of T.isles) { const d = ahead(is.s), on = d > LEN - is.n - 1; if (d < 30 || on) { const x = k.lat - is.c, sd = on || (d < 6 && Math.abs(x) > 2) ? (x < 0 ? -1 : 1) : (k.i + is.s) & 1 ? 1 : -1; if (is.fork) { side = [is, sd]; if (on) break; continue; } if ((lane - is.c) * sd < is.w + 2) lane = is.c + sd * (is.w + 2.6 + k.i % 3 * 1.3); if (on) break; } }
  const la = 4 + k.sp * .3, q = T.at(k.s + la * (k.q.m || 1), k.lat); if (k.q.c0) { lane = 0; side = null; } if (side) { const [is, sd] = side, e = T.isleW(is, ((k.s + la - is.s) % LEN + LEN) % LEN), a = is.c + sd * (e + 2.4), z = sd * (q.hw - 1.6); lane = clamp(lane, Math.min(a, z), Math.max(a, z)); if (e > 8 && Math.abs(lane - a) < .1) lane = (a + z) / 2 + (k.i % 3 - 1) * 1.6; } const l = (q.c0 || 0) + (cutIn ? cutIn * (q.hw + 8) : clamp(lane, -q.hw + 1.4, q.hw - 1.4)), dy = wrapA(Math.atan2(q.x + q.rx * l - k.x, q.z + q.rz * l - k.z) - k.yaw); I.steer = clamp(-dy * 3.2, -1, 1); if (Math.abs(dy) > .8 && k.sp > 16) { I.gas = false; }
  k.aiB -= dt; if (k.aiB < 0) { k.aiB = [7, 4.5, 3][G.diff] * (.7 + Math.random() * .7); if (Math.abs(I.steer) > .15 && !k.fin) boost(k, .7); }
  if (k.item && k.aiT < 0 && !k.fin) { const it = k.item, behind = G.karts.some(o => o !== k && ahead(o.s) > LEN - 14), inc = G.rockets.some(r => r.tg === k.i), front = G.karts.some(o => o !== k && ahead(o.s) < 90 && ahead(o.s) > 2); if ((it === 1 && Math.abs(I.steer) < .4) || (it === 2 && (inc || Math.random() < dt * .25)) || ((it === 3 || it === 5) && (behind || Math.random() < dt * .1)) || (it === 8 && (inc || G.karts.some(o => o !== k && o.st !== 3 && !(o.cloak > 0) && (o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 90) && Math.random() < dt * 2)) || (it === 9 && (inc || Math.random() < dt * .2)) || (it === 10 && Math.random() < dt * .7) || (it === 7 && front && Math.random() < dt * 1.5) || ((it === 4 || it === 6) && front && Math.random() < dt * .8)) { I.i = true; k.pi = false; k.aiT = 3 + Math.random() * 4; } }
  if (!k.ground && !k.hop && !k.trick && k.airT > .05 && Math.random() < dt * [1.5, 3, 5][G.diff]) { I.a = true; k.pa = false; }
  if (k.bees > 0 && k.ground && Math.random() < dt * (k.beeHop ? 9 : [.5, 1, 1.8][G.diff])) { I.a = true; k.pa = false; }
  k.hopCd -= dt; if (k.hopCd < 0 && k.ground && !k.fin) { const o = stompTarget(k); if (o) { k.hopCd = [5, 3, 1.8][G.diff] * (.6 + Math.random()); if (Math.random() < [.25, .5, .75][G.diff]) { I.a = true; k.pa = false; } } else k.hopCd = .25; }
  return I;
}

function interactions(dt) {
  const K = G.karts;
  for (const k of K) if (mine(k) && k.st !== 3) for (const o of K) { if (o === k || o.st === 3) continue; const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz), dy = k.y - o.y;
    if ((k.big > 0 && o.cloak > 0) || (o.big > 0 && k.cloak > 0)) continue;
    if (k.big > 0 && !(o.big > 0)) { if (d < 2.6 && Math.abs(dy) < 2.6 && !k.st && vuln(o) && G.t > o.sqT) { o.sqT = G.t + .5; if (G.locals.includes(k)) Snd.stomp(); emit("stomp", o.i, k.i); } continue; } // a monster just drives over people
    if (o.big > 0 && Math.abs(dy) < 3) continue;
    if (d < 1.9 && dy > .5 && dy < 2.6 && (k.vy - (o.ground ? 0 : o.vy)) < 0 && !k.ground && !k.st && k.stompCd <= 0 && vuln(o)) { k.stompCd = .4; k.vy = 11.5; k.airT = 0; const sh = o.shield > 0; if (G.locals.includes(k)) Snd.stomp(); if (!sh) boost(k, .9); emit("stomp", o.i, k.i); continue; }
    if (d < 2.1 && Math.abs(dy) < .9 && d > .01) { const p = (2.1 - d) * .5; k.x -= dx / d * p; k.z -= dz / d * p; if (o.shield > 0 && k.shield <= 0) hurt(k, o.i, "ram"); else { k.px -= dx / d * 40 * dt; k.pz -= dz / d * 40 * dt; } } }
  for (const k of K) { if (k.st === 3) continue;
    if (mine(k)) for (const b of T.bales) { const l = baleLat(b, G.t), ds = gapS(k.s, b.s) * T.STEP; if (Math.abs(ds) < 2.3 && Math.abs(k.lat - l) < 2.1 && k.y - T.height(k.q, k.lat) < 1.45 && !k.st && !(k.inv > 0)) { if (k.big > 0) { if (!(k.baleT > G.t)) { k.baleT = G.t + .5; Parts.burst(k.x, k.y + 1, k.z, 20, T.D.egg ? [0xf6eed8, 0xffd040, 0x4a9ab0] : T.D.barrel ? [0x3f7f8c, 0xd8a83a] : T.D.ball ? [0xffffff, 0xd8e0ec] : T.D.marble ? [0x2c7be0, 0xffffff, 0xe8423a] : T.D.logs ? [0x6a5238, 0xd8b888, 0x6a9a3c] : [0xe8be5c, 0xc8963c], 9, .4, .7); } } else hurt(k, -1, "bale"); } }
    if (mine(k)) for (const m of T.mills) { const l = millLat(m, G.t); if (l !== null && Math.abs(gapS(k.s, m.s)) * T.STEP < 1.5 && Math.abs(k.lat - l) < 2 && !k.st && !(k.inv > 0) && !(k.big > 0)) hurt(k, -1, "mill"); }
    if (mine(k) && !k.q.c0) T.crocs.forEach((c, n) => { const ds = gapS(c.s, k.s) * T.STEP, dl = k.lat - c.lat; if (Math.abs(ds) > 45) return;
      if (c.age > CROC_BUSY) { const v = Math.max(k.sp, 1), eta = ds / v, near = Math.hypot(ds, dl) < 7.5, vl = (Math.sin(k.mv) * k.q.rx + Math.cos(k.mv) * k.q.rz) * k.sp; // it aims for where you will be, not where you are
        if (!k.st && !(k.inv > 0) && !(k.cloak > 0) && Math.abs(dl) < 10.4 && (near || eta > .45 && eta < .74)) { const tm = near ? .5 : Math.min(eta, .7), fw = Math.sin(k.mv) * k.q.tx + Math.cos(k.mv) * k.q.tz < 0 ? -1 : 1; emit("croc", n, k.i, near ? r2(clamp((-ds + fw * v * tm) / T.STEP, -4, 4)) : 0, r2(clamp(k.lat + vl * tm, -k.q.hw - 2, k.q.hw + 2))); } return; }
      if (c.age < LUNGE + .1 || c.age > RETREAT - .05 || k.st || k.inv > 0 || k.big > 0) return; const h = crocNow(T, c); if (Math.hypot(gapS(k.s, h.s) * T.STEP, k.lat - h.lat) < 2.6 && k.y - T.height(k.q, k.lat) < 1.3) hurt(k, -1, "croc"); });
    if (mine(k) && k.q.c0 && k.q.cut.awake && !k.st && !(k.inv > 0) && k.q.d > k.q.cut.g1 - 7 && k.q.d < k.q.cut.g1 && gulpQ(G.t) < .5 && gulpQ(G.t) > .06) hurt(k, -1, "croc");
    if (mine(k)) for (const g of T.diggers) if (!k.st && !(k.inv > 0) && !(k.big > 0) && Math.abs(gapS(k.s, g.s)) * T.STEP < 2.5 && Math.abs(k.lat - digLat(g, G.t)) < 2.8 && k.y - T.height(k.q, k.lat) - digUp(g, G.t) < 2.4 && digUp(g, G.t) < 1.4) hurt(k, -1, "mill");
    if (mine(k)) for (const h of T.hands) { const q = handQ(h, G.t); if (q < SLAP - .15 || q > 3.35) continue; const u = gapS(k.s, h.s) * T.STEP, l = k.lat - handLat(h, G.t), d = Math.hypot(u, l), y = k.y - T.height(k.q, k.lat); if (d > 5) continue;
      if (q < SLAP + .2) { if (d < 4.4 && y < 3.5 && vuln(k) && !(k.big > 0)) { if (k.shield > 0) { k.shield = 0; k.inv = 1.2; if (G.locals.includes(k)) { Snd.fizzle(); pop(k, "Blocked!", .8); } } else kill(k, -1, "foot"); } }
      else if (y < 3 && d > .01 && !(k.inv > 0)) { const p = 5 - d, Q = k.q, sd = l < 0 ? -1 : 1; k.x += (Q.tx * u / d + Q.rx * l / d) * p + Q.rx * sd * 6 * dt; k.z += (Q.tz * u / d + Q.rz * l / d) * p + Q.rz * sd * 6 * dt; if (k.sp > 14) k.sp *= Math.exp(-3 * dt); } }
    if (mine(k) && !k.st) { const up = k.y - T.height(k.q, k.lat), near = (s, l) => Math.hypot(gapS(k.s, s) * T.STEP, k.lat - l);
      for (const b of T.burrows) if (up < 1.7 && burrowOut(burrowQ(b, G.t)) && near(b.s, b.lat) < 2.1) hurt(k, -1, "burrow");
      for (const c of T.crabs) if (up < 1.5 && near(c.s, crabLat(c, G.t)) < 2.3) hurt(k, -1, "crab");
      if (T.tyre && Math.abs(gapS(k.s, T.tyre.s)) * T.STEP < 1.7) { const w = tyreAt(G.t); if (Math.abs(k.lat - w.lat) < 2.2 && Math.abs(up + .8 - w.y) < 2.2) hurt(k, -1, "tyre"); }
      if (k.ground && !(k.big > 0) && !star(k) && !(k.wvT > G.t)) for (const w of T.surge) { const d = gapS(k.s, w.s); if (d < 0 || d >= SURGE_N) continue; const v = surgeAt(w, G.t, k.q.hw); if (!v || Math.abs(k.lat - v.lat) > 2.2) continue; k.wvT = G.t + 4; if (k.shield > 0) { k.shield = 0; if (G.locals.includes(k)) { Snd.fizzle(); pop(k, "Blocked!", .8); } continue; }
        k.px = k.q.rx * v.dir * 26; k.pz = k.q.rz * v.dir * 26; k.sp *= .7; k.wet = .9; k.drift = 0; k.boost = 0; if (G.locals.includes(k)) { pop(k, "Splashed!", 1, "#9fe8ff"); Snd.splash(); } } }
    if (mine(k)) for (const s of T.stomps) { const d = Math.hypot(gapS(k.s, s.s) * T.STEP, k.lat - s.lat), q = footQ(s, G.t); if (d > 3.6 || q < LAND - .2) continue; const y = k.y - T.height(k.q, k.lat);
      if (q < LAND + .2) { if (d < 3.1 && y < 3 && vuln(k)) { if (k.big > 0) continue; if (k.shield > 0) { k.shield = 0; k.inv = .8; if (G.locals.includes(k)) { Snd.fizzle(); pop(k, "Blocked!", .8); } } else kill(k, -1, "foot"); } }
      else if (y < 8 && d > .01) { const p = 3.6 - d, nx = gapS(k.s, s.s) * T.STEP / d, nl = (k.lat - s.lat) / d, Q = k.q, sd = nl < 0 ? -1 : 1; k.x += (Q.tx * nx + Q.rx * nl) * p + Q.rx * sd * 5 * dt; k.z += (Q.tz * nx + Q.rz * nl) * p + Q.rz * sd * 5 * dt; if (k.sp > 14) k.sp *= Math.exp(-3 * dt); } } // a planted foot is just a wall
    if (mine(k) && T.quake && !(k.big > 0)) for (const r of lavaRocks(T, G.t)) if (r.d < .08 && r.d > -.2 && Math.hypot(gapS(k.s, r.s) * T.STEP, k.lat - r.lat) < 3.3 && k.y - T.height(k.q, k.lat) < 3) hurt(k, -1, "rock");
    if (mine(k)) { // sewer trouble: steam, the flush, and the way out
      for (const v of T.vents) if (ventOn(v, G.t) && k.ground && !k.st && !(k.big > 0) && !(k.vT > G.t) && Math.abs(gapS(k.s, v.s)) * T.STEP < 2.4 && Math.abs(k.lat - v.lat) < 2.3) { const q = k.q; k.vT = G.t + 1; k.px = q.rx * v.dir * 24; k.pz = q.rz * v.dir * 24; k.sp *= .72; k.vy = 7; k.ground = false; k.hop = false; k.airT = 0; k.drift = 0; if (G.locals.includes(k)) { pop(k, "Steamed!", .9, "#ff8a70"); Snd.steam(); } }
      if (T.flush) { const f = flushAt(G.t); if (f !== null && k.ground && k.lat < T.flush.c && Math.abs(gapS(k.s, lerp(T.flush.s0, T.flush.s1, f))) < 3.5) { k.wet = .7; if (!(k.flT > G.t)) { k.flT = G.t + 8; boost(k, 1.7); if (G.locals.includes(k)) { pop(k, "Flushed!", 1, "#8cf06a"); Snd.splash(); } } } }
      if (T.geyser && !(k.gy > G.t)) { const d = gapS(k.s, T.geyser.s); if (d >= 0 && d < 3 && k.y - T.height(k.q, k.lat) < 4) { k.gy = G.t + 1.9; k.st = 0; k.vy = 36; k.ground = false; k.hop = false; k.airT = .1; k.trick = k.trN = 0; k.drift = 0; k.boost = 0; k.sp = clamp(k.sp, 28, 40); k.yaw = k.mv = Math.atan2(k.q.tx, k.q.tz); if (G.locals.includes(k)) { pop(k, "Whoosh!", 1.2, "#9fe8ff"); Snd.geyser(); } } } }
    for (const s of T.shrooms) { const dx = k.x - s.p[0], dz = k.z - s.p[2], d = Math.hypot(dx, dz) || .01, up = k.y - s.p[1]; if (d > s.r + 1.1 || up > 3) continue; const top = !k.ground && k.vy < 0 && up > .75; if (s.sq < .3) { s.sq = .6; if (camNear(k.x, k.z)) Snd.boing(); Parts.burst(s.p[0], s.p[1] + 1.8, s.p[2], 8, [0xfff0a0, 0xa8ff9a, 0xffffff], 6, .3, .6, 4); } if (!mine(k) || k.st) continue;
      if (top) { k.vy = 15.5; k.airT = .1; k.hop = false; k.trN = 0; } // land on one and it flings you up, with time for a stunt
      else { const nx = dx / d, nz = dz / d, p = s.r + 1.1 - d; k.x += nx * p; k.z += nz * p; if (!(k.big > 0)) { const into = -(Math.sin(k.mv) * nx + Math.cos(k.mv) * nz) * k.sp; if (into > 4 && !(k.bumpT > G.t)) { k.bumpT = G.t + .25; k.px = nx * 15; k.pz = nz * 15; k.sp *= 1 - Math.min(.5, into / 55); const q = k.q, side = Math.sign(nx * q.rx + nz * q.rz) || 1; k.px += q.rx * side * 7; k.pz += q.rz * side * 7; k.drift = 0; } } } }
    for (const c of T.crates) if (!c.t && (c.p[0] - k.x) ** 2 + (c.p[2] - k.z) ** 2 < 4 && Math.abs(c.p[1] - k.y - .9) < 2) { c.t = 4; Parts.burst(c.p[0], c.p[1], c.p[2], 14, [0xd6924a, 0xb06c30, 0xffec5c], 8, .5, .6); if (mine(k) && !k.item && !k.roll) k.roll = 1.1; if (G.locals.includes(k)) Snd.crate(); }
    for (const c of T.clovers) if (!c.t && (c.p[0] - k.x) ** 2 + (c.p[2] - k.z) ** 2 < 3.2 && Math.abs(c.p[1] - k.y - .8) < 1.8) { c.t = 9; if (mine(k)) k.clov = Math.min(10, k.clov + 1); if (G.locals.includes(k)) { Snd.pick(); if (k.clov === 10) pop(k, "Items powered up!", .9, "#8cf06a"); } }
    if (k.ground && k.sp > 3 && ((Math.abs(k.lat) > k.q.hw - .5 && Grass.mow(k.s, k.lat)) | fertMow(k.s, k.lat))) { k.cutT = .15; const v = k.sp * .3; for (let i = 0; i < 5; i++) Parts.add(k.x - Math.cos(k.yaw) * 1.2, k.y + .5, k.z + Math.sin(k.yaw) * 1.2, -Math.cos(k.yaw) * (4 + Math.random() * 5) + Math.sin(k.mv) * v, 3 + Math.random() * 5, Math.sin(k.yaw) * (4 + Math.random() * 5) + Math.cos(k.mv) * v, (T.D.clip || [0x7cd040, 0x4fa030, 0xb4e868])[i % 3], .35, .7, 16); }
    if (mine(k) && !(k.cloak > 0)) for (const r of G.rakes) if ((r.age > .7 || r.ow !== k.i) && (r.x - k.x) ** 2 + (r.z - k.z) ** 2 < 2.9 && Math.abs(k.y - r.y) < .7) { emit("unrake", r.id); hurt(k, r.ow, r.ju ? "blast" : "rake"); break; } }
  for (let i = G.rakes.length; i--;) G.rakes[i].age += dt;
  for (let i = G.rockets.length; i--;) { const r = G.rockets[i], o = K[r.tg]; r.age += dt; let gone = r.age > 7; const dir = r.dir || 1; r.s = (r.s + dir * (r.ju ? 62 : 52) / T.STEP * dt + LEN) % LEN;
    if (o) { let d = o.s - r.s; if (d < -LEN / 2) d += LEN; if (d > LEN / 2) d -= LEN; d *= dir; const rc = r.lat > 500, hid = o.cloak > 0 || rc !== o.lat > 500; if (d < 45 && !hid) r.lat += clamp(o.lat - r.lat, -13 * dt, 13 * dt); else r.lat = (rc ? CUT : 0) + (r.lat - (rc ? CUT : 0)) * Math.exp(-dt); r.lat = T.push(r.s, r.lat, 1);
      if (!hid && d < 1.2 && d > -8 && Math.abs(o.lat - r.lat) < 2.6) { gone = true; if (mine(o)) hurt(o, r.ow, "rocket"); const q = T.at(r.s, r.lat); if (o.shield > 0) Parts.burst(q.x + q.rx * r.lat, o.y + 1, q.z + q.rz * r.lat, 16, [0x4ab8ff, 0xffffff], 9, .6, .5); } else if (d < -8) gone = true; }
    const q = T.at(r.s, r.lat), y = (q.gap ? q.y : T.height(q, r.lat)) + 1.3; r.y = r.y === null ? y : lerp(r.y, y, 1 - Math.exp(-14 * dt)); const x = q.x + q.rx * r.lat, z = q.z + q.rz * r.lat; r.m.position.set(x, r.y, z); r.m.rotation.set(0, Math.atan2(q.tx * dir, q.tz * dir), r.age * 9); Parts.add(x - q.tx * dir, r.y, z - q.tz * dir, 0, .6, 0, r.age * 20 % 2 < 1 ? 0xffb020 : 0xf4f0e4, .9, .45, 0, -1);
    if (gone) { scene.remove(r.m); G.rockets.splice(i, 1); } }
}

function tick(dt) {
  if (G.paused) return; G.t += dt; const now = performance.now(); let any = false;
  for (const k of G.karts) { if (mine(k)) { const loc = G.locals.indexOf(k); if (loc < 0 || k.fin) k.I = bot(k, dt); else { k.I = readInput(loc); k.aiK = 1; } physics(k, k.I, dt); } else remote(k, dt); }
  for (const c of T.crocs) c.age += dt; interactions(dt); patches(dt); hives(dt); moles(dt); hunt(dt);
  G.order = G.karts.slice().sort((a, b) => (a.fin || 1e9) - (b.fin || 1e9) || b.prog - a.prog); G.order.forEach((k, i) => k.rank = i + 1);
  for (let i = G.fx.length; i--;) { const f = G.fx[i]; f.t -= dt; f.vy -= 28 * dt; f.m.position.x += f.vx * dt; f.m.position.y += f.vy * dt; f.m.position.z += f.vz * dt; f.m.rotation.x += 9 * dt; if (f.m.position.y < f.g) { f.m.position.y = f.g; f.vy *= -.5; } if (f.t < 0) { scene.remove(f.m); G.fx.splice(i, 1); } }
}

// ---- input
const keys = new Set(), touch = {};
const MAPS = { solo: { L: ["KeyA", "ArrowLeft"], R: ["KeyD", "ArrowRight"], U: ["KeyW", "ArrowUp"], D: ["KeyS", "ArrowDown"], a: ["Space", "KeyJ"], b: ["KeyK", "KeyX"], i: ["KeyL", "KeyZ", "KeyE", "Enter"], r: ["ShiftLeft"] }, p0: { L: ["KeyA"], R: ["KeyD"], U: ["KeyW"], D: ["KeyS"], a: ["KeyF"], b: ["KeyG"], i: ["KeyH"], r: ["ShiftLeft"] }, p1: { L: ["ArrowLeft"], R: ["ArrowRight"], U: ["ArrowUp"], D: ["ArrowDown"], a: ["KeyI"], b: ["KeyO"], i: ["KeyP"], r: ["KeyU"] } };
const typing = e => /INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== "range";
addEventListener("keydown", e => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (document.body.classList.contains("racing")) { if (e.code === "Escape") { togglePause(); return; } if (/^(Digit|Numpad)[123]$/.test(e.code) && !$("res").hidden && !$("votebox").hidden) { castVote(S.hs.vo[e.code.slice(-1) - 1]); return; } if ($("res").hidden) { if (e.code !== "Tab") e.preventDefault(); keys.add(e.code); } } });
addEventListener("keyup", e => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
for (const b of $("touch").querySelectorAll("[data-k]")) { const set = v => e => { e.preventDefault(); touch[b.dataset.k] = v; }; b.addEventListener("pointerdown", set(true)); for (const n of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(n, set(false)); b.addEventListener("contextmenu", e => e.preventDefault()); }
function readInput(n) {
  const two = G.locals.length > 1, m = two ? MAPS["p" + n] : MAPS.solo, h = k => m[k].some(c => keys.has(c)), I = { steer: (h("R") ? 1 : 0) - (h("L") ? 1 : 0), gas: h("U"), brake: h("D"), a: h("a"), b: h("b"), i: h("i"), r: h("r") };
  let pads = []; try { pads = [...(navigator.getGamepads?.() || [])].filter(Boolean); } catch {} const p = pads[two && pads.length < 2 ? (n === 1 ? 0 : 9) : n];
  if (p) { const B = i => p.buttons[i]?.pressed, x = p.axes[0] || 0; if (Math.abs(x) > .18) I.steer = x; if (B(14)) I.steer = -1; if (B(15)) I.steer = 1; I.gas ||= B(0) || B(7); I.brake ||= B(1) || B(6); I.a ||= B(5); I.b ||= B(4); I.i ||= B(2) || B(3); I.r ||= B(11); if (B(9) && !p._s) togglePause(); }
  if (!$("touch").hidden && !n) { if (touch.L) I.steer = -1; if (touch.R) I.steer = 1; I.gas = !I.brake; I.a ||= !!touch.A; I.b ||= !!touch.B; I.i ||= !!touch.I; I.r ||= !!touch.V; }
  return I;
}

// ---- drawing the karts
function drawKart(k, dt, t) {
  const { G: g, body, head, wheels, sh, shield } = k.m; const dir = Math.sin(k.yaw) * k.q.tx + Math.cos(k.yaw) * k.q.tz, p = k.q.c0 ? T.at(k.s - k.q.m, k.lat) : T.P[T.W(Math.floor(k.s) - 1)], n = k.q.c0 ? T.at(k.s + 2 * k.q.m, k.lat) : T.P[T.W(Math.floor(k.s) + 2)], lf = q => (k.lat < q.ic ? q.lL : q.lR) + tilt(q, k.lat), lean = k.q.gap || k.q.c0 || Math.abs(k.lat) > k.q.hw ? 0 : -Math.atan(k.q.bk || 0) * dir, slope = k.q.gap ? 0 : (Math.atan((n.y + lf(n) - p.y - lf(p)) / (3 * T.STEP)) + (k.ground && T.kickAt(k.s, k.lat) > .05 ? Math.atan((T.kickAt(k.s, k.lat) - T.kickAt(k.s - .6, k.lat)) / (.6 * T.STEP)) : 0)) * dir;
  k.pitch += ((k.ground ? -slope : clamp(-k.vy * .025, -.35, .35)) - k.pitch) * (1 - Math.exp(-14 * dt)); k.vis += (-k.drift * .42 - k.vis) * (1 - Math.exp(-10 * dt)); k.rollA += ((k.drift ? k.drift * .1 : -k.steer * .07) - k.rollA) * (1 - Math.exp(-9 * dt)); k.squash *= Math.exp(-9 * dt);
  g.position.set(k.x, k.y, k.z); let yaw = k.yaw + k.vis, px = k.pitch, sy = 1 - k.squash, sx = 1 + k.squash * .5; let vis = true; g.rotation.order = "YXZ";
  if (k.st === 1) yaw += k.stT / 1.15 * TAU * 2 * (1 - k.stT / 2.6); if (k.st === 2) px += Math.min(1, k.stT / 1.5) * TAU * 2; let ro = 0; if (k.trick) { const u = Math.min(1, k.trT / TRICK), a = u * u * (3 - 2 * u) * TAU; if (k.trick === 1) px -= a; else ro = k.trick === 2 ? -a : a; g.position.y += (1 - Math.cos(a)) * .9; } if (k.st === 3) { sy = .12; sx = 1.45; vis = k.stT < .9; }
  if (k.inv > 0 && !k.st && !star(k) && Math.floor(t * 14) & 1) vis = false; g.visible = vis; sh.visible = k.st !== 3 && !k.q.gap; k.lean = (k.lean || 0) + ((k.ground ? lean : lean * .4) - (k.lean || 0)) * (1 - Math.exp(-10 * dt)); g.rotation.set(px, yaw, k.rollA + ro + k.lean); g.scale.set(sx, sy, sx); if (k.st === 2) g.position.y += .8; k.bigS += ((k.big > 0 ? 1 : 0) - k.bigS) * (1 - Math.exp(-9 * dt)); const bs = 1 + k.bigS * BIG * (k.big > 0 && k.big < 1.5 && Math.floor(t * 10) & 1 ? .8 : 1); if (k.bigS > .01) g.scale.multiplyScalar(bs); // it wobbles just before it wears off
  const idle = Math.sin(t * 46 + k.i) * .018 * (k.sp < 5 ? 1.6 : 1); body.position.y = idle; body.rotation.z = k.steer * .05 * (k.sp / 30); head.rotation.y = -k.steer * .45; head.position.y = 2.12 - idle * 2;
  wheels.forEach((w, i) => { w.spin.rotation.x += k.sp / w.r * dt; if (i < 2) w.rotation.y = -(k.steer + (k.drift ? -k.drift * .9 : 0)) * .45; });
  const gy = k.q.gap ? k.y : T.height(k.q, k.lat), a = clamp(1 - (k.y - gy) / 9, .3, 1); sh.position.set(k.x, gy + .07, k.z); sh.rotation.set(-slope, k.yaw, lean, "YXZ"); sh.scale.setScalar(a * (1 + k.bigS * BIG));
  shield.visible = k.shield > 0; if (shield.visible) { shield.rotation.set(t, t * 1.7, 0); shield.scale.setScalar(1 + Math.sin(t * 9) * .04); }
  if (k.bees > 0 && !k.m.swarm) g.add(k.m.swarm = makeSwarm()); if (k.m.swarm) { k.m.swarm.visible = k.bees > 0; k.m.swarm.position.y = 1.9; k.m.swarm.spin(t); }
  const me2 = G.locals.includes(k) || k === G.watch, gm = !(k.cloak > 0) || star(k) ? 0 : G.attract || me2 ? k.cloak < 1.5 && me2 && Math.floor(t * 8) & 1 ? 0 : 1 : 2; ghost(k, gm); if (gm === 2) sh.visible = false; // you see a ghost, rivals see a faint shimmer
  if (!vis || k.st === 3 || gm === 2) return; const fx = Math.sin(yaw), fz = Math.cos(yaw), hot = k.meter > .5, sc = g.scale.x, out = f => { for (const [a, b, c] of k.m.pipes) f(k.x + (Math.cos(yaw) * a + fx * c) * sc, g.position.y + b * sc, k.z + (fz * c - Math.sin(yaw) * a) * sc); }; // each exhaust pipe
  k.puff = (k.puff || 0) - dt; if (k.puff < 0) { k.puff = k.boost > 0 ? .012 : k.drift ? .03 : .11;
    if (k.boost > 0) { out((x, y, z) => Parts.add(x, y, z, -fx * 8, 1, -fz * 8, Math.random() < .5 ? 0xffd21f : 0xff6a1e, .49, .28, 0, -.7)); for (const q of [-1, 1]) Parts.add(k.x - fx * 1.7 + Math.cos(yaw) * q * .6, k.y + .6, k.z - fz * 1.7 - Math.sin(yaw) * q * .6, -fx * 6, .5, -fz * 6, Math.random() < .4 ? 0xffffff : 0xff8a20, .525, .25, 0, -.98); }
    else out((x, y, z) => Parts.add(x, y, z, 0, 2, 0, hot && k.drift ? 0x22222c : 0xe4e4e0, hot ? .385 : .21, .5, 0, .56));
    if (k.ground && k.sp > 6 && T.sandAt(k.s, k.lat)) for (const q of [-1, 1]) Parts.add(k.x + Math.cos(yaw) * q, k.y + .2, k.z - Math.sin(yaw) * q, Math.cos(yaw) * q * 3, 4, -Math.sin(yaw) * q * 3, (T.D.sandCol || [0xf4dca0, 0xe4c480])[q > 0 ? 0 : 1], .5, .5, 12);
    if (k.drift && k.ground) for (const q of [-1, 1]) Parts.add(k.x - fx * .9 + Math.cos(yaw) * q, k.y + .2, k.z - fz * .9 - Math.sin(yaw) * q, (Math.random() - .5) * 3, 1.5, (Math.random() - .5) * 3, T.wetAt(k.s, k.lat) ? 0x9fe4f4 : hot ? 0xff5a30 : k.q.gap ? 0xffffff : T.D.dust || 0xe8cc98, .5, .4, 0, 1); if (k.ground && k.sp > 6 && !k.drift && T.wetAt(k.s, k.lat)) for (const q of [-1, 1]) Parts.add(k.x + Math.cos(yaw) * q, k.y + .2, k.z - Math.sin(yaw) * q, Math.cos(yaw) * q * 4, 3, -Math.sin(yaw) * q * 4, 0xc4f0fa, .4, .4, 12); }
}

// steam, spray and the flush horn
let hornN = -1;
let erupt = -1; const thumps = [];
let surgeN = -1; const popped = [];
function seaside(dt) { if (dt <= 0) return;
  for (const c of T.secrets) for (const v of c.veils) v.m.visible = !G.locals.some(k => k.q.cut === c && k.q.d > v.d - 1.5 && k.q.d < v.d + 14); // it parts for whoever drives through
  for (const c of T.secrets) for (const k of G.karts) if (k.q.cut === c) { const d = k.q.d, o = k.cutD ?? d; for (const v of [c.g0 + 2, c.g1 - 6]) if (o < v && d >= v && camNear(k.x, k.z)) { Parts.burst(k.x, k.y + 2, k.z, 34, c.leaf, 10, .55, 1, 8); Snd.rake(); } k.cutD = d; } else k.cutD = undefined;
  T.burrows.forEach((b, i) => { const q = burrowQ(b, G.t), out = burrowOut(q), sh = q > 2.4 && q < 3.3; if (!sh && !out) { popped[i] = false; return; } const p = T.pt(b.s, b.lat, .3); if (!camNear(p[0], p[2])) { popped[i] = out; return; } if (sh && Math.random() < .5) Parts.burst(...p, 1, [0x8a5a34, 0x6e4626], 4, .3, .5); if (out && popped[i] === false) { Parts.burst(...p, 14, [0x8a5a34, 0x6e4626, 0x6ccc3c], 8, .5, .6); if (G.on && G.locals.some(k => Math.abs(gapS(k.s, b.s)) < 14)) Snd.thud(.35); } popped[i] = out; });
  if (!T.surge.length) return; const n = Math.floor((G.t + 5) / WAVE); if (n !== surgeN) { if (surgeN >= 0 && G.t > 5 && G.locals.some(onPier)) Snd.horn(); surgeN = n; }
  for (const w of T.surge) { const q = T.at(w.s + SURGE_N / 2); if (!camNear(q.x, q.z)) continue; const v = surgeAt(w, G.t, q.hw), c = ((G.t % WAVE) + WAVE) % WAVE, l = v ? v.lat : c > 15 && c < 17.1 && G.t > 0 ? (Math.floor(G.t / WAVE) & 1 ? 1 : -1) * (q.hw + 1) : null; if (l === null || (!v && Math.random() < .6)) continue; const d = (Math.random() - .5) * SURGE_N, p = [q.x + q.rx * l + q.tx * d * 2, q.y + (v ? 1.6 : 0), q.z + q.rz * l + q.tz * d * 2]; Parts.add(...p, (Math.random() - .5) * 4, 6 + Math.random() * 5, (Math.random() - .5) * 4, Math.random() < .6 ? 0xffffff : 0x9fe4f4, .5, .6, 14, 0); } }
const onPier = k => T.surge.length && gapS(k.s, T.surge[0].s) > -8 && gapS(k.s, T.surge[T.surge.length - 1].s) < SURGE_N;
const jaws = [], gulps = {};
function swampy(dt) { if (dt <= 0 || !T.crocs.length) return; const R = Math.random;
  T.crocs.forEach((c, i) => { const p = T.pt(c.s, c.lat + c.side * .6, .2); if (!camNear(p[0], p[2])) { jaws[i] = c.age; return; } const o = jaws[i] ?? 99, hit = v => o < v && c.age >= v && c.age < v + .5; jaws[i] = c.age;
    if (c.age > CROC_BUSY ? R() < .05 : c.age < LUNGE && R() < .6) Parts.add(p[0] + (R() - .5) * 3.4, p[1], p[2] + (R() - .5) * 3.4, 0, .7 + R(), 0, R() < .5 ? 0xb8c890 : 0x8a9a68, .32, .5, 0, .3);
    if (hit(LUNGE)) { Parts.burst(...p, 34, [0x8a9a68, 0xc8d4a0, 0x5c6a44], 12, .6, .8, 20); Snd.splash(); } if (hit(REACHED)) { const q = T.pt(c.s + c.ds, c.tl, 1); Parts.burst(...q, 9, [0xfffbe8, 0xc8d4a0], 6, .35, .4); Snd.snap(); } if (hit(HOME)) Parts.burst(...p, 14, [0x8a9a68, 0x5c6a44], 7, .5, .6, 18); });
  const st = T.stacks; if (st) for (const p of st) if (R() < dt * 9) Parts.add(p[0], p[1], p[2], 1.4, 5, .6, R() < .5 ? 0x4a4a4c : 0x6a6a68, 1.4, 1.6, 0, 1.4);
  const c = T.secrets[0], lead = G.order[0]; if (c && !G.attract) { if (!c.awake && lead && lead.prog >= (G.laps - 1) * LEN) { c.awake = true; feed("The big croc is awake!"); if (G.locals.length) Snd.growl(); } if (c.awake) { const q = gulpQ(G.t); if (q < (gulps.q ?? 0)) { const p = c.P[c.g1 - 3]; if (camNear(p.x, p.z)) Snd.chomp(); } gulps.q = q; } } }
const slaps = [];
function sandy(dt) { if (dt <= 0) return;
  T.hands.forEach((h, i) => { const q = handQ(h, G.t), dn = q > SLAP - .02 && q < 3.3; if (dn && slaps[i] === false) { const p = T.pt(h.s, handLat(h, G.t), .3); if (camNear(p[0], p[2])) Snd.thud(); Parts.burst(...p, 34, [0xf6dca4, 0xe2b878, 0xd4a058], 15, .8, .7, 16); } slaps[i] = dn; });
  T.diggers.forEach(g => { const l = digLat(g, G.t); if (digUp(g, G.t) > .2 || Math.random() > .5) return; const p = T.pt(g.s, l, .3); if (camNear(p[0], p[2])) Parts.burst(...p, 2, [0xf6dca4, 0xd4a058], 6, .5, .5); }); }
function fumes(dt) { seaside(dt); sandy(dt); swampy(dt); if (dt > 0 && T.stomps.length) T.stomps.forEach((s, i) => { const dn = footQ(s, G.t) > LAND - .02; if (dn && thumps[i] === false) { const p = T.pt(s.s, s.lat, .3); if (camNear(p[0], p[2])) Snd.thud(); Parts.burst(p[0], p[1], p[2], 22, [0xc89a64, 0xa87c4c, 0x8cb050], 11, .8, .7, 14); } thumps[i] = dn; });
  if (dt > 0 && T.quake) { const [x, z] = T.D.vol, q = ((G.t % QUAKE) + QUAKE) % QUAKE, on = G.t > 0 && q < 12.5, y = 86, n = on ? 5 : 1; for (let i = 0; i < n; i++) Parts.add(x + (Math.random() - .5) * 14, y + Math.random() * 6, z + (Math.random() - .5) * 14, (Math.random() - .5) * (on ? 22 : 4), (on ? 26 : 9) + Math.random() * 14, (Math.random() - .5) * (on ? 22 : 4), on && Math.random() < .6 ? [0xffb030, 0xff6a20, 0xffe070][i % 3] : 0x5a4a48, on ? 3.4 : 5, on ? 1.8 : 2.6, on ? 14 : 0, on ? 0 : 1.6); const c = Math.floor(G.t / QUAKE); if (c !== erupt) { erupt = c; if (c >= 0 && G.locals.some(k => (k.x - x) ** 2 + (k.z - z) ** 2 < 90000)) { Snd.boom(); Snd.thud(); } }
    for (const r of lavaRocks(T, G.t)) { const p = T.pt(r.s, r.lat, .4), u = clamp(r.d / FALL, 0, 1); if (r.d > 0) Parts.add(p[0] + u * 16, p[1] + u * 52, p[2] + u * 9, 0, 3, 0, Math.random() < .5 ? 0xff8a20 : 0x6a5450, 1.1, .5, 0, -.6); else if (r.d > -dt * 1.5) { Parts.burst(p[0], p[1], p[2], 18, [0xffb030, 0xff6a20, 0x4a3630], 10, .6, .7); if (camNear(p[0], p[2])) Snd.thud(.6); } } }
  if (!T.vents.length || dt <= 0) return; const c = cams[0].position, R = Math.random, near = p => (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 16000;
  for (const v of T.vents) { const q = T.P[v.s]; if (ventOn(v, G.t) && near(q)) for (let i = 0; i < 2; i++) { const [x, y, z] = T.pt(v.s, v.lat + (R() - .5)); Parts.add(x, y + .2, z, q.rx * v.dir * (3 + R() * 7), 5 + R() * 5, q.rz * v.dir * (3 + R() * 7), R() < .7 ? 0xe8f0ec : 0xc4d4cc, .5, .6, 2, 1.6); } }
  if (T.flush) { const n = Math.floor((G.t + 2) / FLUSH), P = T.P[T.flush.s0]; if (n !== hornN) { if (hornN >= 0 && G.t > 5 && G.locals.some(k => Math.abs(gapS(k.s, (T.flush.s0 + T.flush.s1) / 2)) < 130)) Snd.horn(); hornN = n; } } }

// ---- cameras
function chase(cam, k, c, dt) {
  const f = 1 - Math.exp(-(k.st ? 2 : 6) * dt); if (c.yaw === undefined) { c.yaw = k.mv; c.y = k.y; c.fov = 64; } let tyaw = k.mv + (k.drift ? wrapA(k.yaw - k.mv) * .5 - k.drift * .1 : 0); if (k.fin) { c.orb = (c.orb || 0) + dt * .5; tyaw = k.mv + 2.4 + Math.sin(c.orb) * .5; } c.yaw += wrapA(tyaw - c.yaw) * f; c.y += (k.y - c.y) * (1 - Math.exp(-(k.ground ? 14 : 7) * dt)); c.fov += ((k.boost > 0 ? 78 : 66) - c.fov) * (1 - Math.exp(-6 * dt));
  const v = !k.fin && k.I?.r ? -1 : 1, s = Math.sin(c.yaw) * v, z = Math.cos(c.yaw) * v; /* looking behind: the same shot from the other side, cut to at once */ let D = 7.6; const bg = k.bigS || 0; D *= 1 + bg * .31; let x = k.x - s * D, w = k.z - z * D, y = c.y + 3.7 + bg * 1.36; const pr = T.project(x, w, k.s, k.lat); if (!pr.q.gap) y = Math.max(y, T.height(pr.q, pr.q.c0 ? pr.lat : clamp(pr.lat, -12, 12)) + 1.6);
  cam.position.set(x, y, w); c.bk = (c.bk || 0) + ((k.q.c0 ? 0 : k.q.bk || 0) - (c.bk || 0)) * (1 - Math.exp(-5 * dt)); cam.up.set(-k.q.rx * c.bk * .4, 1, -k.q.rz * c.bk * .4); /* lean a little with the road */ cam.lookAt(k.x + s * 4, c.y + 1.5 + bg * .8, k.z + z * 4); cam.fov = c.fov * (G.locals.length > 1 ? .82 : cam.aspect < .8 ? 1.12 : 1); cam.updateProjectionMatrix();
}
// behind the menu: follow the picked racer (player two's while they choose), from a new angle every seven seconds
const reel = { ch: -1, t: 0 };
function showreel(cam, t) { const ch = view === "split" ? Opt.char2 : Opt.char, k = G.karts.find(k => k.ch === ch) || G.karts[0]; if (!k) return; if (reel.ch !== ch) { reel.ch = ch; reel.t = t; } shoot(cam, k, t - reel.t, k.mv, $("v-" + view)); }
// one moving shot of a racer, from a new angle every seven seconds, framed beside a panel
function shoot(cam, k, t, mv, panel) { const n = Math.floor(t / 7), mode = n % 3, u = t % 7, W2 = innerWidth > 620; const a = mv + (mode === 0 ? 2.6 + u * .1 : mode === 1 ? -2.3 - u * .12 : Math.PI - .5), d = 9 + (mode === 2 ? 4 : 0); let sx = k.x - Math.sin(a) * d, sz = k.z - Math.cos(a) * d; if (k.y < -6) { const q = T.project(sx, sz, k.s), l = clamp(q.lat, -q.q.hw + 1, q.q.hw - 1); sx = q.q.x + q.q.rx * l; sz = q.q.z + q.q.rz * l; } cam.position.set(sx, k.y + 3 + mode, sz); // stay inside the tunnels
   cam.lookAt(k.x, k.y + 1.2, k.z);
  { const c = cam.position, vx = k.x - c.x, vz = k.z - c.z, L = Math.hypot(vx, vz) || 1; for (const o of G.karts) { if (o === k) continue; const dx = o.x - c.x, dz = o.z - c.z, f = (dx * vx + dz * vz) / L; if (f > -2 && f < L - .5 && Math.abs(dx * vz - dz * vx) / L < 1.4 + 1.8 * f / L) o.m.G.visible = o.m.sh.visible = false; } } // nobody blocks the shot
  cam.fov = 60; if (W2) cam.rotateY(Math.atan(clamp(panel.getBoundingClientRect().right / innerWidth, 0, .8) * Math.tan(Math.PI / 6) * cam.aspect)); /* centred in the space beside the panel */ cam.updateProjectionMatrix(); }

// behind the results: follow whoever will finish next. It stays with them a moment past the line, then moves on to the next one
const spectating = () => !G.attract && !$("res").hidden && (cupOver() || G.locals.length > 0 && G.locals.every(k => k.fin));
const spec = { t: 0, n: 0, mv: 0, hold: 0 };
function spectate(cam, t, dt) {
  let k = G.watch; const n = Math.floor((t - spec.t) / 7); spec.hold = k?.fin ? spec.hold + dt : 0;
  const champ = cupOver() && G.karts[standings(cupNow())[0]]; if (champ && Math.random() < dt * 22) { const a = Math.random() * TAU; Parts.burst(champ.x + Math.cos(a) * 3, champ.y + 5 + Math.random() * 3, champ.z + Math.sin(a) * 3, 3, [[0xffd21f, 0xe8423a, 0x2c7be0], [0x8cf06a, 0xffffff, 0xb04ad0]][Math.random() * 2 | 0], 4, .4, 1.4, 7); } // confetti
  if (!k || (champ && champ !== k) || n !== spec.n || spec.hold > 2.5) { const next = champ || G.order.find(o => !o.fin) || k || G.locals[0]; spec.n = n; spec.hold = 0; if (next !== k) { k = G.watch = next; spec.t = t; spec.n = 0; spec.mv = k.mv; } }
  spec.mv += wrapA(k.mv - spec.mv) * (1 - Math.exp(-6 * dt)); shoot(cam, k, t - spec.t, spec.mv, $("res").firstElementChild);
}

// ---- HUD
const ICON = ["", `<path d="M6 34h22l-4 12 26-24H32l6-14z" fill="#ff6a1e" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/>`, `<circle cx="28" cy="28" r="21" fill="#8ed6ff" stroke="#1d2433" stroke-width="4"/><path d="M16 24a14 14 0 0 1 11-10" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`, `<path d="M42 8 18 36" stroke="#1d2433" stroke-width="9" stroke-linecap="round"/><path d="M42 8 18 36" stroke="#d6924a" stroke-width="4" stroke-linecap="round"/><path d="m8 27 21 19M10 30l-5 8m11-2-5 8m11-3-5 8m12-3-5 7" stroke="#1d2433" stroke-width="5" stroke-linecap="round"/>`, `<path d="M28 3 42 27H14z" fill="#e23a2e" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><circle cx="28" cy="31" r="9" fill="#f3b88c" stroke="#1d2433" stroke-width="3"/><path d="M17 32c1 12 8 17 11 20 3-3 10-8 11-20-4 6-18 6-22 0z" fill="#fff" stroke="#1d2433" stroke-width="3" stroke-linejoin="round"/>`,
  `<path d="M12 14c4 3 28 3 32 0l3 35c-6 4-32 4-38 0z" fill="#4fc14a" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><path d="M12 14 9 5c8 4 30 4 38 0l-3 9c-6 3-26 3-32 0z" fill="#fff6dc" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><path d="M28 44V30m0 6c-9 0-10-6-10-10 7 0 10 4 10 10zm0-3c0-6 3-9 10-9 0 6-3 9-10 9z" fill="#fff6dc" stroke="#fff6dc" stroke-width="3" stroke-linejoin="round"/>`,
  `<path d="M28 4c8 0 11 5 11 9 5 1 8 5 7 10 5 4 5 11 0 14 0 6-5 9-10 9-2 5-14 5-16 0-5 0-10-3-10-9-5-3-5-10 0-14-1-5 2-9 7-10 0-4 3-9 11-9z" fill="#ffce28" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><path d="M17 13h22M10 23h36M10 37h36" stroke="#d98a10" stroke-width="4" stroke-linecap="round"/><circle cx="28" cy="30" r="6" fill="#4a2a12" stroke="#1d2433" stroke-width="2"/>`,
  `<path d="M13 30V17l6-9h14l8 13h6v11z" fill="#e23a2e" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><path d="M20 18l3-5h7l4 7H20z" fill="#8ed6ff" stroke="#1d2433" stroke-width="3" stroke-linejoin="round"/><path d="m16 28 4 5 4-5 4 5 4-5 4 5 4-5" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><circle cx="15" cy="40" r="11" fill="#33343e" stroke="#1d2433" stroke-width="4"/><circle cx="41" cy="40" r="11" fill="#33343e" stroke="#1d2433" stroke-width="4"/><circle cx="15" cy="40" r="4.5" fill="#ffd21f"/><circle cx="41" cy="40" r="4.5" fill="#ffd21f"/>`,
  `<path d="M19 26 47 12v22L24 35z" fill="#33343e" stroke="#1d2433" stroke-width="4" stroke-linejoin="round" transform="rotate(8 28 28)"/><circle cx="17" cy="31" r="12" fill="#ff8a1f" stroke="#1d2433" stroke-width="4"/><circle cx="17" cy="31" r="5" fill="#fff6dc" stroke="#1d2433" stroke-width="3"/><path d="M9 20c0-9 13-11 17-4" fill="none" stroke="#1d2433" stroke-width="5" stroke-linecap="round"/><path d="M36 45c6-6 12-4 14-9-7-1-14 1-14 9zM22 51c4-5 9-4 11-8-6 0-11 2-11 8z" fill="#6ccc3c" stroke="#1d2433" stroke-width="2.5" stroke-linejoin="round"/>`,
  `<path d="M8 46c-6-6-3-14 3-15-2-8 5-14 12-11 3-9 16-9 18 1 8-1 12 7 8 13 6 4 4 12-3 13z" fill="#4fa838" stroke="#1d2433" stroke-width="4" stroke-linejoin="round" stroke-dasharray="7 3.5"/><circle cx="21" cy="35" r="6" fill="#fff" stroke="#1d2433" stroke-width="3"/><circle cx="36" cy="35" r="6" fill="#fff" stroke="#1d2433" stroke-width="3"/><circle cx="22.5" cy="35.5" r="2.5" fill="#1d2433"/><circle cx="37.5" cy="35.5" r="2.5" fill="#1d2433"/><path d="m16 24 3 3m10-9 2 4m9 1-3 4" stroke="#a8e878" stroke-width="3" stroke-linecap="round"/>`,
  `<path d="M4 47c3-8 9-7 11-6 4-5 22-5 26 0 3-1 9-1 11 6z" fill="#8a5a34" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><path d="M13 41c-2-14 4-23 15-23s17 9 15 23z" fill="#6a5462" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><path d="M11 22c0-12 8-17 17-17s17 5 17 17z" fill="#ffce28" stroke="#1d2433" stroke-width="4" stroke-linejoin="round"/><circle cx="28" cy="13" r="4.5" fill="#fff6dc" stroke="#1d2433" stroke-width="3"/><circle cx="21" cy="27" r="5" fill="#8ed6ff" stroke="#1d2433" stroke-width="3"/><circle cx="35" cy="27" r="5" fill="#8ed6ff" stroke="#1d2433" stroke-width="3"/><ellipse cx="28" cy="35" rx="4.5" ry="3.5" fill="#ff6f8a" stroke="#1d2433" stroke-width="2.5"/>`].map(s => s && `<svg viewBox="0 0 56 56">${s}</svg>`);
let huds = [];
function buildHuds() {
  $("huds").innerHTML = G.locals.map(() => `<div class="hud"><div class="list t o"></div><div class="item off"></div><div class="clov t o"></div><div class="lap t o"></div><div class="pos t o"></div><canvas class="map" width="260" height="208"></canvas><div class="pips t o"></div><div class="meter"><i></i></div><div class="msg t o"></div><div class="warn t o" hidden>Gnome incoming!</div><div class="ret t o" hidden>▼</div><div class="tags"></div></div>`).join("");
  huds = [...$("huds").children].map((el, i) => { const h = { el, k: G.locals[i], c: {} }; for (const n of ["list", "item", "clov", "lap", "pos", "map", "pips", "meter", "msg", "warn", "ret", "tags"]) h[n] = el.querySelector("." + n); return h; });
}
function pop(k, text, t = 1, col = "#fff") { const h = huds.find(h => h.k === k); if (!h) return; const s = document.createElement("span"); s.textContent = text; s.style.color = col; h.msg.replaceChildren(s); h.msgT = performance.now() + t * 1000; }
function feed(t) { const d = document.createElement("div"); d.textContent = t; $("feed").append(d); while ($("feed").children.length > 4) $("feed").firstChild.remove(); setTimeout(() => d.remove(), 4200); }
const mapOf = MAPS3D.map(({ t: T }) => { const MB = (() => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of T.P) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); } const s = Math.min(236 / (b - a), 184 / (d - c)); return (x, z) => [12 + (x - a) * s, 12 + (z - c) * s]; })();
const bg = (() => { const c = document.createElement("canvas"); c.width = 260; c.height = 208; const x = c.getContext("2d"); x.lineJoin = "round"; for (const [w, s] of [[20, "#1d2433"], [11, "#fff6dc"]]) { x.lineWidth = w; x.strokeStyle = s; x.beginPath(); let pen = 0; for (let i = 0; i <= T.N; i++) { const p = T.P[i % T.N]; if (p.sp?.fork && p.iw > 9) { pen = 0; continue; } pen ? x.lineTo(...MB(p.x, p.z)) : x.moveTo(...MB(p.x, p.z)); pen = 1; } x.stroke(); for (const is of T.isles) if (is.fork) for (const sd of [-1, 1]) { x.beginPath(); for (let d = 0; d <= is.n; d += 2) { const e = T.pt(is.s + d, sd * (T.isleW(is, d) * 1.25)); x.lineTo(...MB(e[0], e[2])); } x.stroke(); } T.P.forEach(p => { if (p.hw > 10.5 && !p.sp?.fork && T.isles.length) { x.beginPath(); x.arc(...MB(p.x, p.z), w / 2 + (p.hw - 9) * .75, 0, TAU); x.fillStyle = s; x.fill(); } }); } x.strokeStyle = "#1d2433"; x.lineWidth = 5; x.lineCap = "round"; for (const i of T.isles) { if (i.fork) continue; x.beginPath(); for (let d = 4; d <= i.n - 4; d += 2) x.lineTo(...(([a, , b]) => MB(a, b))(T.pt(i.s + d, i.c))); x.stroke(); } return c; })(); return { MB, bg }; });
const time = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`, setT = (h, k, v, html) => { if (h.c[k] !== v) { h.c[k] = v; html ? h[k].innerHTML = v : h[k].textContent = v; } };
const pv = new THREE.Vector3();
function place(h, el, k, cam, up) { pv.set(k.x, k.y + up, k.z).project(cam); const on = pv.z < 1 && Math.abs(pv.x) < 1.1; el.hidden = !on; if (on) el.style.transform = `translate(${((pv.x + 1) / 2 * h.el.clientWidth).toFixed(1)}px,${((1 - pv.y) / 2 * h.el.clientHeight).toFixed(1)}px) translate(-50%,-100%)`; }
const TAG_R = 48; // metres within which a name shows
let hudN = 0;
const FLAG = `<svg width="22" height="22" viewBox="0 0 22 22" role="img" aria-label="Finished"><path d="M4 2v19" stroke="#1d2433" stroke-width="4" stroke-linecap="round"/><path d="M4 2h16v11H4z" fill="#fff" stroke="#1d2433" stroke-width="2.4" stroke-linejoin="round"/><path d="M5 3h4v3H5zM13 3h4v3h-4zM9 6h4v3H9zM17 6h2v3h-2zM5 9h4v3H5zM13 9h4v3h-4z" fill="#1d2433"/></svg>`; // for racers who are home
function hud(now) {
  { const w = $("watch"), k = spectating() ? G.watch : null; if (k) { if (w.textContent !== k.name) w.textContent = k.name; place({ el: $("c") }, w, k, cams[0], 3.7 + (k.bigS || 0) * 2.3); } else w.hidden = true; } // who the camera is following behind the results
  hudN++; huds.forEach((h, i) => { const k = h.k; h.meter.firstChild.style.width = (k.drift ? clamp(k.meter, 0, 1) * 100 : 0) + "%"; h.meter.firstChild.className = k.meter > .5 ? "hot" : "";
    const tg = !k.fin && !k.st ? stompTarget(k) : null; if (tg) place(h, h.ret, tg, cams[i], 3 + Math.sin(now / 90) * .2); else h.ret.hidden = true;
    const hs = G.karts.filter(o => o !== k); while (h.tags.children.length < hs.length) { const d = document.createElement("div"); d.className = "tag t o"; h.tags.append(d); } // names of nearby racers, fading out with distance
    [...h.tags.children].forEach((d, j) => { const o = hs[j], r = o ? Math.hypot(o.x - k.x, o.z - k.z) : 1e9; if (r > TAG_R || Math.abs(o.y - k.y) > 12 || o.cloak > 0 || o.st === 3 || (o.x - cams[i].position.x) ** 2 + (o.z - cams[i].position.z) ** 2 < 25) { d.hidden = true; return; } if (d.textContent !== o.name) d.textContent = o.name; d.style.opacity = clamp((TAG_R - r) / 8, 0, 1).toFixed(2); place(h, d, o, cams[i], 3.6 + o.bigS * 2.3); });
    if (h.msgT && now > h.msgT) { h.msg.replaceChildren(); h.msgT = 0; }
    if (hudN % 4) return; setT(h, "pos", `${k.rank}<sup>${ord(k.rank).slice(1)}</sup>`, 1); const L = clamp(Math.floor(k.prog / LEN) + 1, 1, G.laps); if (L > k.lastLap && k.lastLap && !k.fin) { Snd.lap(); pop(k, L === G.laps ? "Final lap!" : "Lap " + L, 1.2); } if (L > k.lastLap) k.lastLap = L; setT(h, "lap", `Lap ${L}/${G.laps}<small>${time(Math.max(0, k.fin || G.t))}</small>`, 1);
    const ic = k.roll > 0 ? 1 + Math.floor(now / 90) % (ICON.length - 1) : k.item; setT(h, "item", ICON[ic] || "", 1); h.item.className = "item" + (ic ? "" : " off") + (k.clov >= 10 ? " ju" : ""); setT(h, "clov", "♣ " + k.clov); h.clov.classList.toggle("full", k.clov >= 10); setT(h, "pips", k.drift ? "●".repeat(k.chain) : "");
    const ml = !(k.cloak > 0) && !k.fin && G.moles.some(m => !m.done.has(k.i) && (m.tg === k.i || m.ju) && k.prog > m.p && k.prog - m.p < 170), gn = !(k.cloak > 0) && G.rockets.some(r => r.tg === k.i), inc = ml || gn || G.hives.some(b => b.ph === 2 && b.tg === k.i); const rx = G.rex && !G.rex.gone && !G.rex.out && G.rex.tg === k.i, qk = T.quake && G.t > 0 && G.t % QUAKE < 12 && gapS(k.s, T.quake[0]) > -20 && gapS(k.s, T.quake[1]) < 0, fl = T.flush && FLUSH - (G.t % FLUSH) < 2.2 && gapS(k.s, T.flush.s0) > -25 && gapS(k.s, T.flush.s1) < 0, mon = !(k.big > 0) && !(k.cloak > 0) && G.karts.some(o => o !== k && o.big > 0 && gapS(k.s, o.s) > 0 && gapS(k.s, o.s) < 20); const cr = !k.fin && T.crocs.some(c => c.tg === k.i && c.age < REACHED); const wv = onPier(k) && G.t > 0 && G.t % WAVE > 15 && G.t % WAVE < 18.4 && !(k.wvT > G.t); h.warn.hidden = !cr && !wv && !inc && !(k.bees > 0) && !mon && !fl && !rx && !qk; setT(h, "warn", cr ? "Crocodile! Hop or swerve!" : rx ? "T. rex! Boost!" : wv && !inc && !mon && !(k.bees > 0) ? "Wave! Hop over it!" : qk && !inc && !mon && !(k.bees > 0) ? "Watch the sky!" : fl && !inc && !mon && !(k.bees > 0) ? "Flush coming!" : ml ? "Mole incoming!" : mon && !gn ? "Monster behind you!" : gn ? "Gnome incoming!" : inc ? "Bees incoming!" : k.beeHop ? `${BEE_HOPS - k.beeHop} more hop${BEE_HOPS - k.beeHop > 1 ? "s" : ""}!` : `Hop ${BEE_HOPS} times in a row!`); if (inc && hudN % 12 === 0) Snd.warn();
    if (huds.length === 1) { const key = G.order.map(o => o.i + o.name + (o.st === 3 ? "x" : "") + (o.fin ? "f" : "")).join(); if (h.c.key !== key) { h.c.key = key; h.list.innerHTML = G.order.map((o, j) => `<div class="${o === k ? "me" : ""} ${o.st === 3 ? "ko" : ""}"><b>${j + 1}</b><img alt="" src="${FACES[o.ch]}"><span></span>${o.fin ? FLAG : ""}</div>`).join(""); [...h.list.children].forEach((d, j) => d.querySelector("span").textContent = G.order[j].name); }
      const x = h.map.getContext("2d"); x.clearRect(0, 0, 260, 208); const { MB, bg } = mapOf[LV]; x.drawImage(bg, 0, 0); for (const o of G.order.slice().reverse()) { if (o.cloak > 0 && o !== k) continue; const [a, b] = MB(o.x, o.z); x.beginPath(); x.arc(a, b, o === k ? 11 : 7.5, 0, TAU); x.fillStyle = "#" + CHARS[o.ch].kart.toString(16).padStart(6, "0"); x.fill(); x.lineWidth = o === k ? 5 : 3; x.strokeStyle = o === k ? "#fff" : "#1d2433"; x.stroke(); } } });
  if (!G.attract) { const c = G.t < 0 ? Math.ceil(-G.t) : 0; if (c !== G.cd) { if (c <= 3 && G.cd > c) { Snd.count(c === 0); G.locals.forEach(k => pop(k, c ? String(c) : "Mow!", c ? .8 : .9, c ? "#fff" : "#8cf06a")); } G.cd = c; }
    if (cupOver()) { for (const k of G.locals) k.fin ||= G.t; if (!S.crown) { S.crown = true; Snd.win(); } if ($("res").hidden) showResults(); else if (hudN % 20 === 0) fillResults(); } else if (S.crown = false, G.locals.length && G.locals.every(k => k.fin)) { G.doneT += 1; if ($("res").hidden && now - (G.finAt || (G.finAt = now)) > 2600) showResults(); if (!$("res").hidden && !G.paused) { if (hudN % 20 === 0) fillResults(); else if (hudN % 4 === 0) drawVote(); } } else G.finAt = 0; }
}
function showResults() { $("res").hidden = false; keys.clear(); fillResults(); if (G.locals.every(k => k.fin)) document.activeElement?.blur(); else $("b-again").focus({ preventScroll: true }); }
function drawVote() {
  const over = G.locals.length > 0 && G.locals.every(k => k.fin), hs = S.hs, cup = cupNow(), done = cupOver(), end = lastRace(cup), on = over && !done && (hs?.vo?.length > 0 || end), el = $("vote"); $("res").classList.toggle("crown", done); $("b-quit").textContent = done ? "Main menu" : "Quit to menu"; $("votehead").textContent = end ? "That was the last race!" : "Vote for the next map"; el.hidden = end; $("votebox").hidden = !on; $("res").classList.toggle("voting", on); const solo = S.net instanceof Net.SoloLink, wait = on ? racing() : [], b = $("b-again"); $("res").classList.toggle("left", done || on && hs.vt === null && (wait.length > 0 || $("res").classList.contains("left"))); // beside the action while others race, centred once the clock starts
  b.textContent = !over ? "Resume" : solo ? end ? "Standings" : "Start now" : "Don't wait"; b.hidden = done || over && !(on && S.host && (solo || (hs.vt === null && wait.length))); if (!on) return;
  if (el.dataset.id !== hs.id) { el.dataset.id = hs.id; el.replaceChildren(...hs.vo.map(m => { const c = document.createElement("button"), i = new Image(), n = document.createElement("b"), w = document.createElement("span"); i.src = SHOTS[m]; i.alt = ""; n.className = "t"; n.textContent = LEVELS[m].name; w.className = "who"; c.append(i, n, w); c.onclick = () => castVote(m); return c; })); }
  const mineV = S.net.peers().find(q => q.id === me())?.p.v; [...el.children].forEach((c, i) => { const m = hs.vo[i], who = voters(m), key = who.map(q => q.id + q.p.c).join(); c.setAttribute("aria-pressed", !!mineV && mineV[0] === hs.id && mineV[1] === m); if (c.dataset.k !== key) { c.dataset.k = key; c.lastChild.replaceChildren(...who.map(q => { const f = new Image(); f.src = FACES[q.p.c & 7]; f.alt = f.title = cleanName(q.p.n); return f; })); } });
  const left = hs.vt === null ? null : Math.ceil(hs.vt), t = left !== null ? `${end ? "Standings" : "Next race"} in ${left}` : wait.length ? `Waiting for ${wait.map(k => k.name).join(", ")}` : "Everyone is in!"; if ($("votemsg").textContent !== t) { $("votemsg").textContent = t; if (left !== null && left <= 5) Snd.tick(); } $("votebar").style.width = (hs.vt === null ? 100 : hs.vt / VOTE_T * 100) + "%";
}
function fillStandings(c) { const o = standings(c), w = G.karts[o[0]]; $("restitle").textContent = G.locals.length === 1 && G.locals[0] === w ? "You win the cup!" : `${w.name} wins the cup!`; drawVote();
  $("podium").replaceChildren(...[1, 0, 2].map(j => { const k = G.karts[o[j]], d = document.createElement("div"), im = new Image(), b = document.createElement("b"); im.src = FACES[k.ch]; im.alt = k.name; b.className = "t"; b.textContent = j + 1; d.className = "p" + (j + 1); d.append(im, b); return d; }));
  $("reslist").replaceChildren(...o.map((i, j) => { const k = G.karts[i], d = document.createElement("div"), b = document.createElement("b"), im = new Image(), n = document.createElement("span"), p = document.createElement("span"); if (G.locals.includes(k)) d.className = "me"; b.className = "t"; b.textContent = j + 1; im.src = FACES[k.ch]; im.alt = ""; n.textContent = k.name; p.textContent = `${c.pts[i]} points`; d.append(b, im, n, p); return d; })); }
function fillResults() { const cup = cupNow(); if (cup?.over) return fillStandings(cup); const over = G.locals.every(k => k.fin); $("restitle").textContent = G.paused || !over ? "Paused" : G.locals[0]?.rank === 1 ? "You win!" : "Results"; if (cup) { const s = document.createElement("small"); s.textContent = `Cup race ${cup.i} of ${cup.n}`; $("restitle").append(s); } drawVote();
  $("reslist").replaceChildren(...(cup?.last ? cup.last.map(i => G.karts[i]) : G.order).map((k, i) => { const d = document.createElement("div"); if (G.locals.includes(k)) d.className = "me"; const b = document.createElement("b"), im = new Image(), n = document.createElement("span"), o = document.createElement("span"), t = document.createElement("span"); b.className = "t"; b.textContent = i + 1; im.src = FACES[k.ch]; im.alt = ""; n.textContent = k.name; o.textContent = k.kos ? `${k.kos} mowed` : ""; o.style.cssText = "margin-left:auto;color:var(--red)"; t.style.marginLeft = 0; t.textContent = k.fin ? time(k.fin) : "racing"; if (!over) t.textContent = ""; d.append(b, im, n, o, t); if (cup) { const p = document.createElement("span"), add = over ? PTS[i] : 0; p.className = "pts"; p.innerHTML = `${add ? `<i>+${add}</i>` : ""}<b class="t">${cup.pts[k.i] + (cup.last ? 0 : add)}</b>`; p.title = "Cup points"; d.append(p); } return d; })); }
function togglePause() { if (G.attract) return; if (!$("res").hidden) { if (!G.locals.every(k => k.fin)) { $("res").hidden = true; G.paused = false; } return; } G.paused = S.net instanceof Net.SoloLink; showResults(); }

// ---- menus
const views = ["main", "split", "level", "online", "room"]; let view = "main"; const show = v => { view = v; for (const x of views) $("v-" + x).hidden = x !== v; $("logo").hidden = (v === "room" && innerHeight < 690) || (v === "level" && innerHeight < 790); };
function faces(el, key) { const card = document.createElement("div"); card.className = "stats"; card.setAttribute("aria-live", "polite"); el.after(card); el.innerHTML = FACES.map((f, i) => `<button aria-label="${CHARS[i].n}" title="${CHARS[i].n}, ${TYPES[CHARS[i].type].label.toLowerCase()}" data-i="${i}"><img alt="" src="${f}"></button>`).join(""); const upd = () => { for (const b of el.children) b.setAttribute("aria-pressed", b.dataset.i == Opt[key]); $("name").placeholder = CHARS[Opt.char].n; const c = CHARS[Opt[key]], y = TYPES[c.type]; card.innerHTML = `<div><b class="t">${c.n}</b><span>${y.label}</span></div><dl>${["Speed", "Turning"].map((n, i) => `<dt>${n}</dt><dd aria-label="${y.bar[i]} percent"><i style="width:${y.bar[i]}%"></i></dd>`).join("")}</dl>`; }; el.onclick = e => { const b = e.target.closest("button"); if (!b) return; Opt[key] = +b.dataset.i; store.set(key, Opt[key]); upd(); Snd.init(); Snd.ui(); }; upd(); }
function seg(el, items, key) { el.innerHTML = items.map(([v, n]) => `<button data-v="${v}">${n}</button>`).join(""); const upd = () => { for (const b of el.children) b.setAttribute("aria-pressed", b.dataset.v == Opt[key]); }; el.onclick = e => { const b = e.target.closest("button"); if (b) { Opt[key] = +b.dataset.v; segs.forEach(f => f()); } }; upd(); return upd; }
faces($("f1"), "char"); faces($("f2"), "char2"); const segs = []; for (const el of document.querySelectorAll(".lapsel")) segs.push(seg(el, [[3, "3 laps"], [5, "5 laps"]], "laps")); for (const el of document.querySelectorAll(".diffsel")) segs.push(seg(el, [[0, "Easy"], [1, "Normal"], [2, "Hard"]], "diff")); for (const el of document.querySelectorAll(".cupsel")) { segs.push(seg(el, [[0, "No cup"], [3, "3 races"], [4, "4 races"], [6, "6 races"]], "cup")); el.addEventListener("click", () => store.set("cup", Opt.cup)); }
const lvs = [...document.querySelectorAll(".levels")]; for (const el of lvs) { el.innerHTML = LEVELS.map((l, i) => `<button data-i="${i}"><img alt="" src="${SHOTS[i]}"><b class="t">${l.name}</b><span>${l.tag}</span></button>`).join(""); el.onclick = e => { const b = e.target.closest("button"); if (!b) return; Opt.lv = +b.dataset.i; store.set("level", Opt.lv); Snd.init(); Snd.ui(); markLevel(); if (G.attract) attract(); }; }
function markLevel() { for (const el of lvs) for (const b of el.children) b.setAttribute("aria-pressed", b.dataset.i == Opt.lv); } markLevel();
$("name").value = Opt.name; $("name").oninput = e => { Opt.name = e.target.value; store.set("name", Opt.name); };
const solo = np => { Snd.init(); S.np = np; closeSession(); openSession(new Net.SoloLink(), ""); hostStart(); };
let want = 1; const pickLevel = n => { want = n; Snd.init(); Snd.ui(); show("level"); }; $("b-solo").onclick = () => pickLevel(1); $("b-split").onclick = () => show("split"); $("b-split2").onclick = () => pickLevel(2); $("b-start").onclick = () => solo(want);
for (const b of document.querySelectorAll(".back")) b.onclick = () => { if (view === "online") stopJoin(); if (view === "room") { closeSession(); show("online"); } else show(view === "level" && want === 2 ? "split" : "main"); };
$("b-online").onclick = () => { Snd.init(); show("online"); };
const stopJoin = () => { S.tries = (S.tries || 0) + 1; S.busy = false; S.note = ""; Net.cancel(); };
const enter = async (code, create) => { stopJoin(); const mine = S.tries, say = m => { if (mine === S.tries) S.note = $("netmsg").textContent = m; }; S.busy = true; say(create ? "Opening a room…" : "Looking for the room…"); try { S.np = 1; const l = await Net.join(code, create, say); if (mine !== S.tries) { l.leave(); return; } S.busy = false; closeSession(); openSession(l, code); Net.lobby.set({ rm: code, n: cleanName(Opt.name, CHARS[Opt.char].n), c: Opt.char }); $("rcode").textContent = code; S.note = ""; show("room"); } catch (e) { if (mine !== S.tries) return; S.busy = false; S.note = Net.kind === "p2p" ? e.message : "Could not join that room. Try again in a moment."; } };
$("b-make").onclick = () => { const a = "BCDFGHJKLMNPRSTVWXZ"; enter(Array.from({ length: 4 }, () => a[Math.floor(Math.random() * a.length)]).join(""), true); };
$("b-link").onclick = async () => { const u = location.href.split("#")[0] + "#" + S.code; try { await navigator.clipboard.writeText(u); $("b-link").textContent = "Copied"; } catch { $("b-link").textContent = "#" + S.code; } setTimeout(() => $("b-link").textContent = "Copy link", 1600); };
Net.ready.then(k => { if (k !== "p2p") return; $("b-link").hidden = !/^http/.test(location.protocol); const c = location.hash.slice(1).toUpperCase(); if (/^[A-Z]{4}$/.test(c)) { $("code").value = c; show("online"); } }); // invite links end in #CODE
$("b-join").onclick = () => { const c = $("code").value.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (c.length === 4) enter(c); else S.note = "A room code has four letters."; }; $("code").onkeydown = e => { if (e.key === "Enter") $("b-join").click(); };
$("b-go").onclick = () => { Snd.init(); if (S.host) hostStart(); };
$("b-again").onclick = () => { if (!G.locals.every(k => k.fin)) togglePause(); else if (S.host && S.hs) { if (S.net instanceof Net.SoloLink) endVote(); else if (S.hs.vt === null) { S.hs.vt = VOTE_T; S.vl = performance.now(); } } };
$("b-menu").onclick = togglePause; $("b-quit").onclick = () => { closeSession(); attract(); show("main"); };
const vols = [...document.querySelectorAll(".vol")], volT = () => { const p = Math.round(Snd.volume * 100); for (const v of vols) { const r = v.querySelector("input"); r.value = p; r.style.setProperty("--p", p + "%"); v.querySelector("output").textContent = p + "%"; v.classList.toggle("off", !p); } };
for (const v of vols) { const r = v.querySelector("input"); r.oninput = () => { Snd.init(); Snd.volume = r.value / 100; volT(); }; r.onchange = () => Snd.ui(); v.querySelector("button").onclick = () => { Snd.init(); Snd.mute(); volT(); }; } volT(); // the menu and the pause screen each have one
for (const n of ["pointerup", "keydown"]) addEventListener(n, () => Snd.init(), { once: true }); // browsers allow sound only after the first tap or key
addEventListener("keydown", e => { if (e.code === "KeyM" && !typing(e)) { Snd.mute(); volT(); } });
const person = (c, n, r, tag = "div") => { const d = document.createElement(tag), i = new Image(), a = document.createElement("span"), b = document.createElement("span"); i.src = FACES[c & 7]; i.alt = ""; a.textContent = n; b.textContent = r; d.append(i, a, b); return d; };
setInterval(() => { if (!G.attract) return;
  if (view === "online") { const on = Net.online(); $("b-make").disabled = $("b-join").disabled = !on || !!S.busy; $("b-join").textContent = S.busy ? "Wait…" : "Join"; $("netmsg").textContent = S.note || (Net.kind === "wait" || (Net.kind === "room" && !on) ? "Connecting…" : Net.kind === "tabs" ? "Live rooms need this page open on claude.ai while signed in. Here, rooms only link tabs in this browser." : Net.kind === "p2p" ? "Open a room and share its code, or type a friend's code. Players connect directly to each other." : Net.kind === "none" ? "Online play is not available in this browser." : "Rooms open right now. Anyone with this page can join.");
    const R = {}; if (on) for (const q of Net.lobby.peers()) if (/^[A-Z0-9]{4}$/.test(q.p.rm || "")) (R[q.p.rm] ||= []).push(q.p); const key = JSON.stringify(R); if (key !== S.rk) { S.rk = key; $("rooms").replaceChildren(...Object.entries(R).map(([c, p]) => { const b = person(p[0].c | 0, `${cleanName(p[0].n)}'s garden`, `${p.length}/8`, "button"); b.onclick = () => enter(c); return b; })); } }
  if (view === "room" && S.net) { const P = people(), hid = S.host ? me() : P.find(q => q.p.h)?.id, key = JSON.stringify([P.map(q => [q.id, q.p.n, q.p.c]), hid]); if (key !== S.pk) { S.pk = key; $("ppl").replaceChildren(...P.map(q => person(q.p.c | 0, cleanName(q.p.n) + (q.id === me() ? " (you)" : ""), q.id === hid ? "Host" : ""))); } $("hostopts").hidden = !S.host; const hm = !S.host && P.find(q => q.id === hid)?.p.hs?.m; if (Number.isInteger(hm) && LEVELS[hm] && hm !== LV) { Opt.lv = hm; markLevel(); attract(); } $("b-go").disabled = !S.host; $("b-go").textContent = S.host ? "Start race" : "Waiting"; $("roommsg").textContent = S.net.live === false ? "Reconnecting to the matchmaking server… New players can join in a moment." : S.host ? "Bots fill the empty mowers." : hid ? `Next up: ${LEVELS[Opt.lv].name}${[3, 4, 6].includes(P.find(q => q.id === hid)?.p.hs?.cn) ? `, first of a ${P.find(q => q.id === hid).p.hs.cn}-race cup` : ""}. The host starts the race.` : "Looking for the host…"; } }, 300);

// ---- main loop
let W = 0, H = 0;
function resize() { const h = innerHeight, w = innerWidth, ih = Math.round(clamp(h, 260, 330)), iw = Math.round(ih * w / h); W = iw; H = ih; renderer.setSize(iw, ih, false); } addEventListener("resize", resize); resize();
let last = performance.now(), T0 = 0;
function advance(now) { let dt = Math.min(.25, (now - last) / 1000); last = now; if (G.on) { const n = Math.max(1, Math.ceil(dt * 62)); for (let i = 0; i < n; i++) if (dt > 0) tick(dt / n); } session(now); return dt; }
function frame(now) {
  requestAnimationFrame(frame); if (now <= last) return; const dt = Math.min(.05, advance(now)); if (!G.paused) T0 += dt; U.uTime.value = T0;
  if (!G.paused) { for (const k of G.karts) drawKart(k, dt, T0); world.anim(T0, dt); world.bales(G.t); world.hazards(G.t, dt); fumes(dt); Parts.step(dt); }
  const sp = spectating(), n = sp ? 1 : Math.max(1, G.locals.length); document.body.classList.toggle("spec", sp); renderer.setScissorTest(n > 1); 
  for (let i = 0; i < n; i++) { const cam = cams[i], h = Math.floor(H / n), y = n > 1 ? (1 - i) * h : 0; cam.aspect = W / h; if (sp) spectate(cam, T0, dt); else if (G.attract || !G.locals[i]) showreel(cam, T0); else if (!G.paused) chase(cam, G.locals[i], G.camS[i], dt); renderer.setViewport(0, y, W, h); renderer.setScissor(0, y, W, h); U.uSnap.value.set(W / 2, h / 2); mood(cam, cam.position.y); if (!i) Snd.under(G.attract ? 0 : cam.und || 0); Parts.mat.uniforms.uH.value = h * .9; world.sky.position.copy(cam.position); cam.updateMatrixWorld(); renderer.setClearColor(U.uFog.value); renderer.clear(); renderer.render(scene, cam); }
  hud(now); for (let i = 0; i < 2; i++) { const k = sp ? i ? null : G.watch : G.locals[i]; Snd.engine(i, !!k && !G.paused && k.st !== 3, k ? Math.abs(k.sp) : 0, k?.boost > 0, k?.cutT > 0, k?.big > 0); }
}
// a hidden tab still has to run its mower (and, for a host, the bots)
try { const w = new Worker(URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),40)"], { type: "text/javascript" }))); w.onmessage = () => { if (document.hidden && S.net && !(S.net instanceof Net.SoloLink)) advance(performance.now()); }; } catch {}
attract(); requestAnimationFrame(frame);

// Low-poly riding mowers and their drivers.
// top: top-speed multiplier, turn: steering and slide multiplier. bar: what the menu shows (percent).
const TYPES = {
  fast: { label: "Fast", top: 1.035, turn: .86, bar: [96, 50] },
  mid: { label: "All-round", top: 1, turn: 1, bar: [73, 73] },
  turn: { label: "Good turning", top: .965, turn: 1.2, bar: [50, 96] }
};
const CHARS = [
  { n: "Rusty", type: "mid", kind: "fox", fur: 0xf08a3c, alt: 0xfff2de, kart: 0xe23a2e, shirt: 0x2f6fd0 },
  { n: "Bramble", type: "mid", kind: "badger", fur: 0x4a4e5c, alt: 0xf6f4f0, kart: 0x2f9a4a, shirt: 0xe8a62a },
  { n: "Pip", type: "turn", kind: "mouse", fur: 0xd8c8b8, alt: 0xff9db0, kart: 0xffcf24, shirt: 0xd23a6a },
  { n: "Duke", type: "fast", kind: "dog", fur: 0xc08a58, alt: 0xf6e6cc, kart: 0x2c6fe0, shirt: 0xf4f0e4 },
  { n: "Petal", type: "turn", kind: "rabbit", fur: 0xfaf2f0, alt: 0xffa8c0, kart: 0xff6fa8, shirt: 0x58c0b0 },
  { n: "Moss", type: "turn", kind: "frog", fur: 0x6cc83c, alt: 0xe6f6a8, kart: 0x18a6a0, shirt: 0x7a4ac8 },
  { n: "Hilda", type: "fast", kind: "cow", fur: 0xffffff, alt: 0xf6a8a0, kart: 0x8a4ae0, shirt: 0x4aa0e8 },
  { n: "Boris", type: "fast", kind: "bear", fur: 0x7a4e30, alt: 0xe0b888, kart: 0x3a3c48, shirt: 0xf07a1c }];

function headGB(c) {
  const g = new GB(), F = c.fur, A = c.alt, K = 0x1c1a22, W = 0xffffff, eye = (x, y, z, s = 1) => { for (const q of [-1, 1]) { g.ball(.19 * s, W, [x * q, y, z], [.85, 1.25, .6]); g.ball(.09 * s, K, [x * q * .9, y - .01, z + .1 * s], [.9, 1.3, .6], [5, 4]); } };
  const ears = (x, y, z, r, s, col = F) => { for (const q of [-1, 1]) g.ball(r, col, [x * q, y, z], s); };
  switch (c.kind) {
    case "fox": g.ball(.52, F, [0, 0, 0], [1.05, .95, .95]); g.cone(.3, .75, 6, F, [0, -.12, .62], [Math.PI / 2, 0, 0]); g.ball(.34, A, [0, -.24, .36], [1.15, .6, .9]); g.ball(.1, K, [0, -.1, .98]); for (const q of [-1, 1]) { g.cone(.22, .55, 4, F, [q * .34, .6, 0], [0, 0, -q * .25]); g.cone(.12, .32, 4, A, [q * .34, .54, .09], [0, 0, -q * .25]); } eye(.2, .14, .42); break;
    case "badger": g.ball(.54, A, [0, 0, 0]); g.box(.22, .2, .9, F, [.29, .2, .18], [.3, 0, -.3]); g.box(.22, .2, .9, F, [-.29, .2, .18], [.3, 0, .3]); g.ball(.3, A, [0, -.16, .5], [.9, .7, 1.1]); g.ball(.12, K, [0, -.06, .82]); ears(.44, .42, -.05, .17, [1, 1, .6]); eye(.22, .14, .45, .9); break;
    case "mouse": g.ball(.48, F, [0, 0, 0]); g.cone(.3, .5, 7, F, [0, -.12, .48], [Math.PI / 2, 0, 0]); g.ball(.1, 0xff6f8a, [0, -.12, .74]); ears(.48, .48, -.05, .36, [1, 1, .3]); ears(.48, .48, .03, .25, [1, 1, .3], A); eye(.19, .12, .4); g.box(.2, .18, .06, W, [0, -.36, .5]); break;
    case "dog": g.ball(.55, F, [0, .02, 0]); g.ball(.36, A, [0, -.2, .42], [1.2, .75, .9]); g.ball(.14, K, [0, -.06, .74], [1.3, .9, 1]); for (const q of [-1, 1]) g.box(.18, .62, .34, 0x7a4e30, [q * .56, -.02, -.04], [0, 0, q * .22]); eye(.22, .18, .44); g.box(.16, .2, .06, 0xff6f8a, [0, -.45, .66], [.3, 0, 0]); break;
    case "rabbit": g.ball(.5, F, [0, 0, 0]); g.ball(.24, F, [0, -.18, .4], [1.3, .8, .8]); g.ball(.08, 0xff6f8a, [0, -.08, .6]); for (const q of [-1, 1]) { g.ball(.18, F, [q * .24, .85, -.05], [.9, 3, .6]); g.ball(.1, A, [q * .24, .85, .06], [.9, 3, .5]); } eye(.2, .12, .4); g.box(.2, .18, .06, W, [0, -.36, .5]); break;
    case "frog": g.ball(.56, F, [0, -.08, 0], [1.15, .8, 1]); g.ball(.48, A, [0, -.24, .14], [1.15, .55, 1]); for (const q of [-1, 1]) { g.ball(.27, F, [q * .32, .36, .12]); g.ball(.2, W, [q * .32, .4, .26]); g.ball(.1, K, [q * .3, .4, .42], [1.3, .7, .6]); } g.box(.8, .05, .06, 0x2f6a1c, [0, -.14, .56]); break;
    case "cow": g.ball(.52, F, [0, 0, 0]); g.ball(.36, A, [0, -.2, .42], [1.25, .8, .8]); for (const q of [-1, 1]) { g.ball(.05, K, [q * .15, -.12, .74]); g.cone(.1, .36, 5, 0xf0e0b0, [q * .3, .58, 0], [0, 0, -q * .4]); g.ball(.2, K, [q * .6, .2, -.04], [1.4, .7, .5]); } g.ball(.26, K, [.26, .22, .3], [1, 1, .6]); eye(.21, .18, .44); break;
    case "bear": g.ball(.58, F, [0, 0, 0]); g.ball(.3, A, [0, -.16, .46], [1.1, .8, .9]); g.ball(.12, K, [0, -.04, .74], [1.3, .9, 1]); ears(.42, .46, -.02, .2, [1, 1, .6]); ears(.42, .46, .06, .12, [1, 1, .6], A); eye(.2, .16, .48, .9); break;
  }
  return g;
}
function makeKart(ci) {
  const c = CHARS[ci], fast = c.type === "fast", nimble = c.type === "turn", Y = 0xffce28, G = new THREE.Group(), body = new THREE.Group(), g = new GB(), k = c.kart, D = 0x33343e, L = 0xd8dbe2;
  g.box(1.9, .34, 1.35, k, [0, .42, .05], 0, [.86, .8]); g.box(2.02, .1, 1.5, 0xffe14a, [0, .27, .05]); // cutting deck
  g.box(.7, .34, .5, D, [-1.12, .42, .1], [0, 0, .2]); // grass chute
  g.box(.95, .3, 2.5, D, [0, .62, 0]); // frame
  g.box(1.02, .62, 1.15, k, [0, .98, .92], 0, [.82, .86, -.04]); g.box(.72, .4, .08, D, [0, .94, 1.5]); for (const x of [-.22, 0, .22]) g.box(.07, .36, .1, L, [x, .94, 1.52]);
  for (const x of [-1, 1]) g.ball(.15, 0xfff4b0, [x * .4, 1.12, 1.44], [1, 1, .7], [6, 5]);
  g.box(.2, .03, 1.0, 0xffffff, [0, 1.3, .9], [.02, 0, 0]);
  let pipes; // where the smoke comes out: [x, y, z]
  const LEAN = .375, stack = (x, y, z, a, b, h, hex, up, n = 8) => g.cyl(a, b, h, n, hex, [x + Math.sin(LEAN) * up, y + Math.cos(LEAN) * up, z], [0, 0, -LEAN]), tip = (x, y, z, up) => [x + Math.sin(LEAN) * up, y + Math.cos(LEAN) * up, z]; // front stacks lean out to the left, clear of the driver's head
  if (fast) { // two fat exhausts sweeping up behind the seat, and a wing over them
    pipes = [[-.5, 1.62, -2.02], [.5, 1.62, -2.02]]; g.box(1.05, .5, .62, D, [0, 1.0, -1.3], 0, [.86, .86]); g.box(.7, .16, .5, L, [0, 1.3, -1.3]);
    for (const x of [-1, 1]) { g.ball(.2, 0xaeb4be, [x * .46, 1.12, -1.3], [1, 1, 1], [7, 5]); g.cyl(.15, .15, .55, 8, 0xaeb4be, [x * .48, 1.2, -1.5], [-1.1, 0, 0]); g.cyl(.24, .17, .52, 9, L, [x * .5, 1.45, -1.83], [-.95, 0, 0]); g.cyl(.17, .17, .04, 9, 0x1c1a22, [x * .5, 1.61, -2.05], [-.95, 0, 0]); g.box(.12, .95, .24, k, [x * .3, 1.72, -1.28], [-.16, 0, 0]); }
    g.box(2.05, .13, .66, k, [0, 2.2, -1.42], [.14, 0, 0]); for (const x of [-1, 1]) g.box(.1, .46, .82, k, [x * 1.04, 2.2, -1.42]); g.box(1.9, .05, .12, 0xffffff, [0, 2.24, -1.72], [.14, 0, 0]);
  } else if (nimble) { // a tall stack, a roll bar, and the front suspension on show
    pipes = [tip(.42, 1.12, .72, 1.18)]; stack(.42, 1.12, .72, .1, .1, 1.05, L, .53); stack(.42, 1.12, .72, .15, .15, .2, D, 1.04); stack(.42, 1.12, .72, .18, .18, .07, D, 1.14);
    for (const x of [-1, 1]) { g.cyl(.075, .075, 1.05, 6, Y, [x * .56, 1.5, -1.12]); g.ball(.09, Y, [x * .5, 2.05, -1.12], [1, 1, 1], [6, 5]); g.cyl(.06, .06, .8, 6, Y, [x * .56, 1.35, -1.42], [.65, 0, 0]); } g.cyl(.075, .075, 1.02, 6, Y, [0, 2.06, -1.12], [0, 0, Math.PI / 2]);
    g.cyl(.075, .075, 1.5, 6, Y, [0, .38, 1.2], [0, 0, Math.PI / 2]); for (const x of [-1, 1]) { g.cyl(.1, .1, .26, 7, 0x8a919e, [x * .56, .38, 1.2], [0, 0, Math.PI / 2]); g.cyl(.05, .05, .62, 5, 0x8a919e, [x * .6, .72, 1.08], [0, 0, x * .3]); for (let i = 0; i < 4; i++) g.add(new THREE.TorusGeometry(.115, .035, 4, 8), Y, [x * (.66 - i * .035), .54 + i * .12, 1.08], [Math.PI / 2, x * .3, 0], [1, 1, 1], .1); }
  } else { pipes = [tip(.4, 1.12, .62, 1.06)]; stack(.4, 1.12, .62, .08, .08, .95, L, .47, 6); stack(.4, 1.12, .62, .12, .09, .16, D, .98, 6); } // exhaust
  g.box(.9, .16, .72, D, [0, .92, -.5]); g.box(.9, .66, .16, D, [0, 1.26, -.88], [-.15, 0, 0]);
  for (const x of [-1, 1]) g.box(.42, .14, .95, k, [x * .82, 1.0, -.72], 0, [1, .8]); // fenders
  g.cyl(.05, .05, .7, 5, D, [0, 1.25, .3], [-.6, 0, 0]); g.add(new THREE.TorusGeometry(.26, .06, 5, 9), D, [0, 1.52, .1], [1.0, 0, 0]);
  if (nimble) { g.box(1.3, .56, .62, k, [0, 1.0, -1.44], 0, [.9, .86]); g.box(1.2, .07, .56, D, [0, 1.3, -1.44]); g.box(.62, .3, .06, 0xffffff, [0, 1.0, -1.76]); g.box(.42, .16, .08, k, [0, 1.0, -1.77]); } // a small toolbox keeps the tail light
  else if (fast) { g.box(.62, .3, .06, 0xffffff, [0, .98, -1.62]); g.box(.42, .16, .08, k, [0, .98, -1.63]); }
  else { g.box(1.25, .86, .72, 0xf2e6c4, [0, 1.12, -1.36], 0, [.86, .8]); g.box(1.3, .12, .78, k, [0, 1.52, -1.36]); g.box(.7, .34, .06, 0xffffff, [0, 1.14, -1.74]); g.box(.5, .2, .08, k, [0, 1.14, -1.75]); } // clippings bag
  // driver
  g.ball(.42, c.shirt, [0, 1.36, -.48], [1, 1.1, .85]); for (const x of [-1, 1]) { g.cyl(.11, .11, .62, 5, c.fur, [x * .36, 1.5, -.18], [1.25, 0, x * .35]); g.ball(.14, 0xffffff, [x * .24, 1.56, .08], [1, 1, 1], [5, 4]); g.box(.2, .2, .55, 0x3a5a9a, [x * .24, 1.04, -.08]); g.box(.22, .2, .34, 0x6a3a1c, [x * .24, .9, .26]); }
  body.add(g.mesh());
  const head = headGB(c).mesh(); head.position.set(0, 2.12, -.42); head.scale.setScalar(1.12); body.add(head); G.add(body);
  const wheels = []; const fx = nimble ? .93 : .82, fz = nimble ? 1.16 : .98, rw = fast ? .58 : .46; for (const [x, z, r, w] of [[-fx, fz, .36, .34], [fx, fz, .36, .34], [-.95, -.74, .58, rw], [.95, -.74, .58, rw]]) { const q = new GB(); q.cyl(r, r, w, 9, D, [0, 0, 0], [0, 0, Math.PI / 2]); q.cyl(r * .55, r * .55, w + .06, 7, 0xffe14a, [0, 0, 0], [0, 0, Math.PI / 2]); q.box(w + .08, r * .24, r * .9, D, [0, 0, 0]); const h = new THREE.Group(), m = q.mesh(); h.add(m); h.position.set(x, r, z); h.r = r; h.spin = m; G.add(h); wheels.push(h); }
  const sh = new THREE.Mesh(new THREE.CircleGeometry(1.5, 10), makeMat(TX.white, { alpha: .34, lit: 0, vc: false })); sh.material.uniforms.uTint.value = new THREE.Color(0, 0, .04); sh.material.polygonOffset = true; sh.material.polygonOffsetFactor = -4; sh.material.polygonOffsetUnits = -4; sh.geometry.rotateX(-Math.PI / 2); sh.geometry.scale(.95, 1, 1.25); sh.renderOrder = 1;
  const sm = makeMat(TX.white, { alpha: .34, add: true, lit: 1, fog: 0, vc: false }); sm.uniforms.uTint.value.set(0x4ab8ff); const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 1), sm); shield.position.y = 1.1; shield.visible = false; G.add(shield);
  return { G, body, head, wheels, sh, shield, pipes };
}
const RAKE = (() => { const g = new GB(); g.cyl(.08, .08, 3, 5, 0xc88a4c, [0, .14, -.6], [Math.PI / 2, 0, 0]); g.box(1.5, .14, .16, 0xe23a2e, [0, .14, .95]); for (let i = 0; i < 6; i++) g.cone(.07, .55, 4, 0xd8dbe2, [-.65 + i * .26, .4, .98]); return g.geo(); })();
const ROCKET = (() => { const g = new GB(); g.cyl(.42, .42, 1.5, 8, 0x2f6fd0, [0, 0, -.3], [Math.PI / 2, 0, 0]); g.ball(.46, 0xf3b88c, [0, 0, .5]); g.ball(.4, 0xffffff, [0, -.22, .6], [1, .9, 1]); g.cone(.48, 1.2, 8, 0xe23a2e, [0, .1, 1.15], [Math.PI / 2 - .1, 0, 0]); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.box(.08, .6, .5, 0xffd21f, [Math.sin(a) * -.55, Math.cos(a) * .55, -.85], [0, 0, a]); } g.cyl(.3, .4, .3, 8, 0x33343e, [0, 0, -1.15], [Math.PI / 2, 0, 0]); return g.geo(); })();
const HIVE = (() => { const g = new GB(); [[.42, -.62], [.68, -.3], [.78, .06], [.66, .42], [.4, .72]].forEach(([r, y], i) => g.cyl(r * .86, r, .37, 9, i & 1 ? 0xf0a820 : 0xffce4a, [0, y, 0])); g.ball(.24, 0x4a2a12, [0, -.12, .7], [1, 1.1, .5]); g.cyl(.1, .1, .4, 5, 0x7a4a2a, [0, 1, 0]); return g.geo(); })();
// a loose ball of bees; two of these spin against each other to make a swarm
const BEES = (() => { const g = new GB(); for (let i = 0; i < 8; i++) { const a = i * 2.4, y = (i / 7 - .5) * 1.7, r = 1.7 - Math.abs(y) * .5, x = Math.cos(a) * r, z = Math.sin(a) * r; g.ball(.21, 0xffce28, [x, y, z], [1, .9, 1.35], [6, 5]); g.ball(.215, 0x1c1a22, [x, y, z - .06], [1.02, .93, .5], [6, 4]); for (const q of [-1, 1]) g.ball(.15, 0xffffff, [x + q * .17, y + .2, z], [1.1, .25, .7], [5, 3]); } return g.geo(); })();
function makeSwarm() { const G = new THREE.Group(), a = new THREE.Mesh(BEES, MAT.white), c = new THREE.Mesh(BEES, MAT.white); c.scale.set(.7, .8, .7); G.add(a, c); G.spin = t => { a.rotation.y = t * 5; c.rotation.y = -t * 7; a.position.y = Math.sin(t * 9) * .15; c.position.y = Math.cos(t * 11) * .2; }; return G; }
const BIG = .7625; // a monster mower is this much larger again
// the Mole Express: a miner mole riding a wave of soil, facing +z
const MOLE = (() => { const g = new GB(), F = 0x5a4652, P = 0xff9db0; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.ball(.62, i & 1 ? 0x8a5a34 : 0x6e4626, [Math.cos(a) * 1.15, .16, Math.sin(a) * 1.15], [1, .8, 1], [6, 4]); }
  g.ball(.95, F, [0, .85, 0], [1, 1.25, 1], [10, 8]); g.ball(.66, 0x8a7480, [0, .75, .42], [.85, 1.05, .8], [8, 6]); g.cone(.34, .8, 8, 0x8a7480, [0, 1.3, .98], [Math.PI / 2, 0, 0]); g.ball(.2, 0xff6f8a, [0, 1.3, 1.4], [1.1, 1, 1], [7, 5]);
  for (const q of [-1, 1]) { g.ball(.3, P, [q * .95, .95, .62], [1, .75, 1.15], [7, 5]); for (let i = -1; i < 2; i++) g.cone(.07, .34, 4, 0xffffff, [q * .95 + i * .15, .98, 1], [Math.PI / 2, 0, 0]); g.cyl(.25, .25, .16, 10, 0x33343e, [q * .3, 1.62, .78], [Math.PI / 2 - .2, 0, 0]); g.cyl(.17, .17, .18, 10, 0x8ed6ff, [q * .3, 1.62, .8], [Math.PI / 2 - .2, 0, 0]); }
  g.ball(.86, 0xffce28, [0, 1.82, -.06], [1, .72, 1.05], [10, 6]); g.cyl(.98, .98, .1, 12, 0xffce28, [0, 1.8, .06]); g.box(.18, .1, 1.5, 0xe8a020, [0, 2.4, -.06]); g.cyl(.24, .28, .22, 9, 0x33343e, [0, 2.06, .84], [Math.PI / 2 - .25, 0, 0]); g.ball(.2, 0xfff6c8, [0, 2.08, .95], [1, 1, .6], [7, 5]); return g.geo(); })();

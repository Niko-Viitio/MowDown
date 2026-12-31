// PS1-style rendering: vertex snapping, partly affine textures, 15-bit dither, tiny procedural textures.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const wrapA = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
function rng(seed) { // deterministic, so every player sees the same garden
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const noise2 = (() => { // smooth value noise
  const r = rng(77), g = new Float32Array(4096).map(() => r());
  const at = (x, y) => g[((x & 63) << 6) | (y & 63)];
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
})();

const U = { // uniforms shared by every material
  uSnap: { value: new THREE.Vector2(320, 150) }, uTime: { value: 0 },
  uFog: { value: new THREE.Color(0xbfe4ee) }, uFogR: { value: new THREE.Vector2(110, 430) },
  uSun: { value: new THREE.Vector3(0.45, 0.8, 0.35).normalize() }, uMood: { value: new THREE.Vector3(1, 1, 1) } // light colour of the level
};
const VERT = `
uniform vec2 uSnap; uniform float uTime; uniform vec3 uSun; uniform vec2 uScroll; uniform vec2 uFogR; uniform float uLit; uniform vec3 uMood;
varying vec3 vC; varying vec2 vUvP; varying vec3 vUvW; varying float vFog;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec3 n = normalize(mat3(m) * normal);
  vec4 wp = m * vec4(position, 1.0);
  #ifdef SWAY
    wp.x += sin(uTime * 2.2 + wp.x * .4 + wp.z * .3) * .12 * position.y;
  #endif
  vec4 p = projectionMatrix * viewMatrix * wp;
  if (p.w > .3) p.xy = floor(p.xy / p.w * uSnap + .5) / uSnap * p.w;
  gl_Position = p;
  float l = max(dot(n, uSun), 0.0);
  vec3 light = mix(vec3(1.0), vec3(.56, .60, .74) + vec3(.66, .58, .40) * l + vec3(.10) * max(n.y, 0.), uLit);
  vC = light * uMood;
  #ifdef USE_COLOR
    vC *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vC *= instanceColor;
  #endif
  vec2 q = uv + uScroll * uTime;
  vUvP = q; vUvW = vec3(q * p.w, p.w);
  vFog = smoothstep(uFogR.x, uFogR.y, p.w);
}`;
const FRAG = `
uniform sampler2D map; uniform vec3 uFog; uniform float uAlpha; uniform float uAff; uniform vec3 uTint; uniform float uFogK; uniform float uTime;
varying vec3 vC; varying vec2 vUvP; varying vec3 vUvW; varying float vFog;
float bayer(vec2 p){ p = mod(floor(p), 4.0); float a = mod(p.x + p.y, 2.0), b = floor(p.x*.5), c = floor(p.y*.5);
  return (mod(p.x+p.y,2.0)*8. + mod(b+c,2.0)*2. + mod(p.y,2.0)*4. + mod(c,2.0)) / 16.; }
void main(){
  vec2 uv = mix(vUvP, vUvW.xy / vUvW.z, uAff);
  vec4 t = texture2D(map, uv);
  if (t.a < .5) discard;
  vec3 c = t.rgb * vC * uTint;
  c = mix(c, uFog, vFog * uFogK);
  #ifdef GLOW // texels saved with part of their alpha missing shine in running rainbow colours, whatever the light
    float on = smoothstep(.97, .8, t.a);
    vec3 hue = .5 + .5 * cos(6.2832 * (uTime * .45 - uv.y * GLOW - uv.x * .35 + vec3(0., .67, .33)));
    c = mix(c, mix(min(hue * 1.35 + .08, 1.) * t.rgb, uFog, vFog * .35), on);
  #endif
  c = floor(clamp(c, 0., 1.) * 31. + bayer(gl_FragCoord.xy)) / 31.;
  gl_FragColor = vec4(c, uAlpha);
}`;
function makeMat(map, o = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, vertexColors: o.vc !== false,
    side: o.side || THREE.FrontSide, transparent: !!o.alpha, depthWrite: !o.alpha,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, defines: { ...(o.sway ? { SWAY: 1 } : {}), ...(o.glow ? { GLOW: o.glow.toFixed(2) } : {}) },
    uniforms: { ...U, map: { value: map }, uAlpha: { value: o.alpha || 1 }, uAff: { value: o.aff ?? 0 }, uLit: { value: o.lit ?? 1 },
      uTint: { value: new THREE.Color(1, 1, 1) }, uScroll: { value: new THREE.Vector2(...(o.scroll || [0, 0])) }, uFogK: { value: o.fog ?? 1 }, ...(o.fog === 0 || o.bright ? { uMood: { value: new THREE.Vector3(1, 1, 1) } } : {}) }
  });
  return m;
}
function tex(fn, w = 64, h = w) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = (y * w + x) * 4; d[i] = clamp(c[0], 0, 255); d[i + 1] = clamp(c[1], 0, 255); d[i + 2] = clamp(c[2], 0, 255); d[i + 3] = c[3] ?? 255; }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const R0 = rng(5);
const sp = (n, s = 64) => { const a = []; for (let i = 0; i < n; i++) a.push([R0() * s, R0() * s, R0()]); return a; };
const near = (pts, x, y, s = 64) => { let b = 1e9, w = 0, p2 = 1e9; for (const p of pts) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); dx = Math.min(dx, s - dx); dy = Math.min(dy, s - dy); const d = dx * dx + dy * dy; if (d < b) { p2 = b; b = d; w = p[2]; } else if (d < p2) p2 = d; } return [Math.sqrt(b), w, Math.sqrt(p2)]; };
const peb = sp(26), blot = sp(18), leaf = sp(70), slab = sp(11);
const TX = {
  white: tex(() => [255, 255, 255], 4),
  dirt: tex((x, y) => { const p = near(peb, x, y), b = near(blot, x, y); let c = shade([214, 164, 104], .9 + b[1] * .14 + R0() * .07); if (p[0] < 2 + p[1] * 1.6) c = shade([238, 204, 152], p[0] < 1.6 ? 1.02 : .8); return c; }),
  slab: tex((x, y) => { const p = near(slab, x, y); if (p[2] - p[0] < 1.8) return shade([122, 134, 92], .85 + R0() * .2); return shade([222, 206, 176], .84 + p[1] * .2 + R0() * .06); }),
  grass: tex((x, y) => { const b = near(leaf, x, y); return shade([108, 186, 58], .82 + b[1] * .2 + R0() * .14 + ((x * 3 + y) % 7 === 0 ? .1 : 0)); }),
  hedge: tex((x, y) => { const b = near(leaf, x, y); const fl = b[1] > .95 && b[0] < 2.2; if (fl) return [255, 236, 240]; return shade([58, 138, 56], (b[0] < 2 ? 1.25 : b[0] < 3.6 ? .98 : .62) * (.85 + b[1] * .3)); }),
  plank: tex((x, y) => { const k = Math.floor(x / 16), e = x % 16; if (e === 0) return [92, 54, 30]; const nail = (e === 7 || e === 8) && (y % 32 === 4 || y % 32 === 5); return nail ? [90, 90, 96] : shade([204, 142, 82], (.86 + (k * 37 % 10) / 50) + Math.sin(y * .4 + k * 9 + Math.sin(y * .13) * 3 + e * .3) * .06); }),
  picket: tex((x, y) => { const e = x % 16; const top = y > 52 ? Math.abs(e - 7.5) < (64 - y) * .55 : true; const rail = (y > 14 && y < 20) || (y > 38 && y < 44); if ((e > 1 && e < 14 && top)) return shade([250, 246, 236], e === 2 || e === 13 ? .82 : 1); return rail ? [212, 208, 200] : [0, 0, 0, 0]; }),
  bark: tex((x, y) => shade([140, 92, 56], .72 + noise2(x * .5, y * .07) * .5 + (noise2(x * .5 + 9, y * .07) > .62 ? -.25 : 0))),
  water: tex((x, y) => { const v = Math.sin(x * TAU / 64 * 2 + Math.sin(y * TAU / 64) * 2) + Math.sin(y * TAU / 64 * 3 + Math.sin(x * TAU / 64 * 2)); return v > 1.35 ? [214, 246, 250] : v > .5 ? [84, 190, 220] : [48, 150, 200]; }),
  checker: tex((x, y) => ((x >> 3) + (y >> 3)) & 1 ? [250, 248, 240] : [28, 26, 34], 16),
  crate: tex((x, y) => { const e = Math.min(x, y, 63 - x, 63 - y); if (e < 7) return shade([176, 108, 48], e === 0 || e === 6 ? .5 : 1 + R0() * .08);
    const q = ["01110", "11011", "00011", "00110", "00100", "00000", "00100"], n = R0(), lit = (a, b) => q[Math.floor((56 - b) / 6.9)]?.[Math.floor((a - 14.5) / 7)] === "1"; if (lit(x, y)) return [255, 255, 255, 200]; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, 2], [2, -2], [-2, -2]]) if (lit(x + a, y + b)) return [58, 26, 74]; return shade([214, 146, 72], ((x + y) % 14 < 1 ? .72 : .95) + n * .06); }),
  roof: tex((x, y) => { const r = Math.floor(y / 8), e = (x + (r & 1) * 8) % 16; return shade([206, 74, 54], (y % 8 === 0 ? .55 : e === 0 ? .7 : .92) + R0() * .1); }),
  siding: tex((x, y) => shade([250, 238, 208], y % 10 === 0 ? .74 : .98 - (y % 10) * .01)),
  tuft: tex((x, y) => { for (let i = 0; i < 9; i++) { const bx = 5 + i * 6.6, h = 34 + (i * 53 % 29), l = (i * 31 % 13 - 6) * .5; const cx = bx + l * (y / h) * (y / h) * 3, w = 3.4 * (1 - y / h); if (y < h && Math.abs(x - cx) < w) return shade([134, 208, 66], .62 + y / 64 * .75 + (i % 3) * .06); } return [0, 0, 0, 0]; }),
  sand: tex((x, y) => { const b = near(leaf, x, y); return shade([248, 220, 162], .93 + b[1] * .08 + R0() * .06 - (Math.sin(y * TAU / 16 + Math.sin(x * TAU / 64) * 2.2) > .82 ? .07 : 0)); }),
  track: tex((x, y) => { const p = near(peb, x, y), b = near(blot, x, y); let c = shade([222, 170, 112], .9 + b[1] * .12 + R0() * .06); if (p[1] > .7 && p[0] < 2.4) c = p[1] > .85 ? [255, 246, 232] : [246, 150, 130]; return c; }),
  rock: tex((x, y) => { const p = near(slab, x, y); if (p[2] - p[0] < 1.4) return shade([120, 88, 78], .8 + R0() * .15); return shade([206, 158, 124], .8 + p[1] * .26 + R0() * .07 - (y % 9 === 0 ? .08 : 0)); }),
  surf: tex((x, y) => { const i = x >> 4, e = Math.abs(x % 16 - 7.5), h = 62 - (i % 2) * 5, w = 6.6 * Math.sqrt(clamp((h - y) / 26, 0, 1)); if (y > h || e > w) return [0, 0, 0, 0]; const A = [[238, 72, 58], [40, 176, 186], [255, 206, 40], [255, 128, 158]][i], B = [[255, 246, 226], [255, 246, 226], [238, 92, 48], [70, 90, 190]][i]; return shade(e < 1.6 || (y > 26 && y < 34) ? B : A, e > w - 1.2 ? .74 : 1); }),
  ramp: tex((x, y) => { const v = (y + Math.abs(x - 31.5)) % 32 < 16; return shade(v ? [244, 74, 56] : [255, 248, 232], .94 + R0() * .06); }),
  arrow: tex((x, y) => { const v = (y + Math.abs(x - 31.5) * .9) % 32; return v < 13 ? [255, 255, 255, 200] : v < 15 || v > 30 ? [255, 255, 255] : [92, 34, 168]; }),
  tile: tex((x, y) => { const e = Math.min(x % 32, y % 32), k = (x >> 5) + (y >> 5) * 2; return e < 2 ? shade([150, 112, 92], .9 + R0() * .1) : shade([226, 142, 100], .86 + (k * 7 % 4) * .06 + R0() * .06); }),
  soil: tex((x, y) => { const p = near(peb, x, y), b = near(leaf, x, y); let c = shade([126, 98, 66], .82 + b[1] * .22 + R0() * .12); if (b[1] > .55 && b[0] < 2.6) c = shade([104, 160, 66], .85 + R0() * .25); else if (p[0] < 1.3) c = [226, 214, 190]; return c; }),
  brick: tex((x, y) => { const r = Math.floor(y / 8), e = (x + (r & 1) * 8) % 16; return y % 8 === 0 || e === 0 ? [198, 196, 180] : shade([242, 238, 222], .88 + ((r * 5 + Math.floor((x + (r & 1) * 8) / 16) * 3) % 4) * .035 + R0() * .05); }),
  pipe: tex((x, y) => { const e = y % 32; if (e < 4) return shade([44, 104, 110], .9 + R0() * .1); if (e > 5 && e < 9 && (x % 16 - 8) ** 2 + (e - 7) ** 2 < 4) return [190, 226, 214]; return shade([72, 158, 156], .84 + noise2(x * .3, y * .12) * .28); }),
  field: tex((x, y) => { const b = near(leaf, x, y), p = near(peb, x, y); let c = shade([176, 138, 70], .8 + b[1] * .22 + R0() * .14 + ((x * 3 + y) % 9 === 0 ? .12 : 0)); if (p[1] > .72 && p[0] < 2.6) c = shade(p[1] > .86 ? [226, 110, 36] : [206, 66, 40], .85 + R0() * .2); return c; }),
  corn: tex((x, y) => { for (let i = 0; i < 4; i++) { const cx = 8 + i * 16 + Math.sin(y * .09 + i * 2) * 1.6, h = 60 - (i * 7 % 9); if (y > h) continue; const cy = 26 + (i * 11 % 14); if (Math.abs(x - cx - 3) < 2.8 && Math.abs(y - cy) < 6) return shade([255, 208, 64], (x + y) & 1 ? .84 : 1.02); if (y > h - 9 && Math.abs(x - cx) < 1 + (h - y) * .22 && (x + y) % 3) return [232, 196, 104]; if (Math.abs(x - cx) < 1.5) return shade([146, 172, 62], .75 + y / 110); for (const [q, s] of [[10, 1], [20, -1], [33, 1], [43, -1]]) { const d = (x - cx) * s; if (d > 0 && d < 10 && Math.abs(y - q - i - d * 1.1 + d * d * .1) < 1.9 - d * .13) return shade([150, 182, 58], .72 + y / 130 + d * .02); } } return [0, 0, 0, 0]; }),
  hay: tex((x, y) => shade([232, 190, 92], .68 + noise2(x * .8, y * .16) * .5 + (y % 21 < 2 ? -.2 : 0) + R0() * .08)),
  barn: tex((x, y) => { const e = x % 11; return shade([190, 58, 44], e === 0 ? .55 : .84 + ((x / 11 | 0) * 5 % 4) * .05 + noise2(x * .6, y * .1) * .16); }),
  snow: tex((x, y) => { const b = near(leaf, x, y); return shade([238, 246, 255], .93 + b[1] * .06 + R0() * .03 - (b[0] > 4.6 ? .05 : 0)); }),
  snowpath: tex((x, y) => { const p = near(slab, x, y), b = near(blot, x, y); if (p[2] - p[0] < 3.4 + b[1] * 3) return shade([232, 242, 252], .94 + R0() * .06); return shade([168, 176, 194], .86 + p[1] * .2 + R0() * .06); }),
  ice: tex((x, y) => { const p = near(slab, x, y), v = noise2(x * .12, y * .12); if (p[2] - p[0] < .75) return [240, 252, 255]; return shade([148, 208, 236], .88 + v * .22 + ((x + y * 2) % 41 < 2 ? .12 : 0)); }),
  frost: tex((x, y) => { const b = near(leaf, x, y), s = y > 44 + Math.sin(x * TAU / 32) * 4 + Math.sin(x * TAU / 13) * 2; return s || b[1] > .84 && b[0] < 3 ? shade([240, 247, 255], .94 + R0() * .06) : shade([44, 106, 88], (b[0] < 2 ? 1.3 : b[0] < 3.6 ? 1 : .66) * (.85 + b[1] * .3)); }),
  fairway: tex((x, y) => { const b = near(leaf, x, y), s = (y >> 5) & 1; return shade(s ? [126, 208, 78] : [98, 184, 62], .93 + b[1] * .06 + R0() * .06); }),
  green: tex((x, y) => shade(((x >> 4) + (y >> 4)) & 1 ? [120, 214, 104] : [104, 200, 92], .96 + R0() * .06)),
  moss: tex((x, y) => { const b = near(leaf, x, y); return shade([66, 122, 92], .8 + b[1] * .24 + R0() * .14); }),
  jungle: tex((x, y) => { const b = near(leaf, x, y), p = near(peb, x, y); let c = shade([84, 142, 58], .74 + b[1] * .3 + R0() * .14); if (b[0] < 1.6 && b[1] > .5) c = shade([124, 178, 66], .9 + R0() * .15); else if (p[0] < 1.6) c = shade([134, 100, 62], .85 + R0() * .2); return c; }),
  fern: tex((x, y) => { for (let i = 0; i < 5; i++) { const L = (i - 2) * .34, h = 60 - Math.abs(i - 2) * 9, u = y / h; if (u > 1) continue; const cx = 32 + L * y * (1 + u * .5), w = 8.5 * Math.sin(Math.min(1, u * 1.15 + .08) * Math.PI) ** .7, d = Math.abs(x - cx); if (d < 1) return shade([150, 190, 84], .7 + u * .4); if (d < w && (y + Math.floor(d * .7)) % 5 < 3) return shade(i & 1 ? [70, 150, 60] : [96, 176, 66], .62 + u * .5); } return [0, 0, 0, 0]; }),
  tar: tex((x, y) => { const p = near(slab, x, y), v = noise2(x * .13, y * .13); return p[0] < 2.6 ? [120, 108, 132] : p[0] < 4 ? [30, 26, 34] : shade([52, 46, 60], .8 + v * .45); }),
  ash: tex((x, y) => { const p = near(slab, x, y), b = near(leaf, x, y); return p[2] - p[0] < 1.3 ? shade([74, 54, 50], .9 + R0() * .15) : shade([134, 98, 80], .72 + p[1] * .24 + b[1] * .1 + R0() * .06); }),
  lava: tex((x, y) => { const p = near(slab, x, y), e = p[2] - p[0]; return e < 2 ? [255, 236, 120] : e < 5 ? [255, 160, 40] : shade([226, 74, 28], .8 + noise2(x * .2, y * .2) * .4); }),
  sbrick: tex((x, y) => { const r = Math.floor(y / 8), e = (x + (r & 1) * 8) % 16, k = (r * 5 + Math.floor((x + (r & 1) * 8) / 16) * 3) % 5; if (y % 8 === 0 || e === 0) return shade([70, 82, 66], .9 + R0() * .2); const m = noise2(x * .11, y * .11 + 3); return shade(m > .64 ? [104, 142, 84] : [156, 124, 96], .8 + k * .05 + R0() * .08); }),
  sfloor: tex((x, y) => { const p = near(slab, x, y), b = near(blot, x, y); if (p[2] - p[0] < 1.5) return shade([64, 78, 66], .85 + R0() * .2); return shade([148, 152, 140], .78 + p[1] * .2 + b[1] * .08 + R0() * .06); }),
  slime: tex((x, y) => { const v = noise2(x * .16, y * .16), p = near(peb, x, y); if (p[0] < 1.8 && p[1] > .5) return [206, 250, 130]; return shade([104, 176, 74], .7 + v * .5 + R0() * .05); }),
  sludge: tex((x, y) => { const v = Math.sin(x * TAU / 64 * 2 + Math.sin(y * TAU / 64) * 2) + Math.sin(y * TAU / 64 * 3 + Math.sin(x * TAU / 64 * 2)); return v > 1.3 ? [214, 250, 120] : v > .4 ? [122, 190, 62] : [78, 142, 48]; }),
  cobble: tex((x, y) => { const r = Math.floor(y / 10.67), ox = (x + (r & 1) * 8) % 64, cx = ox % 16 - 8, cy = y % 10.67 - 5.3, d = (cx / 7.4) ** 2 + (cy / 4.9) ** 2, k = (r * 7 + Math.floor(ox / 16) * 5) % 6; return d > 1 ? shade([84, 88, 80], .85 + R0() * .2) : shade([186, 180, 172], .8 + k * .045 + (1 - d) * .1 + R0() * .05); }),
  damp: tex((x, y) => { const b = near(blot, x, y), p = near(peb, x, y), tr = Math.abs((x % 32) - 15.5), tread = tr > 5 && tr < 12 && (y + (tr | 0)) % 8 < 3; return p[0] < 1.3 && p[1] > .6 ? [246, 226, 184] : shade([212, 162, 98], .9 + b[1] * .13 + R0() * .07 - (tread ? .1 : 0)); }),
  castle: tex((x, y) => { const r = Math.floor(y / 16), e = (x + (r & 1) * 16) % 32; return shade([228, 184, 114], (y % 16 === 0 || e === 0 ? .74 : y % 16 === 15 || e === 1 ? 1.08 : .92 + ((r * 5 + Math.floor((x + (r & 1) * 16) / 32) * 3) % 4) * .03) + R0() * .07); }),
  blocks: tex((x, y) => { const i = x >> 4, e = Math.min(x % 16, 15 - x % 16, y % 32, 31 - y % 32), C = [[232, 66, 52], [44, 124, 220], [255, 204, 48], [62, 172, 84]][(i + (y >> 5) * 2) % 4]; return shade(e < 1 ? [70, 50, 44] : e < 3 ? C.map(v => v * .55 + 110) : C, .94 + R0() * .06); }),
  slide: tex((x, y) => shade(x < 5 || x > 58 ? [255, 214, 60] : [48, 150, 226], .92 + ((y & 31) < 2 ? .1 : 0) + ((x + y) % 23 < 2 ? .06 : 0) + R0() * .03)),
  ruler: tex((x, y) => { const L = y % 32 < 2 ? 26 : y % 16 < 2 ? 18 : y % 8 < 2 ? 11 : 0; return x < L ? [70, 48, 34] : shade([246, 206, 112], .9 + noise2(x * .5, y * .06) * .16 + (x > 61 ? -.25 : 0)); }),
  tube: tex((x, y) => { const e = y % 16; return shade([236, 74, 58], e < 3 ? .66 : e < 6 ? 1.16 : .94 + R0() * .04); }),
  mudroad: tex((x, y) => { const b = near(blot, x, y), p = near(peb, x, y); let c = shade([146, 112, 74], .82 + b[1] * .2 + R0() * .09); if (b[0] < 3.4 && b[1] > .72) c = shade([98, 84, 62], .95 + R0() * .08); else if (p[0] < 1.4) c = shade([186, 160, 112], .9 + R0() * .12); return c; }),
  bog: tex((x, y) => { const b = near(leaf, x, y), p = near(peb, x, y); let c = shade([92, 104, 54], .74 + b[1] * .3 + R0() * .14); if (p[0] < 2.6 && p[1] > .5) c = shade([84, 68, 44], .9 + R0() * .2); else if (b[0] < 1.4 && b[1] > .7) c = shade([142, 158, 78], .9 + R0() * .15); return c; }),
  roots: tex((x, y) => { let v = 0; for (let i = 0; i < 6; i++) { const cx = ((i * 11 + Math.sin(y * TAU / 64 * (1 + i % 2) + i * 1.7) * 7) % 64 + 64) % 64, d = Math.min(Math.abs(x - cx), 64 - Math.abs(x - cx)); if (d < 4.4) v = Math.max(v, 1 - d / 5.2); } return v ? shade([124, 92, 60], .5 + v * .6 + R0() * .08) : shade([44, 50, 30], .8 + R0() * .3); }),
  murk: tex((x, y) => { const v = Math.sin(x * TAU / 64 * 2 + Math.sin(y * TAU / 64) * 2) + Math.sin(y * TAU / 64 * 3 + Math.sin(x * TAU / 64 * 2)), p = near(leaf, x, y); if (p[1] > .82 && p[0] < 1.8) return shade([126, 156, 66], .9 + R0() * .2); return v > 1.45 ? [150, 158, 104] : v > .5 ? [78, 98, 62] : [58, 80, 54]; }),
  lily: tex((x, y) => { const dx = x - 31.5, dy = y - 31.5, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy), v = Math.abs(Math.sin(a * 7)); return shade(v < .1 + 1.6 / (d + 3) ? [158, 206, 92] : [84, 158, 62], .9 + R0() * .08 - (d % 9 < 1 ? .05 : 0)); }),
  midway: tex((x, y) => { const p = near(peb, x, y), b = near(blot, x, y), l = near(leaf, x, y); if (p[1] > .8 && p[0] < 1.5) return [[232, 70, 92], [70, 170, 220], [255, 208, 60]][(p[1] * 97 | 0) % 3]; let c = shade([206, 164, 122], .88 + b[1] * .14 + R0() * .07); if (l[1] > .8 && l[0] < 1.2) c = shade([238, 206, 130], .95); return c; }),
  canvas: tex((x, y) => { const s = (x >> 3) & 1, e = 56 + Math.abs((x % 16) - 7.5) * .8; if (y > e) return [0, 0, 0, 0]; return y < 6 ? shade([92, 60, 70], .9 + R0() * .1) : y > e - 5 ? [255, 208, 60] : shade(s ? [216, 48, 84] : [255, 244, 224], .93 + noise2(x * .2, y * .08) * .09); }),
  bumper: tex((x, y) => y > 44 ? shade([44, 40, 60], .9 + R0() * .15) : ((x + y) & 31) < 16 ? [255, 206, 40] : [40, 36, 54]),
  arena: tex((x, y) => { const k = (x >> 5) + (y >> 5) & 1, e = Math.min(x % 32, y % 32); return e < 1 ? [70, 76, 120] : shade(k ? [92, 96, 150] : [66, 70, 120], .92 + R0() * .08 + ((x * 3 + y) % 23 < 1 ? .25 : 0)); }),
  rails: tex((x, y) => { const e = x % 32; if (e > 12 && e < 19) return shade(e === 13 || e === 18 ? [150, 34, 54] : [236, 70, 84], .96 + R0() * .06); return y % 16 < 3 ? [84, 52, 40] : shade([196, 140, 92], .84 + ((y >> 4) * 7 % 4) * .05 + noise2(x * .1, y * .7) * .14); }),
  lattice: tex((x, y) => { const e = x % 32, d = Math.min(Math.abs(e - y % 32), Math.abs(31 - e - y % 32)); return y > 57 || y < 5 || e < 4 || d < 2.6 ? shade([255, 246, 230], y > 57 ? 1 : .86) : [0, 0, 0, 0]; }),
  scales: tex((x, y) => { const r = Math.floor(y / 8), e = (x + (r & 1) * 5.33) % 10.67 - 5.33, h = y % 8, d = Math.abs(e) / 5.33 + (h / 8) ** 2 * .6; return shade([94, 126, 62], d > .98 ? .56 : .84 + (1 - d) * .28 + ((r * 3 + Math.floor((x + (r & 1) * 5.33) / 10.67) * 5) % 4) * .03 + R0() * .05); }),
  aurora: tex((x, y) => { const v = noise2(x * .5, 3) * .6 + noise2(x * .17, 9) * .5, k = Math.pow(1 - y / 63, 1.5) * Math.min(1, y / 5) * (.35 + v * .8); return [255 * k, 255 * k, 255 * k]; }),
  glyph: tex((x, y) => { const r = Math.floor(y / 32), e = (x + (r & 1) * 16) % 32, h = y % 32; if (h < 1 || e < 1) return shade([150, 116, 72], .9 + R0() * .1); const M = ["0110011011111111011001100110", "0011110110011111001101100110", "1111001111000110001100111111", "0110111101100110011001101001"], cx = Math.floor((e - 9) / 3.6), cy = Math.floor((25 - h) / 2.8), m = M[(r * 3 + Math.floor((x + (r & 1) * 16) / 32) * 2) % 4]; if (cx >= 0 && cx < 4 && cy >= 0 && cy < 7 && m[cy * 4 + cx] === "1") return shade([156, 102, 62], .95 + R0() * .08); return noise2(x * .1 + 4, y * .1) > .72 ? shade([128, 150, 84], .85 + R0() * .2) : shade([228, 190, 128], (h > 30 ? 1.08 : .94) + R0() * .07); }),
  flag: tex((x, y) => { const e = Math.min(x % 32, y % 32), k = (x >> 5) + (y >> 5) * 2, m = noise2(x * .13, y * .13 + 7); if (e < 1.5) return m > .55 ? shade([110, 140, 70], .9 + R0() * .2) : shade([140, 108, 70], .9 + R0() * .1); return shade(m > .74 ? [150, 160, 96] : [214, 176, 118], .86 + (k * 7 % 4) * .05 + R0() * .06); }),
  ivy: tex((x, y) => { const p = near(leaf, x, y), hang = y > 14 + noise2(x * .16, 2) * 44; return hang && p[0] < 2.5 + p[1] ? shade([86, 156, 62], (p[0] < 1.5 ? 1.2 : .8) * (.8 + p[1] * .35)) : [0, 0, 0, 0]; }),
  deck: tex((x, y) => { const k = Math.floor(y / 16), e = y % 16; return e === 0 ? [40, 28, 28] : (e === 7 && x % 32 === 4) ? [150, 150, 156] : shade([146, 98, 70], .74 + (k * 37 % 10) / 40 + noise2(x * .09 + k * 5, y * .6) * .22); })
};
const MAT = {
  dirt: makeMat(TX.dirt, { aff: .4 }), slab: makeMat(TX.slab, { aff: .4 }), grass: makeMat(TX.grass, { aff: .4 }),
  hedge: makeMat(TX.hedge, { aff: .3 }), plank: makeMat(TX.plank, { aff: .3, side: 2 }), picket: makeMat(TX.picket, { aff: .3, side: 2 }),
  bark: makeMat(TX.bark, { aff: .3, side: 2 }), water: makeMat(TX.water, { scroll: [.05, .09], lit: 0 }), checker: makeMat(TX.checker, { side: 2 }),
  sand: makeMat(TX.sand, { aff: .4 }), track: makeMat(TX.track, { aff: .4 }), rock: makeMat(TX.rock, { aff: .4, side: 2 }), surf: makeMat(TX.surf, { aff: .3, side: 2 }), ramp: makeMat(TX.ramp, { aff: .2, side: 2 }),
  roof: makeMat(TX.roof), siding: makeMat(TX.siding), white: makeMat(TX.white), crate: makeMat(TX.crate, { vc: false, glow: .9 }), pad: makeMat(TX.arrow, { lit: 0, scroll: [0, -1.6], fog: .5, glow: .5, bright: true }),
  tile: makeMat(TX.tile, { aff: .4 }), soil: makeMat(TX.soil, { aff: .4 }), brick: makeMat(TX.brick, { aff: .3 }), pipe: makeMat(TX.pipe, { aff: .3, side: 2 }),
  field: makeMat(TX.field, { aff: .4 }), corn: makeMat(TX.corn, { side: 2, sway: true, lit: 0 }), cornwall: makeMat(TX.corn, { side: 2, lit: 0 }), hay: makeMat(TX.hay, { lit: .55 }), barn: makeMat(TX.barn, { side: 2 }),
  snow: makeMat(TX.snow, { aff: .4 }), snowpath: makeMat(TX.snowpath, { aff: .4 }), ice: makeMat(TX.ice, { aff: .3, side: 2 }), frost: makeMat(TX.frost, { aff: .3 }), icy: makeMat(TX.ice, { alpha: .75, lit: 0 }),
  fairway: makeMat(TX.fairway, { aff: .4 }), green: makeMat(TX.green, { aff: .3 }), moss: makeMat(TX.moss, { aff: .4 }), cobble: makeMat(TX.cobble, { aff: .4 }),
  ash: makeMat(TX.ash, { aff: .4 }), jungle: makeMat(TX.jungle, { aff: .4 }), fern: makeMat(TX.fern, { side: 2, sway: true, lit: 0 }), tar: makeMat(TX.tar, { aff: .3, lit: .5 }), lava: makeMat(TX.lava, { scroll: [.02, .05], lit: 0, fog: 0 }),
  sbrick: makeMat(TX.sbrick, { aff: .3, side: 2 }), sfloor: makeMat(TX.sfloor, { aff: .4 }), slime: makeMat(TX.slime, { aff: .4, lit: .4 }), sludge: makeMat(TX.sludge, { scroll: [.03, .05], lit: 0 }),
  mudroad: makeMat(TX.mudroad, { aff: .4 }), bog: makeMat(TX.bog, { aff: .4 }), roots: makeMat(TX.roots, { aff: .3, side: 2 }), murk: makeMat(TX.murk, { scroll: [.012, .02], lit: 0 }), lily: makeMat(TX.lily, { side: 2 }), scales: makeMat(TX.scales, { aff: .3, side: 2 }),
  damp: makeMat(TX.damp, { aff: .4 }), castle: makeMat(TX.castle, { aff: .3, side: 2 }), blocks: makeMat(TX.blocks, { aff: .2, side: 2 }), slide: makeMat(TX.slide, { aff: .2, side: 2 }), ruler: makeMat(TX.ruler, { aff: .3, side: 2 }), tube: makeMat(TX.tube, { aff: .2, side: 2 }),
  midway: makeMat(TX.midway, { aff: .4 }), canvas: makeMat(TX.canvas, { aff: .3, side: 2 }), bumper: makeMat(TX.bumper, { aff: .3, side: 2 }), arena: makeMat(TX.arena, { aff: .3 }), rails: makeMat(TX.rails, { aff: .3, side: 2 }), lattice: makeMat(TX.lattice, { aff: .2, side: 2 }),
  glass: makeMat(TX.white, { alpha: .15, lit: 0, side: 2 }), ghost: makeMat(TX.white, { alpha: .34 }), ghost2: makeMat(TX.white, { alpha: .07 }), foot: makeMat(TX.white, { alpha: .45, lit: 0, vc: false }), ring: makeMat(TX.white, { lit: 0, fog: 0, vc: false, side: 2 }), pool: makeMat(TX.white, { alpha: .9, add: true, lit: 0, fog: 0, side: 2 }), wet: makeMat(TX.water, { alpha: .5, lit: 0, scroll: [.12, .05] }),
  aurora: makeMat(TX.aurora, { alpha: .8, add: true, lit: 0, fog: 0, side: 2, scroll: [.012, 0] }), glyph: makeMat(TX.glyph, { aff: .3, side: 2 }), flag: makeMat(TX.flag, { aff: .4, side: 2 }), ivy: makeMat(TX.ivy, { side: 2, lit: .3 }), deck: makeMat(TX.deck, { aff: .3, side: 2 }), quick: makeMat(TX.sand, { aff: .3, lit: .4, scroll: [.05, .1] }),
  tuft: makeMat(TX.tuft, { side: 2, sway: true, lit: 0 }), white2: makeMat(TX.white, { side: 2 }),
  shadow: makeMat(TX.white, { alpha: .34, lit: 0 }), sky: makeMat(TX.white, { lit: 0, fog: 0, side: 1 }), glow: makeMat(TX.white, { lit: 0, fog: 0 })
};
MAT.sky.depthWrite = false; MAT.foot.uniforms.uTint.value = new THREE.Color(.05, .03, .06); MAT.ring.uniforms.uTint.value = new THREE.Color(1, .42, .1);

// Geometry builder: merges coloured primitives into one buffer.
class GB {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  add(geo, hex, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], g = .22) {
    r = r || [0, 0, 0]; geo = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
    geo.computeBoundingBox(); const b = geo.boundingBox, P = geo.attributes.position, c = new THREE.Color(hex), hh = b.max.y - b.min.y || 1;
    const k = []; for (let i = 0; i < P.count; i++) k.push(1 - g * (1 - (P.getY(i) - b.min.y) / hh));
    geo.applyMatrix4(m); const N = geo.attributes.normal, T = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(c.r * k[i], c.g * k[i], c.b * k[i]); this.u.push(T ? T.getX(i) : 0, T ? T.getY(i) : 0); }
    return this;
  }
  box(w, h, d, hex, p, r, taper) { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); if (taper) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { P.setX(i, P.getX(i) * taper[0]); P.setZ(i, P.getZ(i) * taper[1] + (taper[2] || 0)); } g.computeVertexNormals(); } return this.add(g, hex, p, r); }
  cyl(a, b, h, n, hex, p, r, s) { return this.add(new THREE.CylinderGeometry(a, b, h, n), hex, p, r, s); }
  ball(rad, hex, p, s, d = [8, 6]) { return this.add(new THREE.SphereGeometry(rad, ...d), hex, p, [0, 0, 0], s); }
  cone(rad, h, n, hex, p, r, s) { return this.add(new THREE.ConeGeometry(rad, h, n), hex, p, r, s); }
  quad(a, b, c, d, ca, cb, cc, cd, ua, ub, uc, ud) { // counter-clockwise a b c d
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    for (const [q, col, uv] of [[a, ca, ua], [b, cb, ub], [c, cc, uc], [a, ca, ua], [c, cc, uc], [d, cd, ud]]) { this.p.push(...q); this.n.push(...n); this.c.push(...col); this.u.push(...uv); }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); return g; }
  mesh(mat = MAT.white) { return new THREE.Mesh(this.geo(), mat); }
}

// Particles: square puffs in one Points object.
const Parts = (() => {
  const N = 900, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), P = []; let head = 0;
  for (let i = 0; i < N; i++) P.push({ l: 0, m: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, g: 0, s: 0, gr: 0 });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { uH: { value: 300 } }, vertexColors: true, vertexShader: `attribute float size; uniform float uH; varying vec3 vC; void main(){ vC=color; vec4 p=projectionMatrix*viewMatrix*vec4(position,1.); gl_Position=p; gl_PointSize=min(size*uH/p.w,uH*.12)*smoothstep(3.,7.,p.w); }`, fragmentShader: `varying vec3 vC; void main(){ vec2 q=abs(gl_PointCoord-.5); if(q.x+q.y>.62) discard; gl_FragColor=vec4(floor(vC*31.+.5)/31.,1.);} ` });
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false;
  const c = new THREE.Color();
  return { mesh, mat: m,
    add(x, y, z, vx, vy, vz, hex, s = .4, life = .5, grav = 0, grow = 0) { const p = P[head], i = head; head = (head + 1) % N; Object.assign(p, { l: life, m: life, x, y, z, vx, vy, vz, g: grav, s, gr: grow }); c.set(hex); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; },
    burst(x, y, z, n, hexes, v = 8, s = .5, life = .8, grav = 18) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, u = Math.random() * v; this.add(x, y, z, Math.cos(a) * u, Math.random() * v * 1.1, Math.sin(a) * u, hexes[i % hexes.length], s * (.5 + Math.random()), life * (.5 + Math.random()), grav); } },
    step(dt) { for (let i = 0; i < N; i++) { const p = P[i]; if (p.l > 0) { p.l -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.gr * dt; } pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; size[i] = p.l > 0 ? p.s * Math.min(1, p.l / p.m * 2) : 0; } g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true; } };
})();

// Snow or falling leaves: a box of flakes that wraps around whichever camera is drawing.
function weather(n, hexes, speed, size, sway) {
  const g = new THREE.BufferGeometry(), p = [], c = [], q = new THREE.Color(), r = rng(9); for (let i = 0; i < n; i++) { p.push(r(), r(), r()); q.set(hexes[i % hexes.length]); c.push(q.r, q.g, q.b); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ vertexColors: true, uniforms: { uTime: U.uTime, uH: Parts.mat.uniforms.uH, uV: { value: speed }, uS: { value: size }, uW: { value: sway } },
    vertexShader: `uniform float uTime,uH,uV,uS,uW; varying vec3 vC; void main(){ vC=color; vec3 p=position*44.; p.y-=uTime*uV*(.7+.6*position.x); p.x+=sin(uTime*1.3+position.z*30.)*uW+uTime*uW; p.z+=cos(uTime+position.y*30.)*uW; vec3 w=cameraPosition+mod(p-cameraPosition,44.)-22.; vec4 e=projectionMatrix*viewMatrix*vec4(w,1.); gl_Position=e; gl_PointSize=min(uS*uH/e.w,uH*.03)*smoothstep(1.,5.,e.w); }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 q=abs(gl_PointCoord-.5); if(q.x+q.y>.6) discard; gl_FragColor=vec4(vC,1.); }` })); m.frustumCulled = false; return m;
}

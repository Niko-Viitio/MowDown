// Transport. A session is a set of peers, each publishing one small object; everyone sees everyone's latest.
//  - RoomLink: claude.ai live room (real online play)   - TabLink: other tabs of this browser   - SoloLink: just you
//  - P2PLink: direct WebRTC links between players, used when the game is hosted anywhere but claude.ai
const Net = (() => {
  const roomP = (async () => { try { return window.claude?.use ? await window.claude.use("room") : null; } catch { return null; } })();
  class SoloLink { constructor() { this.id = "me"; this.p = {}; } set(o) { Object.assign(this.p, o); } peers() { return [{ id: "me", p: this.p }]; } leave() {} }
  class RoomLink {
    constructor(r) { this.r = r; this.id = null; }
    set(o) { this.r.presence(o).catch(() => {}); }
    peers() { const a = []; for (const q of this.r.peers()) { if (q.kind === "agent") continue; if (q.sameTab) this.id = q.peer; a.push({ id: q.peer, p: q.presence || {} }); } return a; }
    leave() { this.r.leave?.().catch(() => {}); }
  }
  class TabLink {
    constructor(name) { this.id = Math.random().toString(36).slice(2, 10); this.p = {}; this.o = new Map(); this.c = new BroadcastChannel("mowdown-" + name); this.c.onmessage = e => { const m = e.data; if (m.bye) this.o.delete(m.id); else this.o.set(m.id, { p: m.p, t: Date.now() }); }; this.iv = setInterval(() => this.send(), 800); addEventListener("pagehide", () => this.leave()); }
    send() { try { this.c.postMessage({ id: this.id, p: this.p }); } catch {} }
    set(o) { for (const k in o) o[k] === null ? delete this.p[k] : this.p[k] = o[k]; this.send(); }
    peers() { const n = Date.now(), a = [{ id: this.id, p: this.p }]; for (const [id, v] of this.o) n - v.t > 4000 ? this.o.delete(id) : a.push({ id, p: v.p }); return a; }
    leave() { clearInterval(this.iv); try { this.c.postMessage({ id: this.id, bye: 1 }); this.c.close(); } catch {} }
  }
  // Full mesh. PeerJS only introduces players to each other; game traffic goes browser to browser.
  // To use your own signalling server, set window.MOWDOWN_PEER = { host, port, path, secure } before this script.
  const PRE = "mowdown-v2-";
  const loadPeer = () => new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
  class P2PLink {
    static open(code, create) { return new Promise((ok, no) => {
      const l = new P2PLink(), owner = PRE + code.toLowerCase(), done = setTimeout(() => fail("The connection timed out. A strict firewall can cause this."), 15000), fail = m => { clearTimeout(done); l.leave(); no(new Error(m)); };
      const peer = l.peer = create ? new window.Peer(owner, window.MOWDOWN_PEER) : new window.Peer(window.MOWDOWN_PEER); l.owner = create;
      peer.on("open", id => { if (l.id) return; l.id = id; if (create) { clearTimeout(done); ok(l); } else l.dial(owner, () => { clearTimeout(done); ok(l); }); });
      peer.on("connection", c => { if (l.o.size >= 7) { c.on("open", () => { c.send({ full: 1 }); setTimeout(() => c.close(), 500); }); return; } l.wire(c, () => { if (l.owner) c.send({ mesh: [...l.o.keys()].filter(i => i !== c.peer) }); }); });
      peer.on("disconnected", () => { if (!l.dead) setTimeout(() => { if (!l.dead && !peer.destroyed) peer.reconnect(); }, 1500); });
      peer.on("error", e => { if (!l.up) fail(e.type === "peer-unavailable" ? "No room with that code." : e.type === "unavailable-id" ? "That room code is taken. Try again." : "Could not reach the matchmaking server."); });
      l.fail = fail; }); }
    constructor() { this.id = null; this.p = {}; this.o = new Map(); this.n = 0; addEventListener("pagehide", () => this.leave()); }
    dial(id, cb) { if (id !== this.id && !this.o.has(id)) this.wire(this.peer.connect(id, { serialization: "json", reliable: false }), cb); }
    wire(c, cb) {
      c.on("open", () => { this.up = true; this.o.set(c.peer, { c, p: {}, n: 0, t: Date.now() }); cb?.(); });
      c.on("data", m => { const e = this.o.get(c.peer); if (!e || !m || typeof m !== "object") return; e.t = Date.now(); if (m.full) return this.fail("That room is full."); if (Array.isArray(m.mesh)) { for (const id of m.mesh.slice(0, 7)) if (typeof id === "string") this.dial(id); return; } if (m.p && typeof m.p === "object" && m.n > e.n) { e.n = m.n; e.p = m.p; } }); // links are unordered: keep only the newest
      const gone = () => { if (this.o.get(c.peer)?.c === c) this.o.delete(c.peer); }; c.on("close", gone); c.on("error", gone);
    }
    set(o) { for (const k in o) o[k] === null ? delete this.p[k] : this.p[k] = o[k]; const m = { n: ++this.n, p: this.p }; for (const { c } of this.o.values()) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) c.send(m); }
    peers() { const n = Date.now(), a = [{ id: this.id, p: this.p }]; for (const [id, e] of this.o) if (n - e.t > 8000) { this.o.delete(id); e.c.close(); } else a.push({ id, p: e.p }); return a; }
    leave() { this.dead = true; this.peer?.destroy(); this.o.clear(); }
  }
  let lobby = null, kind = "wait";
  const ready = roomP.then(async r => { if (!r && !window.claude?.use && window.RTCPeerConnection) { try { await loadPeer(); kind = "p2p"; lobby = { set() {}, peers: () => [] }; return kind; } catch {} } if (r) { kind = "room"; lobby = new RoomLink(r); } else if (typeof BroadcastChannel !== "undefined") { kind = "tabs"; lobby = new TabLink("lobby"); } else kind = "none"; return kind; });
  return { SoloLink, ready, get kind() { return kind; }, get lobby() { return lobby; },
    online() { if (kind === "p2p") return true; if (kind !== "room") return kind === "tabs"; try { return lobby.r.connected(); } catch { return false; } },
    async join(code, create) { if (kind === "p2p") return P2PLink.open(code, create); const n = "mow-" + code.toLowerCase(); if (kind === "room") return new RoomLink(await lobby.r.join(n)); if (kind === "tabs") return new TabLink(n); throw new Error("offline"); } };
})();

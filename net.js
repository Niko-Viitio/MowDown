// Transport. A session is a set of peers, each publishing one small object; everyone sees everyone's latest.
//  - RoomLink: claude.ai live room (real online play)   - TabLink: other tabs of this browser   - SoloLink: just you
//  - P2PLink: direct WebRTC links between players, used when the game is hosted anywhere but claude.ai
// Raise VERSION, and the ?v= numbers in index.html, with every update you publish. Phones then drop their old copies, and players on
// different versions are told so instead of failing to find each other.
const VERSION = 35;
(async () => { // is there a newer version than the copy this browser had saved?
  try { if (!/^http/.test(location.protocol)) return; const t = await (await fetch("net.js?now=" + Date.now(), { cache: "no-store" })).text(), v = +(/const VERSION = (\d+)/.exec(t) || [])[1]; if (v > VERSION && sessionStorage.getItem("mowdown-up") !== String(v)) { sessionStorage.setItem("mowdown-up", v); location.replace(location.pathname + "?v=" + v + location.hash); } } catch {}
})();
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
  // Phones cut the link to the matchmaking server whenever you switch apps, for example to send someone the room code. So a lost
  // link is normal here: the room keeps its name and signs in again, and someone joining keeps knocking until the host is back.
  const PRE = "mowdown-room-", GIVE_UP = 60000, HINT = "Still looking for the room… If your friend is in another app, ask them to go back to the game.";
  const loadPeer = () => new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
  let trying = null; // the join in progress, so Back can stop it
  class P2PLink {
    static open(code, create, say) { return new Promise((ok, no) => {
      trying?.leave(); const l = trying = new P2PLink(); l.owner = create; l.room = PRE + code.toLowerCase(); l.say = say || (() => {}); l.t0 = Date.now();
      l.ok = () => { if (l.up || l.dead) return; l.up = true; if (trying === l) trying = null; ok(l); };
      l.fail = m => { if (l.up || l.dead) return; l.leave(); if (trying === l) trying = null; no(new Error(m)); };
      l.start(); l.iv = setInterval(() => l.tend(), 1500); }); }
    constructor() { this.id = null; this.p = {}; this.o = new Map(); this.calls = new Map(); this.n = 0; this.up = this.dead = false; this.token = Math.random().toString(36).slice(2); this.healed = 0;
      this.hide = e => { if (!e.persisted) this.leave(); }; addEventListener("pagehide", this.hide);
      this.wake = () => { if (document.hidden) { this.slept = Date.now(); return; } if (this.dead || !this.slept) return; const away = Date.now() - this.slept; this.slept = 0; this.t0 += away; /* an old socket can look alive after a nap, so swap it */ if (away > 3000 && this.id && !this.peer.destroyed && !this.peer.disconnected) { try { this.peer.disconnect(); } catch {} } this.healed = 0; this.tend(); };
      document.addEventListener("visibilitychange", this.wake); addEventListener("pageshow", this.wake); addEventListener("online", this.wake); }
    get live() { return !!this.peer && !this.peer.destroyed && !this.peer.disconnected && this.peer.open; } // can new players find us?
    start() {
      const opt = { ...window.MOWDOWN_PEER, token: this.token }, id = this.owner ? this.room : this.id, peer = this.peer = id ? new window.Peer(id, opt) : new window.Peer(opt);
      peer.on("open", id => { if (peer !== this.peer) return; this.id = id; if (this.owner) this.ok(); else this.tend(); });
      peer.on("connection", c => { if (this.o.size >= 7 && !this.o.has(c.peer)) { c.on("open", () => { c.send({ v: VERSION, full: 1 }); setTimeout(() => c.close(), 500); }); return; } this.wire(c); });
      peer.on("error", e => { if (peer !== this.peer || this.dead) return; const t = e.type;
        if (t === "peer-unavailable") { this.calls.clear(); if (!this.up) this.say(HINT); return; }
        if (this.up) return; // from here on, tend() repairs whatever broke
        if (t === "unavailable-id") this.fail("That room code is taken. Try again."); else if (t === "browser-incompatible") this.fail("Online play is not available in this browser."); else this.say("Trying to reach the matchmaking server…"); });
    }
    tend() { // every moment or so: stay signed in, and stay linked to whoever opened the room
      if (this.dead) return; const now = Date.now(), p = this.peer;
      if (!this.up && now - this.t0 > GIVE_UP) return this.fail(this.live ? "No room with that code. Check the code, and that your friend has the game open on their screen." : "Could not reach the matchmaking server. Check your connection.");
      if (!this.up && !this.owner && this.live && now - this.t0 > 4000) this.say(HINT);
      if ((p.destroyed || p.disconnected) && now - this.healed > 2500) { this.healed = now; if (p.destroyed) this.start(); else try { p.reconnect(); } catch { this.start(); } }
      if (!this.owner && this.live) { const e = this.o.get(this.room); if (!e || now - e.t > 6000) this.dial(this.room); }
      for (const [id, e] of this.o) if (now - e.t > 90000) { this.o.delete(id); e.c.close(); }
    }
    dial(id) { if (id === this.id || !this.live || Date.now() - (this.calls.get(id) || 0) < 7000) return; this.calls.set(id, Date.now()); const c = this.peer.connect(id, { serialization: "json", reliable: false }); if (c) this.wire(c); }
    wire(c) {
      let ready = false; const begin = () => { if (ready) return; ready = true; const old = this.o.get(c.peer); this.o.set(c.peer, { c, p: old?.p || {}, n: 0, t: Date.now() }); if (old && old.c !== c) setTimeout(() => old.c.close(), 200); this.calls.delete(c.peer); if (this.owner) c.send({ mesh: [...this.o.keys()].filter(i => i !== c.peer) }); if (c.peer === this.room) this.ok(); };
      c.on("open", () => { const hi = () => { if (c.open && !ready) c.send({ v: VERSION }); }; hi(); setTimeout(hi, 700); setTimeout(hi, 2000); }); // links may drop a message, so say hello more than once
      c.on("data", m => { if (this.dead || !m || typeof m !== "object") return;
        if (m.v !== undefined) { if (m.v !== VERSION) { if (c.peer === this.room) this.fail("You and your friend have different versions of the game. Refresh the page on both phones, then try again."); else setTimeout(() => c.close(), 1500); return; } if (m.full) return this.fail("That room is full."); if (!ready) c.send({ v: VERSION }); begin(); return; }
        if (!ready) begin(); const e = this.o.get(c.peer); if (!e || e.c !== c) return; e.t = Date.now(); if (Array.isArray(m.mesh)) { for (const id of m.mesh.slice(0, 7)) if (typeof id === "string" && !this.o.has(id)) this.dial(id); return; } if (m.p && typeof m.p === "object" && m.n > e.n) { e.n = m.n; e.p = m.p; } }); // links are unordered: keep only the newest
      const gone = () => { if (this.o.get(c.peer)?.c === c) this.o.delete(c.peer); }; c.on("close", gone); c.on("error", gone);
    }
    set(o) { for (const k in o) o[k] === null ? delete this.p[k] : this.p[k] = o[k]; const m = { n: ++this.n, p: this.p }; for (const { c } of this.o.values()) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) c.send(m); }
    peers() { const n = Date.now(), a = [{ id: this.id, p: this.p }]; for (const [id, e] of this.o) if (n - e.t < 8000) a.push({ id, p: e.p }); return a; } // someone silent is left out, but kept on the line for a while in case they come back
    leave() { this.dead = true; clearInterval(this.iv); removeEventListener("pagehide", this.hide); document.removeEventListener("visibilitychange", this.wake); removeEventListener("pageshow", this.wake); removeEventListener("online", this.wake); this.peer?.destroy(); this.o.clear(); }
  }
  let lobby = null, kind = "wait";
  const ready = roomP.then(async r => { if (!r && !window.claude?.use && window.RTCPeerConnection) { try { await loadPeer(); kind = "p2p"; lobby = { set() {}, peers: () => [] }; return kind; } catch {} } if (r) { kind = "room"; lobby = new RoomLink(r); } else if (typeof BroadcastChannel !== "undefined") { kind = "tabs"; lobby = new TabLink("lobby"); } else kind = "none"; return kind; });
  return { SoloLink, ready, get kind() { return kind; }, get lobby() { return lobby; },
    online() { if (kind === "p2p") return true; if (kind !== "room") return kind === "tabs"; try { return lobby.r.connected(); } catch { return false; } },
    cancel() { trying?.leave(); trying = null; }, async join(code, create, say) { if (kind === "p2p") return P2PLink.open(code, create, say); const n = "mow-" + code.toLowerCase(); if (kind === "room") return new RoomLink(await lobby.r.join(n)); if (kind === "tabs") return new TabLink(n); throw new Error("offline"); } };
})();

# Mow Down (peer-to-peer version)

A static site: no build step and no game server. Players connect browser to browser with WebRTC.

## Try it locally

    python3 -m http.server 8000

Open http://localhost:8000 in two browser windows. In one, choose Online, then Open a room. In the other, enter the code.

## Put it online

Upload this folder to any static host that serves HTTPS.

- **GitHub Pages:** push the files to a repository, then Settings > Pages > Deploy from a branch > main, / (root).
- **Netlify or Cloudflare Pages:** create a site and upload the folder. No build command.

Then open the site, choose Online > Open a room > Copy link, and send the link to your friends.

## How it works

- `net.js`, class `P2PLink`: up to 8 players in a full mesh over PeerJS data channels.
- PeerJS's free public server only introduces players to each other. Game traffic does not pass through it.
- The room host runs the bots and the race clock. If the host leaves, another player takes over and the race continues. New players can no longer join that room code.

## Publishing an update

Raise `VERSION` at the top of `net.js`, and change every `?v=` number in `index.html` to match. Browsers then fetch the new files, open copies of
the old version update themselves when they are next loaded, and players on different versions get a clear message instead of "no room".

## Limits

- Some strict networks (company, school, some mobile) block direct connections. Fixing that needs a TURN relay server.
- The public PeerJS server has no uptime guarantee. To run your own:

      npm install -g peer
      peerjs --port 9000 --path /mow

  Put it behind HTTPS, then add this to `index.html` above the `net.js` script:

      <script>window.MOWDOWN_PEER = { host: "your.server", port: 443, path: "/mow", secure: true,
        config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }
          /* , { urls: "turn:your.turn.server", username: "...", credential: "..." } */ ] } };</script>
- Each player's browser is trusted, so a determined player can cheat. Players in a room can also see each other's IP address, as with any direct connection.
- three.js, PeerJS and the fonts load from public CDNs.

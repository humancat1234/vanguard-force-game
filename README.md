# Vanguard Force

A browser-based run-and-gun game for up to four players. Create a party, share its four-character code, and play through ten increasingly difficult sectors together.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser. To play with friends on the same network, share your computer's local network address and allow inbound connections on port 3000.

## Deploy for online play

The frontend can be published on GitHub Pages, but the multiplayer server needs a separate Node.js host that supports persistent processes and WebSockets.

1. Deploy `server.js` to a Node.js host. Set the build command to `npm install` and the start command to `npm start`.
2. Set the backend environment variable `CLIENT_ORIGIN` to `https://humancat1234.github.io`.
3. Copy the backend's HTTPS URL into `window.VANGUARD_SOCKET_URL` in `public/config.js`.
4. In the repository settings, open **Pages** and select **GitHub Actions** as the build source. The workflow publishes the frontend on every push to `main`.
5. Once Pages finishes deploying, open `https://humancat1234.github.io/vanguard-force-game/`, create a party, and share the site URL and four-character code.

GitHub Pages must be available for this repository. Since it is currently private, this requires a GitHub plan that supports Pages for private repositories; otherwise, make the repository public in **Settings → General → Danger Zone**. The server reads its port from `PORT`. Rooms are held in memory and disappear when the server restarts.

## Controls

- Move: **A/D** or **←/→**
- Jump: **Space**
- Aim: **W/S**
- Shoot: **J** or **Z**

Weapon capsules grant the Nova Fan or Pulse Beam. Players who lose all lives are revived with three lives when the squad reaches the next sector.

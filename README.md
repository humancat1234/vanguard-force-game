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

The game needs a Node.js host that supports persistent processes and WebSockets; static-only hosting will not work. One straightforward option is Render:

1. Import this repository as a **Web Service**.
2. Set the build command to `npm install` and the start command to `npm start`.
3. Deploy, open the provided HTTPS URL, create a party, and share the four-character code.

The server reads the port from `PORT`, as required by common Node.js hosting providers. Keep the service running while your party plays; rooms are held in memory and disappear when the server restarts.

## Controls

- Move: **A/D** or **←/→**
- Jump: **Space**
- Aim: **W/S**
- Shoot: **J** or **Z**

Weapon capsules grant the Nova Fan or Pulse Beam. Players who lose all lives are revived with three lives when the squad reaches the next sector.

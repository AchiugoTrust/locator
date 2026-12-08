# Locator

**Hold the point. Share the code.**

Locator helps someone find their way to a person’s shared map pin. A Captain shares their location and a short code; anyone with that code can open a map and get a route to the Captain.

## What it does

- Captains create an account and share their live device position, or place a pin manually.
- Each Captain gets a six-character sharing code and a link to their map.
- Seekers can enter a code, view the Captain’s latest position, and get walking or driving directions.
- The map shows when a Captain’s position was last updated.

> **Location privacy:** Anyone with a Captain’s code can view that Captain’s shared position. Share codes only with people you trust. Route requests use the public OSRM routing service, and map tiles come from OpenStreetMap.

## Run locally

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev
```

This starts the API server and Vite development server. Open the Vite URL shown in your terminal (usually `http://localhost:5173`).

Other useful commands:

```bash
npm run typecheck
npm run build
npm start
```

`npm start` serves the production build, so run `npm run build` first.

## Deploy

Locator runs as one Node.js service that serves both the frontend and API. For Railway, configure:

- **Build command:** `npm run build`
- **Start command:** `npm start`
- **Persistent volume mount:** `/app/data`

The SQLite database is created in the app’s `data/` directory. Keep it on persistent storage in production so accounts and locations survive redeployments. Use the Railway HTTPS domain for mobile testing; device geolocation requires a secure context.

## Built with

- React, TypeScript, and Vite
- Express and SQLite
- Leaflet and OpenStreetMap
- OSRM for walking and driving routes

## Roadmap

- Let seekers explicitly opt in to share a guest name, avatar, and live location with the Captain.
- Show those details only to that Captain, never to other seekers.
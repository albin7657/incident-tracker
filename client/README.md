# Incident Tracker client

React (Vite) front end for the incident tracker API in `../server`.

## Setup

1. Copy `.env.example` to `.env` and set `VITE_API_URL` to the server's address, without `/api`:

   ```
   VITE_API_URL=http://localhost:5000
   ```

   For any deployed build use an `https://` address. The login token is sent with every
   request, so over plain `http://` it would travel unencrypted.

2. In `server/.env`, set `CLIENT_URL` to this client's address. The server only allows
   requests from that origin (CORS), so without it every request fails in the browser:

   ```
   CLIENT_URL=http://localhost:5173
   ```

3. Install and run:

   ```
   npm install
   npm run dev
   ```

## Scripts

- `npm run dev`: start the dev server on http://localhost:5173
- `npm run build`: production build into `dist/`
- `npm run lint`: ESLint
- `npm run preview`: serve the production build

## Structure

- `src/api/`: the single API client (`client.js`) and endpoint helpers
- `src/auth/`: token storage and the auth context
- `src/routes/`: protected and public-only route guards
- `src/components/`: layout and form pieces
- `src/pages/`: one component per page
- `src/styles/variables.css`: shared colours, spacing and sizes

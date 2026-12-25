# Incident Tracker

A small full-stack web app for reporting service outages and following each one from first report to resolution.

**The problem it solves:** when something breaks, a team needs one place to record what is affected, how severe it is, who is working on it and what has happened so far. Incident Tracker keeps that record. Each incident belongs to a service, moves through a fixed status workflow (open → investigating → resolved), and keeps a timeline of every status change and note. A dashboard shows how many incidents there are and how long they take to resolve on average.

## Features

- **Accounts:** register and log in with email and password. Passwords are hashed with bcrypt, and the session uses a JWT that expires after 1 day. A wrong email and a wrong password get the same error.
- **Services:** list and add the services that incidents belong to. Names are unique, ignoring case.
- **Incidents:**
  - Report an incident with a title, description, service and severity (low, medium, high or critical). If the service isn't listed, you can add it from the same form without losing what you typed.
  - The list can be filtered by status, severity and service, is paged (20 per page) and newest first. Filters and page are kept in the URL.
  - The detail page shows every field and the full timeline, oldest first.
  - The status can only move open → investigating → resolved. Resolving records the time. If two people change the status at once, only one succeeds; the other sees the reason and the page reloads.
  - Notes (up to 1000 characters) are added to the timeline.
- **Dashboard:** total incidents, counts by status and by severity (each row links to the filtered list), and the average time to resolve, such as "2h 15m".
- **Errors:** every server error uses one format, and field errors from the server appear under the matching form field.

## Technologies

| Part | Technologies |
|---|---|
| Server | Node.js, Express 5, MongoDB with Mongoose 9, zod 4 (validation), jsonwebtoken, bcryptjs, cors, dotenv |
| Server tests | Vitest 5, Supertest, mongodb-memory-server (an in-memory MongoDB, so tests never touch your database) |
| Client | React 19, React Router 7, Vite 8, plain CSS with shared variables, ESLint |

## Architecture

### Folder structure

```
incident-tracker/
├── docs/
│   ├── design.md                               # data model, status rules, API and error format
│   ├── code0-log.md                            # how Code0 was used for each feature
│   ├── incident-tracker.postman_collection.json
│   └── screenshots/
├── server/
│   ├── src/
│   │   ├── server.js        # entry point: loads .env, checks required settings, connects to MongoDB, starts listening
│   │   ├── app.js           # Express app: middleware and routes
│   │   ├── config/          # MongoDB connection
│   │   ├── routes/          # URL → middleware → controller
│   │   ├── middleware/      # requireAuth, validate, validateObjectId, errorHandler
│   │   ├── validators/      # zod schemas for request bodies and queries
│   │   ├── controllers/     # read the request, send the response
│   │   ├── services/        # business logic (auth, services, incidents, dashboard)
│   │   ├── models/          # Mongoose models: User, Service, Incident
│   │   └── utils/           # JWT helpers, httpError
│   └── tests/               # Vitest + Supertest API tests
└── client/
    └── src/
        ├── api/             # one API client (token, error format) and one file per resource
        ├── auth/            # token storage, AuthProvider, useAuth
        ├── routes/          # ProtectedRoute, PublicOnlyRoute
        ├── components/      # Layout, FormField, FormError, Badge, ...
        ├── hooks/           # useKeyedRequest (cancels and ignores outdated requests)
        ├── pages/           # Dashboard, incident list / create / detail, login, register
        └── styles/          # CSS variables
```

### How a request moves through the server

1. **`server.js`** loads `server/.env` and refuses to start unless `CLIENT_URL` is set and `JWT_SECRET` is set and at least 32 bytes long. It then connects to MongoDB and starts listening.
2. **`app.js`** runs `cors` (allowing only `CLIENT_URL`), then `express.json()`, then the matching router under `/api/...`.
3. **Router:** every route except health, register and login first runs **`requireAuth`**. It reads `Authorization: Bearer <token>`, verifies the JWT (HS256) and loads the user into `req.user`. Token problems give `401`.
4. **`validate`** checks the body (or query) with a zod schema and drops unknown fields. **`validateObjectId`** checks `:id`. Invalid input gives `400` with field `details`.
5. The **controller** passes the request data to a **service**, which holds the business rules and talks to MongoDB through the **models**.
6. The controller sends the JSON response.
7. **Errors:** anything thrown or rejected, including from `async` handlers, reaches **`errorHandler`**, which always answers:

   ```json
   { "error": { "message": "...", "details": [] } }
   ```

   `details` is optional. 5xx errors are logged and sent as "Something went wrong". Unknown routes give `404` "Route not found".

## API

All routes need a JWT (`Authorization: Bearer <token>`) except health, register and login. A Postman collection is in `docs/incident-tracker.postman_collection.json`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | Create an account. Returns `{ token, user }` |
| POST | `/api/auth/login` | Log in. Returns `{ token, user }` |
| GET | `/api/auth/me` | The logged-in user |
| GET | `/api/services` | All services, sorted by name |
| POST | `/api/services` | Add a service. `409` if the name exists (ignoring case) |
| GET | `/api/incidents?status=&severity=&service=&page=&limit=` | Filtered, paged list, newest first. Returns `{ incidents, page, limit, total }` |
| POST | `/api/incidents` | Report an incident. `400` if the service doesn't exist |
| GET | `/api/incidents/:id` | One incident with its timeline |
| PATCH | `/api/incidents/:id/status` | Move to the next status. `400` for any other change |
| POST | `/api/incidents/:id/notes` | Add a note to the timeline |
| GET | `/api/dashboard` | `{ total, byStatus, bySeverity, averageResolutionMs }` |

## Setup

### Requirements

- **Node.js 22.12 or newer** (Vitest 5 needs `^22.12.0`, `^24` or `>=26`; Mongoose 9 and Vite 8 need 20.19 or newer). Check with `node -v`.
- **A MongoDB database.** The steps below use MongoDB Atlas.

### 1. MongoDB Atlas

1. Create a free cluster at <https://www.mongodb.com/atlas>.
2. Under **Database Access**, create a database user with a password.
3. Under **Network Access**, add your current IP address.
4. Choose **Connect → Drivers** and copy the connection string (`mongodb+srv://...`). Put your user's password in it, and add a database name after the host, for example `/incident-tracker`.

### 2. Install

From the project root:

```
npm --prefix server install
npm --prefix client install
```

### 3. Environment files

Copy both example files:

| Shell | Commands |
|---|---|
| Mac / Linux | `cp server/.env.example server/.env` and `cp client/.env.example client/.env` |
| Windows (PowerShell) | `Copy-Item server\.env.example server\.env` and `Copy-Item client\.env.example client\.env` |

**`server/.env`:**

| Variable | Value |
|---|---|
| `MONGO_URI` | your Atlas connection string |
| `CLIENT_URL` | `http://localhost:5173`. The server only allows requests from this address (CORS), and won't start without it. |
| `PORT` | `5000` |
| `JWT_SECRET` | at least 32 random bytes. The server won't start with less. |

To generate a `JWT_SECRET`, run this on any system:

```
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

**`client/.env`:**

| Variable | Value |
|---|---|
| `VITE_API_URL` | the server's address **without** `/api`, for example `http://localhost:5000`. Use `https://` for any deployed build. |

Both `.env` files are ignored by git.

## Running

Use two terminals, both from the project root:

```
npm --prefix server run dev
```

```
npm --prefix client run dev
```

Then open <http://localhost:5173>.

- `npm --prefix server run dev` restarts the server on changes (nodemon). `npm --prefix server start` runs it without nodemon.
- `npm --prefix client run build` builds the client into `client/dist`, and `npm --prefix client run preview` serves that build.

### Tests

```
npm --prefix server test
```

This runs the API tests with Vitest against an in-memory MongoDB. Your `.env` database isn't used. The first run downloads a MongoDB binary, so it needs internet access and takes longer.

The client has no automated tests. Check it with:

```
npm --prefix client run lint
npm --prefix client run build
```

## Screenshots

**Log in**

![Log in page](docs/screenshots/login.png)

**Field errors from the server**

![Login form showing "Email is invalid" and "Password is required"](docs/screenshots/login-errors.png)

**Dashboard**

![Dashboard with totals, average time to resolve, and counts by status and severity](docs/screenshots/dashboard.png)

**Incident list**

![Incident list with filters, status and severity badges, and pagination](docs/screenshots/incident-list.png)

**Reporting an incident and adding a missing service**

![Report an incident form with the Add a service section open](docs/screenshots/report-incident.png)
![Add a service section, severity and Create incident button](docs/screenshots/add-service.png)

**Incident detail**

![Resolved incident with its fields and status](docs/screenshots/incident-detail.png)
![Timeline oldest first, and the Add a note form](docs/screenshots/incident-timeline.png)

## AI development experience

I used Code0 to plan, build, test and review each feature. I also used Claude to plan the project, review Code0's plans, and provide the starter server code and the status transition function.

Some feature plans changed during review before they were built:

- **Password limit:** it's measured in bytes, not characters, because bcrypt ignores anything after 72 bytes.
- **Average resolution time:** `Math.round(null)` returns 0, so missing data would have shown as a zero average. It now returns null.
- **Adding a service:** pressing Enter while adding a service would have submitted the whole incident. It now adds only the service.

I checked each feature myself, through the API or in the app. The tasks below list what I verified. The full log is in [`docs/code0-log.md`](docs/code0-log.md).

## Code0 tasks

### 1. Login and registration
- **Code0 helped:** planned and built the user model, JWT login, validation and tests.
- **Changed in review:** the password limit is measured in bytes, not characters, because bcrypt ignores anything after 72 bytes.
- **I verified:** API responses never include passwordHash. A wrong password and an unknown email took almost the same time (300 ms and 304 ms).
- **Outcome:** working login with automated tests.

### 2. Service catalogue
- **Code0 helped:** designed a unique index that ignores case, and built the routes.
- **I verified:** adding the same name in capitals returns 409.
- **Outcome:** duplicate services are blocked by the database itself.

### 3. Status workflow and notes
- **Code0 helped:** reviewed the status function, then built the routes and tests.
- **I verified:** I moved incidents from Open to Investigating to Resolved in the app and saw the status update in the list.
- **Outcome:** only valid status changes are accepted, covered by automated tests.

### 4. Dashboard
- **Code0 helped:** planned the MongoDB aggregation and explained each stage.
- **Changed in review:** Math.round(null) returns 0, so missing data would have shown as a zero average. It now returns null.
- **I verified:** the dashboard totals match the five incidents in the list.
- **Outcome:** counts and average resolution time from one query.

### 5. Incident screens
- **Code0 helped:** built the list, create and detail pages.
- **Changed in review:** pressing Enter while adding a service would have submitted the whole incident. It now adds only the service.
- **I verified:** I created five incidents across four services through the app.
- **Outcome:** the full workflow works in the browser.

## Known limitations

- **The login token is stored in `localStorage`.** Any script running on the page could read it, so an XSS bug would expose it.
- **There's no rate limiting on login,** so password guessing isn't slowed down.
- **There's no token revocation.** A token stays valid until it expires (1 day), even after logging out.
- **There are no automated client tests.** The client is checked with lint, build and by hand.

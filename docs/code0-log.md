# Code0 development log

I used Code0 to plan, build, test and review each feature. I also used Claude to
plan the project, review Code0's plans, and provide the starter server code and
the status transition function.

## 1. Login and registration
- **Code0 helped:** planned and built the user model, JWT login, validation and tests.
- **Changed in review:** the password limit is measured in bytes, not characters,
  because bcrypt ignores anything after 72 bytes.
- **I verified:** API responses never include passwordHash. A wrong password and an
  unknown email took almost the same time (300 ms and 304 ms).
- **Outcome:** working login with automated tests.

## 2. Service catalogue
- **Code0 helped:** designed a unique index that ignores case, and built the routes.
- **I verified:** adding the same name in capitals returns 409.
- **Outcome:** duplicate services are blocked by the database itself.

## 3. Status workflow and notes
- **Code0 helped:** reviewed the status function, then built the routes and tests.
- **I verified:** I moved incidents from Open to Investigating to Resolved in the
  app and saw the status update in the list.
- **Outcome:** only valid status changes are accepted, covered by automated tests.

## 4. Dashboard
- **Code0 helped:** planned the MongoDB aggregation and explained each stage.
- **Changed in review:** Math.round(null) returns 0, so missing data would have shown
  as a zero average. It now returns null.
- **I verified:** the dashboard totals match the five incidents in the list.
- **Outcome:** counts and average resolution time from one query.

## 5. Incident screens
- **Code0 helped:** built the list, create and detail pages.
- **Changed in review:** pressing Enter while adding a service would have submitted
  the whole incident. It now adds only the service.
- **I verified:** I created five incidents across four services through the app.
- **Outcome:** the full workflow works in the browser.
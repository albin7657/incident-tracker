# Incident Tracker Design

## User
- name: required
- email: required, unique, lowercase
- passwordHash: required, never returned

## Service
- name: required, unique ignoring case, max 100
- description: optional, max 500

## Incident
- title: required, 5-120 characters
- description: required, max 2000
- service: reference to Service, required
- severity: low | medium | high | critical, required
- status: open | investigating | resolved, default open
- createdBy: reference to User, taken from the token
- resolvedAt: null until resolved
- timeline: embedded list of { type, message, user, at }
  - type: created | status_change | note

All models use timestamps.

## Status rules
- Allowed: open -> investigating -> resolved. Nothing else.
- Moving to resolved sets resolvedAt.
- Every status change adds a timeline entry.

## API
All routes need a JWT except health, register and login.
- GET /api/health
- POST /api/auth/register
- POST /api/auth/login
- GET /api/auth/me
- GET, POST /api/services
- GET /api/incidents?status=&severity=&service=&page=&limit=
- POST /api/incidents
- GET /api/incidents/:id
- PATCH /api/incidents/:id/status
- POST /api/incidents/:id/notes
- GET /api/dashboard

## Errors
Format: { "error": { "message": "...", "details": [] } }
details is optional.
- 400 invalid input or status change
- 401 not logged in
- 404 not found
- 409 duplicate email or service name

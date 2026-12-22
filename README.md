# QuickOps Ops Queue

A small request triage and assignment app: Next.js (App Router), TypeScript, SQLite (libSQL: a local file, or Turso when hosted) and React.

## Setup and run
Requires **Node.js 22**.

```bash
npm install
npm run dev    # http://localhost:3000
npm test
npm run typecheck
npm run build && npm start   # production mode
```

The database is created and seeded on first run at `data/quickops.db`. Delete it (server stopped) to reset.
`DB_FILE` overrides the database location. No external service is needed locally.

## Deploy to Vercel
Vercel cannot keep a local database file, so create a [Turso](https://turso.tech) database, then import
this repository in Vercel and add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` as environment variables.
The tables and seed data are created on the first request.

## API

| Method and path | Purpose | Responses |
|---|---|---|
| `GET /api/agents` | Agents, remaining capacity, assigned request IDs | 200 |
| `GET /api/requests` | Requests with `assignedAgentId` and `unassignedReason` | 200 |
| `POST /api/requests` | Create from `title`, `priority`, `skill`, `effortPoints` | 201, 400, 413, 415 |
| `POST /api/assignments/run` | Run assignment (no body, or `{}`) | 200, 400 |

Run result: `{ "assignedCount", "unassignedIds", "unassigned": [{ "id", "reason" }] }`.
Wrong methods return 405, unknown API routes 404.

## Design Notes

**Data model.** `agents(id, name, skills, capacity)` and `requests(id, title, priority, skill, effortPoints,
createdAt, assignedAgentId, unassignedReason)`. Skills are a JSON array in one column. Remaining capacity is
calculated from assignments rather than stored, so it cannot drift.

**Algorithm.** Sort unassigned requests by priority, `createdAt`, ID. For each, keep agents with the skill and
enough capacity, then pick the one with the most capacity left (lowest ID on a tie). It is greedy, as the brief
specifies, so it does not try to maximise the number of requests assigned. `lib/assignment.ts` is a pure
function; the run saves all its decisions in one transaction. Reruns only look at unassigned requests and
capacity never increases, so a second run gives the same state.

**Assumptions.**
- `no_matching_skill` and `no_capacity` are refreshed on each run. A new request shows "not run yet" until then.
- IDs continue as R110, R111 and so on, and are compared numerically (R999 comes before R1000).
- Titles are trimmed before length checks. Unknown fields and numbers sent as strings are rejected.
- A single server instance, with no login or manual assignment (out of scope).
- `data/seed.json` was transcribed from the tables in the brief.

**With more time:** add request completion, which frees agent capacity and lets waiting requests be assigned.

## Submission notes
- Screenshot or recording: _to add_
- Incomplete items: _to confirm_ (no browser tests)
- Time spent: _to fill in_

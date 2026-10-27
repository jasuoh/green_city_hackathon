# IDEA

The hackathon scope on one page. Fill it in together at the start, before `/project-init`
(superpowers `brainstorming` helps); update it when the scope changes. Keep answers short.

Draft taken from [`docs/plan.md`](docs/plan.md) on 2026-10-27; the team confirms or changes it in hour 0.

**Status 2026-10-27 evening:** on `dev`, demo steps 1, 3, 4 and 5 work by bike in the map page
(`prototype/`), with shade computed live for any date. Open for the demo: phone, public URL,
walking (step 2), a real time slider (step 4) and robust directions (step 6). Who does what on
day 2: [`docs/plan.md`](docs/plan.md#working-on-day-2).

## Event

- **Pitch in one sentence:** The coolest and safest way through Heilbronn: a walking and cycling router that follows shade from real 3D buildings and street trees, avoids danger spots measured by sensor bikes, and finds the sunniest way in winter.
- **Deadline and feature freeze:** final pitch Thursday 2026-10-29; feature freeze Wednesday 2026-10-28 evening (exact times from the event schedule).
- **What do the judges score?** (criteria from the event page)
- **Language of the user interface:** German (English later if time allows).

## Problem

- **Who has the problem?** People who walk or cycle through Heilbronn on hot days, especially older people, children and commuters by bike.
- **What is the problem, in one sentence?** In full sun, walking and cycling is exhausting and a health risk, and nobody can tell which way is shaded or where cars pass cyclists too close.
- **How do they deal with it today?** Google Maps or Komoot, which optimise only for time or distance; local knowledge.

## Demo journey

What can a user do at the end of the demo? Write it as 3–6 steps a judge can watch.

1. Open the app on a phone and pick a start and a destination by search or tap.
2. Choose walk or bike and the time of day.
3. Compare the fastest route with the cool & safe one: map, shade %, danger, extra minutes.
4. Move the time slider and watch the shadows and the route change.
5. Switch to winter mode: the route now looks for sun.
6. Start navigation and see German turn-by-turn instructions.

## Success

- **What must work live in the demo?** Steps 1–4 on a phone, from a fresh start, for the demo route Hauptbahnhof → Pfühlpark at 15:00.
- **How do we know it worked?** The cool & safe route has clearly more shade than the fastest one (2026-10-27, live shade by bike: 53 % vs. 41 %, 1 % longer) and is at most 25 % longer.

## Deliberately later

Things we will not build during the hackathon, even if they are tempting.

- Tree heights from the LGL surface model (nDOM).
- User accounts, saved routes, live data.
- Our own Valhalla server (we use the public FOSSGIS demo server for directions).

## Assumptions to check

Untested beliefs the demo depends on. Check the riskiest first.

| Assumption | How we check it | Status |
|---|---|---|
| The ATRAI data may be shown publicly | ask the organisers for the licence | open |
| The public Valhalla server is fast and reliable enough for the demo | backend cache; app works without directions | open |
| Phones can load the map fast enough | shadows already come per tile; buildings and danger per tile (#7); test on a phone | open |
| Everyone (laptop and cloud session) gets the city data quickly | data access decision in [`docs/plan.md`](docs/plan.md#data-access-for-the-team-and-the-cloud-decision-for-day-2); one test cloud session | open |
| Judges can open the demo on their own phone | deploy with the full data (#6) | open |
| The shade model matches reality | walk the demo route at 15:00, compare with photos | open |

## Shared contracts and owners

Agree on these before splitting work. One owner per shared file. Fill in the names at the start
of day 2; the proposed split by area is in [`docs/plan.md`](docs/plan.md#areas).

| Contract / shared file | Owner | Where it is defined |
|---|---|---|
| API / data model |  | data: [`docs/decisions/0001-data-contract.md`](docs/decisions/0001-data-contract.md); API: [`docs/decisions/0002-live-shade-and-api.md`](docs/decisions/0002-live-shade-and-api.md) |
| Lockfile (one owner per lockfile, e.g. backend and frontend) |  | `backend/uv.lock`, `frontend/pnpm-lock.yaml`, `pipeline/uv.lock` |
| Migrations / generated files |  | no database; generated data in `data/processed/`, `data/web/` (pipeline) |
| Data fetch script and data schema (if external data) |  | `pipeline/` and [`data/README.md`](data/README.md) |
| Deployment (platform, environment variables) |  | `Dockerfile`; platform to pick (Render, Fly.io, Railway or Cloud Run); #6 |
| Design system (if UI) |  | `design-system/<project>/MASTER.md` (does not exist yet) |

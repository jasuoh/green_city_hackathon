# 0003 – React web app for the demo, prototype as fallback

- **Date:** 2026-10-28
- **Status:** accepted
- **Deciders:** jasuoh (lead) for the hackathon team

## Context

Issue #8 asks whether to demo the prototype (`prototype/index.html`, one HTML file that already has
search, bike and walk routes, live shade, 3D buildings, tiles, directions and navigation) or a
React app (`frontend/`, so far only the Vite starter). The team has time until 2026-10-29 13:00,
two people for the frontend and two for backend and data, and wants a colourful, minimalistic
desktop web app with green zones, German and English, and light and dark mode.

## Decision

We build the web app in React (`frontend/`), desktop first, following
[`docs/frontend-plan.md`](../frontend-plan.md). The prototype stays as it is and is the fallback for
the pitch until React passes the plan's demo checklist.

## Consequences

- Two frontend people can work in parallel in separate folders; the backend API stays as in ADR 0002,
  plus `/api/trees` and `/api/green` per tile.
- Porting costs time the prototype does not need; the demo checklist and the fallback contain that risk.
- GPS navigation and the phone layout come after desktop works.
- The deploy serves `frontend/dist` (the `Dockerfile` already does); `prototype/` stays reachable.

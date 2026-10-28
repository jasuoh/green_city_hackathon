# Pitfalls

Real incidents only, append-only. No speculation, no general advice: if it did not happen
in this repo, it does not go here. Newest entry at the bottom.

Format:

```markdown
## YYYY-MM-DD – short title

- **Symptom:** what we saw (error text, behavior)
- **Cause:** what actually caused it
- **Fix:** what we changed (PR/commit)
- **Prevent:** rule, check or test that stops it from happening again (optional)
```

## 2026-10-27 – backend CI picks Python 3.15 and cannot build h5py

- **Symptom:** CI job `backend` fails in `uv sync --locked`: `Failed to build h5py==3.16.0 … libhdf5.so: cannot open shared object file` (build path `cpython-315`); locally and in the Docker image (Python 3.13) everything passes.
- **Cause:** the backend only says `requires-python = ">=3.13"` and had no `.python-version`, so uv on the CI runner picks the newest Python. `pvlib` (added for live shade) pulls in `h5py`, which has no wheel for 3.15 yet.
- **Fix:** `backend/.python-version` pins 3.13 (#12).
- **Prevent:** every uv project pins its Python (`.python-version` or an upper bound in `requires-python`, as in `pipeline/`).

## 2026-10-28 – frontend build fails on macOS: two files differ only in case

- **Symptom:** `pnpm build` on macOS: `TS1149: File name '…/planner/routeCard.ts' differs from already included file name '…/planner/RouteCard.ts' only in casing`; CI (Linux) passes. The Vite dev server also kept serving the wrong module.
- **Cause:** a component `RouteCard.tsx` and its logic `routeCard.ts` in the same folder; macOS file systems ignore case, so `./RouteCard` and `./routeCard` are the same file there. Happened before with `Routes.tsx` / `routes.ts` (#32).
- **Fix:** `planner/routeCard.ts` renamed to `cardModel.ts`.
- **Prevent:** a component's helper file gets its own name, not the component's name in lower case.

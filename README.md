# Cool & Safe Routes Heilbronn

Green City Hackathon Heilbronn, 27–29 Oct 2026 (theme: climate adaptation).

**The idea: shade for pedestrians and cyclists.** On hot days, walking or cycling through the
city in full sun is exhausting and, for older people and children, a health risk. Normal route
planners only know the shortest or fastest way. Our app finds the **shadiest** way from A to B
for the time of day you travel, and the **sunniest** way in winter.

- **Pedestrians** get the route with the most shade; on wide streets the app picks the shady side.
- **Cyclists** get a route that balances shade with safety: it avoids streets where sensor bikes
  measured cars passing too close (ATRAI data), and can also avoid fine dust and bumpy surfaces.
- **Where the shade comes from:** measured 3D buildings of the state survey (LGL LoD2) and the
  city's tree register, turned into a shade value for every street and path, every hour from 08:00 to 20:00.

## How the bike data is implemented

1. **Bike network:** the OpenStreetMap bike network of Heilbronn (one-way streets respected,
   35,000 edges). Shade is measured on the right-hand side of the street in the direction of
   travel, where cyclists actually ride.
2. **Sensor data:** the ATRAI platform (`api.atrai.bike`, no key needed) has measurements from
   sensor bikes ridden in Heilbronn (Dec 2025 – Oct 2026). We fetch:
   - overtaking distances of cars (cm),
   - danger zones (risk index),
   - fine dust PM2.5 (µg/m³),
   - surface roughness,
   - speed of the riders (km/h).
3. **Map matching:** every measurement is snapped to the nearest bike edge (within 8–15 m) and
   averaged per edge (`pipeline/shademap/atrai.py`).
4. **Criteria 0–1:** each edge gets `crit_danger`, `crit_pm` and `crit_rough` (1 = bad):
   - danger combines "closer than the legal 150 cm" with the rank of ATRAI's risk index;
   - fine dust and roughness are ranked among the measured streets.

   Streets without measurements get a neutral value and the flag `has_* = false`, so the app
   can show where the data is thin.
5. **Route cost:** travel time (from the measured speed, otherwise 15 km/h) ×
   (1 + heat + 1.5·danger + 0.5·fine dust + 0.5·roughness), with heat = 1 − shade at that hour.
   The weights are sliders in the app. In winter, heat flips to "look for sun".

Coverage today: speed on 34 % of the bike edges, roughness on 30 %, PM2.5 on 13 %, danger on
7 %, concentrated on the routes the sensor bikes rode. Details:
[`pipeline/README.md`](pipeline/README.md#method-and-assumptions) and the field list in
[`docs/decisions/0001-data-contract.md`](docs/decisions/0001-data-contract.md).

| What | Where |
|---|---|
| Plan, work packages, proposed `IDEA.md` and API | [`docs/plan.md`](docs/plan.md) |
| Shade pipeline: how to run it, method, assumptions | [`pipeline/README.md`](pipeline/README.md) |
| Data sources, licences, attribution, samples | [`data/README.md`](data/README.md) |
| Data contract (fields, units) | [`docs/decisions/0001-data-contract.md`](docs/decisions/0001-data-contract.md) |
| Data quality report (OSM vs. LoD2, trees) | [`docs/data-report.md`](docs/data-report.md) |
| Browser prototype (3D, shadows, ATRAI, Valhalla) | [`prototype/README.md`](prototype/README.md) |

### Run the app

**Just run it (Docker):** with [Docker Desktop](https://docs.docker.com/desktop/) (Windows needs
WSL 2), nothing else to install:

```bash
docker compose up --build    # first start computes the data into ./data (~400 MB, ~10 min)
```

**Develop (native):** `python scripts/setup.py install` installs the missing tools (winget on
Windows, Homebrew on macOS; prints the commands on Linux), creates `.env` and runs `make install`.
Then, on Linux, macOS and Windows (in **Git Bash**):

```bash
make data               # shade + route data, ~400 MB download, ~10 min on the first run
make dev
```

Then open the map at **<http://localhost:8000/prototype/>**: search start and destination,
pick date and time, compare the fastest and the cool & safe route. Shade is computed live for
any date ([ADR 0002](docs/decisions/0002-live-shade-and-api.md)). API docs:
<http://localhost:8000/api/docs>. The React app at <http://localhost:3000> is still the empty
Vite skeleton.

On Windows, run `python scripts/setup.py` once after cloning so Claude Code sees the project skills.

### Shade pipeline only

Quick start (needs [uv](https://docs.astral.sh/uv/); the first run downloads about 400 MB):

```bash
cd pipeline
uv sync
uv run pytest                          # unit tests, no data needed
uv run python -m shademap.run_all      # whole city, ~6 min (first run ~10 min)
uv run python -m shademap.export_web   # GeoJSON for the frontend
uv run python -m shademap.export_mvp   # graph for the prototype
cd .. && python3 -m http.server 8765   # prototype: http://localhost:8765/prototype/
```

![Bike demo: fastest vs. cool & safe route, Hauptbahnhof → Pfühlpark at 15:00](docs/img/bike_route_demo.png)

The rest of this README describes the hackathon template the repository is built on.

---

## Hackathon Template for Claude Code (+ optional Codex)

A GitHub template for hackathon teams where several people, each with Claude Code (Codex CLI
optional), work on one repository at the same time without their agents overwriting each other. Everything is plain files: clone the repo
and both tools have the same rules, skills and agent roles. No setup script.

## What's inside

| Piece | Where | What it gives you |
|---|---|---|
| Shared rules | [`AGENTS.md`](AGENTS.md) (`CLAUDE.md` imports it) | working style, Git rules, multi-agent workflow, safety rules; one source for both tools |
| Scope | [`IDEA.md`](IDEA.md) | problem, demo journey, deliberately later, assumptions, shared contracts |
| Project skills | [`.agents/skills/`](.agents/skills/) (Claude: symlinks in `.claude/skills/`) | `project-init`, `ui-ux-pro-max` (design system), `taste-skill` (art direction, visual polish), `web-design-guidelines`, `playwright-cli`, `gh-fix-ci`, `gh-address-comments`, `to-tickets`; Codex only (Claude uses the plugins): `frontend-design`, `superpowers/` |
| Agent roles | `.claude/agents/`, `.codex/agents/` | `scout` (find code), `reviewer` (find defects), `tester` (run checks, report failures) |
| Claude plugins | `.claude/settings.json` | superpowers (TDD, planning, review, debugging), frontend-design; optional: Codex plugin for Claude (`/codex:review`) |
| GitHub | `.github/` | CI (`ci`), PR template with evidence, task/bug issue forms |

Third-party skills are committed as plain copies; sources and licenses are in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Start a project

**Every person, once:** install and log in with [`docs/setup.md`](docs/setup.md)
(git, gh, Node, Python, Claude Code; Codex optional).

**The lead, once:**

```bash
gh repo create my-hack --template jasuoh/hackathon-template --private --clone
cd my-hack
claude   # accept the trust dialog and the plugin prompt
```

Then invite the team, fill `IDEA.md` together and run `/project-init`.

The lead creates the issue labels once (commands in
[`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md#labels)).

## Hackathon workflow in brief

**Start here:** [`docs/playbook.md`](docs/playbook.md) — roles, time plan (one day or several), team rhythm,
rules of thumb and a demo checklist.

1. Scope in `IDEA.md`, shared contracts and owners of shared files first.
2. superpowers `writing-plans` → `to-tickets` → GitHub issues with blockers.
3. Claim an issue (assignee + `claimed` label + comment), work in **your own worktree** with
   its own `PORT`: one issue, one folder, one writing agent.
4. Implement with TDD; `scout` and `tester` help.
5. Final review by a fresh reviewer (Claude `reviewer` agent in a new session, or `/codex:review`
   if you have Codex); UI changes also get `web-design-guidelines` + browser check.
6. PR with evidence → CI green → the lead merges with `--match-head-commit <reviewed-sha>`.
7. Handoff comment on the issue before you stop.

Details and commands: [`docs/workflow.md`](docs/workflow.md).

## Adding or updating skills

- **Own skill:** create `.agents/skills/<name>/SKILL.md` (frontmatter `name` = folder name,
  `description` ≤ 1024 characters), then link it for Claude:
  `ln -s ../../.agents/skills/<name> .claude/skills/<name>`.
- **Third-party skill:** copy the upstream folder (with its license) into
  `.agents/skills/<name>/`, read every file before committing, add a symlink and a row to
  `THIRD_PARTY_NOTICES.md`.
- **Update:** copy the new upstream version over the old one, re-apply the local changes
  listed in `THIRD_PARTY_NOTICES.md`, and review the diff in its own PR.

## Options

| Option | How | Cost / privacy |
|---|---|---|
| Codex stop-time review gate | `/codex:setup --enable-review-gate` (per person) | every last Claude answer plus repo context goes to OpenAI; can block stopping for up to 15 min. Off by default; not recommended in a hackathon |
| Figma | Claude: `/plugin install figma@claude-plugins-official`; Codex per session: `codex -c 'mcp_servers.figma.url="https://mcp.figma.com/mcp"'` | design data flows through Figma's MCP server; needs a Figma login |
| Claude Agent Teams | `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` in your `.claude/settings.local.json` | experimental, several times the tokens; one machine only |

## Privacy

- `/codex:review` and `/codex:adversarial-review` send the diff **and untracked, non-ignored
  files** to OpenAI. Keep secrets in ignored files (`.env`, `*.pem`, `*.key` are ignored).
- `/codex:transfer` sends the whole Claude session transcript to OpenAI; `/codex:rescue`
  lets Codex write files. Use both deliberately.
- Claude's `Read` deny rules for `.env`/keys are not a sandbox: shell commands can still read
  them. Only put throwaway dev credentials in `.env`.
- superpowers telemetry is disabled (`SUPERPOWERS_DISABLE_TELEMETRY=1`) in both tools.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Plugin "…" is enabled in project settings but isn't installed here` | install it via `/plugin` (see [`docs/setup.md`](docs/setup.md)) |
| Codex ignores `.codex/agents` or `.codex/config.toml` | the project is not trusted: run `codex` in the repo once and accept |
| Claude does not see a project skill | `ls -l .claude/skills/` — the symlink is missing; create it (see "Adding or updating skills") |
| Two people work on the same issue | the earlier `claimed:` comment wins; see [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md) |

Known limits:

- Codex agent roles are read-only **by instruction only**; for a security-sensitive review
  start Codex with `codex -s read-only`.
- Codex reads `.codex/` only after each person trusted the project; `AGENTS.md` and
  `.agents/skills/` work without trust.
- Claude Code on the web and Codex Cloud do not load the repo plugins; rules and skills still work.

## License

MIT, see [`LICENSE`](LICENSE). Vendored skills keep their own licenses
([`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).

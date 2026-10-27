# Setup (every person, once, about 15 minutes)

Do this **before** the event. At the end, `claude` runs in the team repo and sees the agents
and plugins. Codex is optional.

**Windows:** works natively. Use **Git Bash** (installed with Git) for every command in this
guide; the `Makefile` needs a POSIX shell. The repo uses symlinks (`.claude/skills/`), which a
plain Windows checkout turns into text files; after cloning, run `python scripts/setup.py` once
to replace them with directory junctions (step 4). After installing tools with `winget`, open a
new terminal so the updated `PATH` applies.
[WSL 2](https://learn.microsoft.com/windows/wsl/install) also works; then clone inside the Linux
file system (`~/…`, not `/mnt/c/…`) and follow the Linux column.

## 1. Install

| Tool | Needed | macOS (Homebrew) | Linux / WSL | Windows (winget) |
|---|---|---|---|---|
| git | yes | `brew install git` | `sudo apt install git` | `winget install Git.Git` |
| GitHub CLI `gh` ≥ 2.94 | yes | `brew install gh` | [cli.github.com](https://github.com/cli/cli/blob/trunk/docs/install_linux.md) | `winget install GitHub.cli` |
| Node ≥ 18.18 | yes | `brew install node` | [nodejs.org](https://nodejs.org/en/download) or `nvm install --lts` | `winget install OpenJS.NodeJS.LTS` |
| Python ≥ 3.11 | yes (scripts of the `gh-*` skills) | `brew install python` | `sudo apt install python3` | `winget install Python.Python.3.13` |
| Claude Code | yes | `curl -fsSL https://claude.ai/install.sh \| bash` | same | `irm https://claude.ai/install.ps1 \| iex` |
| Codex CLI | optional | `npm install -g @openai/codex` | same | same as Linux |
| uv | yes (`backend/`, `pipeline/`) | `brew install uv` | `curl -LsSf https://astral.sh/uv/install.sh \| sh` | `winget install astral-sh.uv` |
| pnpm ≥ 10 | yes (`frontend/`) | `brew install pnpm` | `npm install -g pnpm@10` (newer Node versions no longer ship Corepack) | same as Linux |
| GNU make | yes (runs the app, see step 5) | preinstalled (Xcode Command Line Tools) | `sudo apt install make` | `winget install ezwinports.make` |
| Docker | optional (build the deploy image locally) | [Docker Desktop](https://docs.docker.com/desktop/) | [Docker Engine](https://docs.docker.com/engine/install/) | [Docker Desktop](https://docs.docker.com/desktop/) |

Plus whatever the project stack needs (it is in `AGENTS.md` section 2 after `/project-init`).

## 2. Log in

```bash
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
gh auth login          # GitHub.com, HTTPS, log in with a browser
claude                 # first start asks you to log in; then /exit
codex login            # optional
```

## 3. Check

```bash
python scripts/setup.py check    # python3 on Linux/macOS if `python` is missing
```

Run it from the repo once you have cloned it (step 4); every tool marked `MISSING` must be fixed.
Tools marked `optional` (Codex, Docker) only matter if you use them.

## 4. Join the team repo

The lead invites you to the repository first.

```bash
gh repo clone <org>/<hack>
cd <hack>
git switch dev             # the team branch (AGENTS.md section 4)
python scripts/setup.py    # links the skills (Windows) and checks your tools
claude
```

In Claude Code:

1. Accept the **trust** dialog and the **plugin** prompt (superpowers, frontend-design).
   If you missed it: `/plugin install superpowers@claude-plugins-official` and
   `/plugin install frontend-design@claude-plugins-official`.
2. `/agents` lists `scout`, `reviewer` and `tester`. If not, you are not in the repo folder.

Codex users additionally:

- Run `codex` once in the repo and accept the trust prompt (loads `.codex/`).
- For `/codex:review` inside Claude Code:
  `/plugin marketplace add openai/codex-plugin-cc`, then `/plugin install codex@openai-codex`.

## 5. Run the app

**Only run it, no development:** install [Docker Desktop](https://docs.docker.com/desktop/)
(on Windows it needs WSL 2: `wsl --install --no-distribution` in an admin PowerShell, then restart),
and in the repo:

```bash
docker compose up --build    # then open http://localhost:8000/prototype/
```

The first start computes the data into `./data` (~400 MB download, ~10 min); later starts reuse it.

**Develop:** from the repo root (Git Bash on Windows):

```bash
python scripts/setup.py install   # missing tools (winget/brew), .env, make install
make data               # once: shade and route data
make dev                # frontend http://localhost:3000, backend http://localhost:8000
```

Run `make install` again after every pull that changes dependencies.

`make dev` starts both servers; stop them with `Ctrl+C`. The working map is the prototype at
<http://localhost:8000/prototype/> (the React app on port 3000 is still a skeleton). Check the backend with
<http://localhost:8000/api/health> (`{"status":"ok"}`); its API docs are at
<http://localhost:8000/api/docs>. The shade and route data is not in Git: `make data` downloads
and computes it (about 400 MB, ~10 min on the first run). All commands: `AGENTS.md` section 2.

Done. How to work from here: [`workflow.md`](workflow.md), section "Your loop".

#!/usr/bin/env python3
"""Cross-platform setup helper (Linux, macOS, native Windows).

    python scripts/setup.py          # fix skill links, then check tools
    python scripts/setup.py links    # only fix skill links
    python scripts/setup.py check    # only check tools
    python scripts/setup.py install  # install missing tools, create .env, run `make install`

On Windows without symlink support, git checks out the symlinks in
.claude/skills/ as small text files that hold the target path. `links`
replaces each one with a directory junction (no admin rights needed) and
marks it skip-worktree so git does not report it as changed.

`install` uses winget (Windows) or Homebrew (macOS) for missing tools; on Linux,
and for tools installed by a remote script, it prints the command to run.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# (command, version arguments, needed)
TOOLS = [
    ("git", ["--version"], True),
    ("gh", ["--version"], True),
    ("node", ["-v"], True),
    ("claude", ["--version"], True),
    ("make", ["--version"], True),
    ("uv", ["--version"], True),
    ("pnpm", ["--version"], True),
    ("codex", ["--version"], False),
    ("docker", ["--version"], False),
]


# How to get each tool: winget id (Windows), brew formula (macOS), command to run yourself.
INSTALL = {
    "git": ("Git.Git", "git", "sudo apt install git"),
    "gh": ("GitHub.cli", "gh", "https://github.com/cli/cli/blob/trunk/docs/install_linux.md"),
    "node": ("OpenJS.NodeJS.LTS", "node", "nvm install --lts (or https://nodejs.org)"),
    "uv": ("astral-sh.uv", "uv", "curl -LsSf https://astral.sh/uv/install.sh | sh"),
    "make": ("ezwinports.make", "make", "sudo apt install make"),
    "claude": (None, None, "curl -fsSL https://claude.ai/install.sh | bash"),
}
CLAUDE_WINDOWS = "irm https://claude.ai/install.ps1 | iex   (in PowerShell)"


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def tracked_symlinks():
    # Mode 120000 marks a symlink in the git index.
    for line in git("ls-files", "-s").splitlines():
        meta, path = line.split("\t", 1)
        if meta.split()[0] == "120000":
            yield path


def fix_links():
    fixed = 0
    for rel in tracked_symlinks():
        link = ROOT / rel
        if link.is_symlink() or link.is_dir():
            continue  # already a working link or junction
        target = (link.parent / link.read_text().strip()).resolve()
        if not target.is_dir():
            print(f"skip {rel}: target {target} is not a directory")
            continue
        if os.name != "nt":
            link.unlink()
            link.symlink_to(os.path.relpath(target, link.parent))
        else:
            link.unlink()
            subprocess.run(
                ["cmd", "/c", "mklink", "/J", str(link), str(target)],
                check=True,
                capture_output=True,
            )
            git("update-index", "--skip-worktree", rel)
        print(f"linked {rel} -> {target.relative_to(ROOT)}")
        fixed += 1
    print(f"links: {fixed} fixed")


def check_tools():
    failed = sys.version_info < (3, 11)
    print(f"{'MISSING ' if failed else 'ok      '} python >= 3.11: {sys.version.split()[0]}")
    for name, args, needed in TOOLS:
        exe = shutil.which(name)
        if exe is None:
            print(f"{'MISSING ' if needed else 'optional'} {name}")
            failed |= needed
            continue
        out = subprocess.run([exe, *args], capture_output=True, text=True)
        version = (out.stdout or out.stderr).strip().splitlines()[0] if out.returncode == 0 else "error"
        print(f"ok       {name}: {version}")
        failed |= needed and out.returncode != 0
    gh = shutil.which("gh")
    if gh and subprocess.run([gh, "auth", "status"], capture_output=True).returncode != 0:
        print("MISSING  gh login: run `gh auth login`")
        failed = True
    return not failed


def install():
    """Install missing required tools, then .env and `make install`."""
    windows, mac = os.name == "nt", sys.platform == "darwin"
    pkg = "winget" if windows else "brew" if mac else None
    if pkg and not shutil.which(pkg):
        print(f"{pkg} not found; install the tools by hand (docs/setup.md)")
        pkg = None
    installed, manual = [], []
    for name, (winget_id, formula, command) in INSTALL.items():
        if shutil.which(name):
            continue
        package = winget_id if pkg == "winget" else formula if pkg == "brew" else None
        if package:
            print(f"installing {name} ...")
            args = ["winget", "install", "--id", package, "-e", "--silent"] if windows else ["brew", "install", package]
            if windows:
                args += ["--accept-source-agreements", "--accept-package-agreements"]
            subprocess.run(args, check=True)
            installed.append(name)
        else:
            manual.append(f"{name}: {CLAUDE_WINDOWS if name == 'claude' and windows else command}")
    npm = shutil.which("npm")
    if not shutil.which("pnpm") and npm:
        print("installing pnpm ...")
        subprocess.run([npm, "install", "-g", "pnpm@10"], check=True)
        installed.append("pnpm")
    if manual:
        print("Install these yourself, then run this again:")
        for line in manual:
            print(f"  {line}")
    if installed and windows:
        print(f"Installed {', '.join(installed)}. Open a new terminal (new PATH) and run this again.")
    if manual or (installed and windows) or not shutil.which("pnpm"):
        sys.exit(1)
    env = ROOT / ".env"
    if not env.exists():
        shutil.copy(ROOT / ".env.example", env)
        print("created .env from .env.example")
    subprocess.run([shutil.which("make"), "install"], cwd=ROOT, check=True)
    print("Done. Next: `make data` (once, ~10 min), then `make dev` and open http://localhost:8000/prototype/")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd not in ("all", "links", "check", "install"):
        sys.exit(__doc__)
    if cmd == "install":
        fix_links()
        return install()
    if cmd in ("all", "links"):
        fix_links()
    if cmd in ("all", "check") and not check_tools():
        sys.exit(1)


if __name__ == "__main__":
    main()

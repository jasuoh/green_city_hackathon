"""The live data as one release asset, so the deploy does not need `make data`.

    uv run python -m shademap.bundle pack     # data/processed/live -> data/live-data.tar.gz
    python bundle.py fetch DEST --tag T --sha256 H --token-file F   # the Dockerfile

Standard library only: the Dockerfile runs this file on its own, without the pipeline
dependencies. Details: docs/workflow.md#deploy.
"""

import argparse
import gzip
import hashlib
import http.client
import json
import shutil
import sys
import tarfile
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

# the repository root for `pack` (pipeline/shademap/bundle.py → ../..). Written with .parent, which
# never fails: the Dockerfile runs a copy at /bundle.py, where .parents[2] would raise IndexError
REPO = Path(__file__).resolve().parent.parent.parent
ASSET = "live-data.tar.gz"
# everything the deploy needs: the backend's required files plus walk network and green (with water)
FILES = (
    "faces",
    "blocks",
    "trees",
    "bike_edges",
    "bike_points",
    "bike_lines",
    "walk_edges",
    "walk_points",
    "walk_lines",
    "green",
)
GITHUB_REPO = "jasuoh/green_city_hackathon"


class BundleError(RuntimeError):
    pass


def sha256(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def pack(src, out):
    """The FILES of `src` as a flat .tar.gz (same bytes for the same files); its sha256."""
    missing = [n for n in FILES if not (Path(src) / f"{n}.parquet").is_file()]
    if missing:
        raise BundleError(f"missing in {src}: {', '.join(missing)}; run `make data` first")
    files = sorted(Path(src) / f"{n}.parquet" for n in FILES)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    with Path(out).open("wb") as raw, gzip.GzipFile("", "wb", fileobj=raw, mtime=0) as gz:
        with tarfile.open(fileobj=gz, mode="w") as tar:
            for f in files:
                info = tar.gettarinfo(f, arcname=f.name)
                info.mtime = info.uid = info.gid = 0
                info.uname = info.gname = ""
                info.mode = 0o644
                with f.open("rb") as data:
                    tar.addfile(info, data)
    return sha256(out)


def unpack(archive, digest, dest):
    """Check `archive` against `digest`, then extract its files into `dest` (all or nothing)."""
    actual = sha256(archive)
    if actual != digest:
        raise BundleError(f"checksum of {archive} is {actual}, expected {digest}")
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp, tarfile.open(archive) as tar:
        for m in tar.getmembers():
            if not m.isfile() or "/" in m.name or m.name in ("", ".", ".."):
                raise BundleError(f"unexpected entry {m.name!r} in {archive}")
        tar.extractall(tmp, filter="data")
        shutil.copytree(tmp, dest, dirs_exist_ok=True)


def asset_api_url(release, name):
    """API URL of the asset `name` in a release (JSON of the GitHub releases API)."""
    for asset in release.get("assets", []):
        if asset["name"] == name:
            return asset["url"]
    raise BundleError(f"release has no asset {name}")


def _get(url, token, accept):
    req = urllib.request.Request(url, headers={"Accept": accept})
    # not sent on to the storage host GitHub redirects the download to
    req.add_unredirected_header("Authorization", f"Bearer {token}")
    try:
        return urllib.request.urlopen(req, timeout=60)
    except urllib.error.HTTPError as ex:
        raise BundleError(f"GET {url}: {ex.code} {ex.reason}") from None
    except (urllib.error.URLError, TimeoutError) as ex:
        raise BundleError(f"GET {url}: {getattr(ex, 'reason', ex)}") from None


def download(repo, tag, token, out):
    """Download the asset of release `tag` (private repo: `token` needs read access)."""
    api = f"https://api.github.com/repos/{repo}/releases/tags/{tag}"
    with _get(api, token, "application/vnd.github+json") as res:
        url = asset_api_url(json.load(res), ASSET)
    with _get(url, token, "application/octet-stream") as res, Path(out).open("wb") as f:
        shutil.copyfileobj(res, f)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("pack", help="pack data/processed/live for a release")
    p.add_argument("--src", type=Path, default=REPO / "data" / "processed" / "live")
    p.add_argument("--out", type=Path, default=REPO / "data" / ASSET)
    f = sub.add_parser("fetch", help="download and unpack a release (Dockerfile)")
    f.add_argument("dest", type=Path)
    f.add_argument("--repo", default=GITHUB_REPO)
    f.add_argument("--tag", required=True)
    f.add_argument("--sha256", required=True)
    f.add_argument("--token-file", type=Path, required=True)
    args = parser.parse_args(argv)

    try:
        if args.cmd == "pack":
            digest = pack(args.src, args.out)
            print(f"{args.out}\nsha256 {digest}")
            return 0
        token = args.token_file.read_text().strip() if args.token_file.is_file() else ""
        if not token:
            print("no GitHub token: skipping the data bundle, the app runs on the sample")
            return 0
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / ASSET
            download(args.repo, args.tag, token, archive)
            unpack(archive, args.sha256, args.dest)
        print(f"data bundle {args.tag} unpacked into {args.dest}")
        return 0
    # OSError: a timeout or reset while reading the download; HTTPException: a cut-off download
    except (BundleError, OSError, http.client.HTTPException) as ex:
        print(f"error: {ex}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

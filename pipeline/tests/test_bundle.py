import io
import tarfile
import urllib.error

import pytest

from shademap import bundle
from shademap.bundle import FILES, BundleError, asset_api_url, main, pack, sha256, unpack


def live_dir(tmp_path):
    src = tmp_path / "live"
    src.mkdir()
    for name in FILES:
        (src / f"{name}.parquet").write_bytes(name.encode())
    (src / "notes.txt").write_text("not part of the bundle")
    return src


def evil_archive(tmp_path, add):
    archive = tmp_path / "evil.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        add(tar)
    return archive


def test_pack_then_unpack_gives_the_parquet_files(tmp_path):
    archive = tmp_path / "live-data.tar.gz"
    digest = pack(live_dir(tmp_path), archive)

    dest = tmp_path / "out"
    unpack(archive, digest, dest)

    assert sorted(p.name for p in dest.iterdir()) == sorted(f"{n}.parquet" for n in FILES)
    assert (dest / "faces.parquet").read_bytes() == b"faces"


def test_pack_is_reproducible(tmp_path):
    src = live_dir(tmp_path)
    assert pack(src, tmp_path / "a.tar.gz") == pack(src, tmp_path / "b.tar.gz")


def test_pack_refuses_a_folder_without_parquet(tmp_path):
    with pytest.raises(BundleError, match="missing"):
        pack(tmp_path, tmp_path / "x.tar.gz")


def test_pack_refuses_a_bundle_without_water_and_walk(tmp_path):
    src = live_dir(tmp_path)
    (src / "green.parquet").unlink()
    (src / "walk_points.parquet").unlink()
    with pytest.raises(BundleError, match="walk_points, green"):
        pack(src, tmp_path / "x.tar.gz")
    assert not (tmp_path / "x.tar.gz").exists()


def test_unpack_rejects_a_wrong_checksum(tmp_path):
    archive = tmp_path / "live-data.tar.gz"
    pack(live_dir(tmp_path), archive)
    with pytest.raises(BundleError, match="checksum"):
        unpack(archive, "0" * 64, tmp_path / "out")
    assert not (tmp_path / "out").exists()


def file_entry(name):
    def add(tar):
        info = tarfile.TarInfo(name)
        info.size = 4
        tar.addfile(info, io.BytesIO(b"evil"))

    return add


@pytest.mark.parametrize("name", ["../evil.parquet", "/tmp/evil.parquet", "sub/evil.parquet"])
def test_unpack_rejects_paths_outside_the_folder(tmp_path, name):
    archive = evil_archive(tmp_path, file_entry(name))
    with pytest.raises(BundleError, match="unexpected entry"):
        unpack(archive, sha256(archive), tmp_path / "out")
    assert not (tmp_path / "evil.parquet").exists()
    assert not (tmp_path / "out").exists()


def test_unpack_rejects_links(tmp_path):
    def add(tar):
        info = tarfile.TarInfo("faces.parquet")
        info.type = tarfile.SYMTYPE
        info.linkname = "/etc/passwd"
        tar.addfile(info)

    archive = evil_archive(tmp_path, add)
    with pytest.raises(BundleError, match="unexpected entry"):
        unpack(archive, sha256(archive), tmp_path / "out")


def test_asset_api_url_finds_the_asset_by_name():
    release = {
        "assets": [
            {"name": "other.zip", "url": "https://api.github.com/x/1"},
            {"name": "live-data.tar.gz", "url": "https://api.github.com/x/2"},
        ]
    }
    assert asset_api_url(release, "live-data.tar.gz") == "https://api.github.com/x/2"


def test_asset_api_url_names_the_missing_asset():
    with pytest.raises(BundleError, match="live-data.tar.gz"):
        asset_api_url({"assets": []}, "live-data.tar.gz")


def test_fetch_without_a_token_skips_and_succeeds(tmp_path, capsys):
    """The Dockerfile build without the gh_token secret (CI, make image): sample only."""
    dest = tmp_path / "live"
    dest.mkdir()
    args = ["fetch", str(dest), "--tag", "t", "--sha256", "0" * 64]
    assert main([*args, "--token-file", str(tmp_path / "missing")]) == 0
    assert list(dest.iterdir()) == []
    assert "skipping" in capsys.readouterr().out


def test_fetch_with_a_token_downloads_checks_and_unpacks(tmp_path, monkeypatch):
    archive = tmp_path / "live-data.tar.gz"
    digest = pack(live_dir(tmp_path), archive)
    seen = {}

    def fake_download(repo, tag, token, out):
        seen.update(repo=repo, tag=tag, token=token)
        out.write_bytes(archive.read_bytes())

    monkeypatch.setattr(bundle, "download", fake_download)
    token = tmp_path / "gh_token"
    token.write_text("secret\n")
    dest = tmp_path / "dest"
    args = ["fetch", str(dest), "--tag", "data-x", "--sha256", digest, "--token-file", str(token)]
    assert main(args) == 0
    assert seen == {"repo": bundle.GITHUB_REPO, "tag": "data-x", "token": "secret"}
    assert (dest / "faces.parquet").read_bytes() == b"faces"


def test_fetch_with_a_wrong_checksum_fails(tmp_path, monkeypatch, capsys):
    archive = tmp_path / "live-data.tar.gz"
    pack(live_dir(tmp_path), archive)
    monkeypatch.setattr(bundle, "download", lambda *a: a[-1].write_bytes(archive.read_bytes()))
    token = tmp_path / "gh_token"
    token.write_text("secret")
    args = ["fetch", str(tmp_path / "d"), "--tag", "t", "--sha256", "0" * 64, "--token-file", str(token)]
    assert main(args) == 1
    assert "checksum" in capsys.readouterr().err


@pytest.mark.parametrize("error", [urllib.error.URLError("no route to host"), TimeoutError("timed out")])
def test_a_network_error_is_a_bundle_error(monkeypatch, error):
    def fail(*args, **kwargs):
        raise error

    monkeypatch.setattr(bundle.urllib.request, "urlopen", fail)
    with pytest.raises(BundleError, match="GET https://example.org"):
        bundle._get("https://example.org", "t", "application/json")


def test_a_cut_off_download_is_a_clear_error(tmp_path, monkeypatch, capsys):
    import http.client

    def cut_off(*args):
        raise http.client.IncompleteRead(b"part")

    monkeypatch.setattr(bundle, "download", cut_off)
    token = tmp_path / "gh_token"
    token.write_text("secret")
    args = ["fetch", str(tmp_path / "d"), "--tag", "t", "--sha256", "0" * 64, "--token-file", str(token)]
    assert main(args) == 1
    assert capsys.readouterr().err.startswith("error:")

import io
import tarfile

import pytest

from shademap.bundle import BundleError, asset_api_url, main, pack, sha256, unpack


def live_dir(tmp_path):
    src = tmp_path / "live"
    src.mkdir()
    (src / "faces.parquet").write_bytes(b"faces")
    (src / "green.parquet").write_bytes(b"green")
    (src / "notes.txt").write_text("not part of the bundle")
    return src


def test_pack_then_unpack_gives_the_parquet_files(tmp_path):
    archive = tmp_path / "live-data.tar.gz"
    digest = pack(live_dir(tmp_path), archive)

    dest = tmp_path / "out"
    unpack(archive, digest, dest)

    assert sorted(p.name for p in dest.iterdir()) == ["faces.parquet", "green.parquet"]
    assert (dest / "faces.parquet").read_bytes() == b"faces"


def test_pack_is_reproducible(tmp_path):
    src = live_dir(tmp_path)
    assert pack(src, tmp_path / "a.tar.gz") == pack(src, tmp_path / "b.tar.gz")


def test_pack_refuses_a_folder_without_parquet(tmp_path):
    with pytest.raises(BundleError, match="no .parquet"):
        pack(tmp_path, tmp_path / "x.tar.gz")


def test_unpack_rejects_a_wrong_checksum(tmp_path):
    archive = tmp_path / "live-data.tar.gz"
    pack(live_dir(tmp_path), archive)
    with pytest.raises(BundleError, match="checksum"):
        unpack(archive, "0" * 64, tmp_path / "out")
    assert not (tmp_path / "out").exists()


def test_unpack_rejects_paths_outside_the_folder(tmp_path):
    archive = tmp_path / "evil.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        info = tarfile.TarInfo("../evil.parquet")
        info.size = 4
        tar.addfile(info, io.BytesIO(b"evil"))
    with pytest.raises(BundleError):
        unpack(archive, sha256(archive), tmp_path / "out")
    assert not (tmp_path / "evil.parquet").exists()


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

"""Pinned, idempotent, checksum-verified download of the AADR ``.anno`` file.

Reproducibility contract: we never track "latest". We pin a specific Dataverse
file id + SHA-256 in ``data/pinned/manifest.json`` and verify after download. A
re-run is a no-op if the local file already matches the pinned checksum
(idempotent). ``AADR_ANNO_PATH`` may point at a pre-downloaded file for fully
offline runs. We NEVER download the multi-GB genotype matrix.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
from pathlib import Path

import requests

from .paths import PINNED_MANIFEST, RAW_DIR, ensure_dirs


def load_manifest() -> dict:
    with open(PINNED_MANIFEST, encoding="utf-8") as fh:
        return json.load(fh)


def resolve_release(partition_key: str | None = None) -> dict:
    """Return the pinned release record (with its key) for a partition."""
    manifest = load_manifest()
    key = partition_key or manifest["default_partition"]
    if key not in manifest["releases"]:
        raise KeyError(
            f"Unknown AADR release partition '{key}'. Known: {list(manifest['releases'])}"
        )
    record = dict(manifest["releases"][key])
    record["key"] = key
    return record


def sha256_of(path: Path, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(chunk), b""):
            h.update(block)
    return h.hexdigest()


class ChecksumMismatch(RuntimeError):
    pass


def download_anno(release: dict, *, force: bool = False) -> Path:
    """Download (or reuse) the pinned ``.anno`` file and verify its SHA-256.

    Returns the local path. Idempotent: an existing file matching the pinned
    checksum is reused without re-downloading.
    """
    ensure_dirs()
    dest = RAW_DIR / release["filename"]
    expected = release["sha256"]

    # 0) explicit local override (offline / CI with a cached file)
    override = os.environ.get("AADR_ANNO_PATH")
    if override and Path(override).exists() and not dest.exists():
        shutil.copyfile(override, dest)

    # 1) idempotent reuse
    if dest.exists() and not force:
        actual = sha256_of(dest)
        if actual == expected:
            return dest
        # stale/corrupt local copy -> re-download
        dest.unlink()

    # 2) download from the pinned primary URL (follows Dataverse -> S3 redirect)
    url = release["primary_url"]
    with requests.get(url, stream=True, timeout=300, allow_redirects=True) as resp:
        resp.raise_for_status()
        tmp = dest.with_suffix(dest.suffix + ".part")
        with open(tmp, "wb") as fh:
            for chunk in resp.iter_content(chunk_size=1 << 20):
                if chunk:
                    fh.write(chunk)
        tmp.replace(dest)

    # 3) verify
    actual = sha256_of(dest)
    if actual != expected:
        raise ChecksumMismatch(
            f"SHA-256 mismatch for {dest.name}: expected {expected}, got {actual}. "
            "The pinned source may have changed — refusing to proceed (no silent drift)."
        )
    return dest

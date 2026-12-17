"""Fingerprints for immutable /sect/full asset URLs. Standard library only.

The GLB, live lighting, view table and vegetation exporters refresh the manifest as
they install their outputs. Run this file directly to refresh an existing checkout,
including one where Git LFS files are still pointers.
"""
import hashlib
import json
import re
from pathlib import Path


def fingerprint(path):
    data = path.read_bytes()
    if data.startswith(b"version https://git-lfs"):
        # CI and worktrees without LFS keep the original content hash in the pointer.
        oid = re.search(rb"^oid sha256:([0-9a-f]{64})\r?$", data, re.MULTILINE)
        if not oid:
            raise ValueError("invalid Git LFS pointer: %s" % path)
        return oid.group(1)[:16].decode("ascii")
    if path.suffix == ".json":
        data = data.replace(b"\r\n", b"\n")  # Git and the host keep LF.
    return hashlib.sha256(data).hexdigest()[:16]


def manifest_revs(man, folder):
    """Fingerprint the installed scene, including files made outside the GLB packer."""
    root = Path(folder)
    names = [man[k] for k in ("camera", "meta", "clouds", "flyer", "flyerPath", "detail", "water") if man.get(k)]
    names += man["global"] + (man.get("globalLow") or [])
    for c in man["chunks"]:
        names += c["files"] + (c.get("filesLow") or [])
    for pattern in ("live/index.json", "live/*.bin", "live/*/index.json", "live/*/*.webp", "veg/index.json", "veg/*.veg"):
        names.extend(sorted(path.relative_to(root).as_posix() for path in root.glob(pattern)))
    return {name: fingerprint(root / name) for name in dict.fromkeys(names)}


def refresh_revs(folder):
    """An export can precede the first pack. In that case the packer will write the revs."""
    path = Path(folder) / "manifest.json"
    if not path.is_file():
        return
    man = json.loads(path.read_text(encoding="utf-8"))
    rev = manifest_revs(man, folder)
    if man.get("rev") != rev:
        man["rev"] = rev
        tmp = path.with_suffix(".json.part")
        tmp.write_text(json.dumps(man, indent=1), encoding="utf-8")
        tmp.replace(path)


if __name__ == "__main__":
    refresh_revs(Path(__file__).resolve().parents[3] / "client/public/sect/full")

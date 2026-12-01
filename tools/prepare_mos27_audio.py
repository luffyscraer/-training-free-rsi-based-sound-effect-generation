"""Restore the existing blind-study audio for a Pages build; verify every byte."""
import hashlib
import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "mos27"
MANIFEST = json.loads((ROOT / "audio_manifest.json").read_text())


def restore(item):
    target = ROOT / "audio" / item["filename"]
    assert target.parent == ROOT / "audio"
    target.parent.mkdir(exist_ok=True)
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == item["sha256"]:
        return target.name
    for attempt in range(3):
        try:
            with urllib.request.urlopen(MANIFEST["source"] + item["filename"], timeout=120) as response:
                payload = response.read(item["bytes"] + 1)
            if len(payload) != item["bytes"] or hashlib.sha256(payload).hexdigest() != item["sha256"]:
                raise ValueError("Audio integrity check failed: " + target.name)
            temporary = target.with_suffix(target.suffix + ".part")
            temporary.write_bytes(payload)
            temporary.replace(target)
            return target.name
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


if __name__ == "__main__":
    with ThreadPoolExecutor(max_workers=4) as pool:
        names = list(pool.map(restore, MANIFEST["files"]))
    print(f"Verified {len(names)} blind-study audio files.")

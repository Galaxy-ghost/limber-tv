"""Download the files named in pins.json, in parallel ranges, and verify their SHA-256."""
import argparse
import concurrent.futures
import hashlib
import http.client
import json
import pathlib
import urllib.request

CHUNK = 2 << 20
HERE = pathlib.Path(__file__).resolve().parent


def pins() -> dict:
    return json.loads((HERE / "pins.json").read_text())


def _range(url: str, start: int, end: int, attempts: int) -> bytes:
    for attempt in range(1, attempts + 1):
        try:
            request = urllib.request.Request(url, headers={"Range": f"bytes={start}-{end}"})
            with urllib.request.urlopen(request, timeout=60) as response:
                data = response.read()
            if len(data) == end - start + 1:
                return data
        except (OSError, http.client.HTTPException):
            if attempt == attempts:
                raise
    raise OSError(f"short read from {url} at {start}")


def _sha256(path: pathlib.Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def fetch(name: str, cache: pathlib.Path, connections: int) -> pathlib.Path:
    """Return the verified local path of a pinned file, downloading it when absent."""
    pin = pins()[name]
    target = cache / "files" / name
    if target.exists():
        return target
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_name(target.name + ".part")
    # One byte per finished chunk, so an interrupted download resumes.
    ledger = target.with_name(target.name + ".done")
    # The registry mirror answers a range request with the whole file.
    chunk = CHUNK if pin["ranges"] else pin["bytes"]
    count = -(-pin["bytes"] // chunk)
    if not partial.exists() or not ledger.exists() or ledger.stat().st_size != count:
        with partial.open("wb") as file:
            file.truncate(pin["bytes"])
        ledger.write_bytes(bytes(count))
    done = ledger.read_bytes()

    def pull(index: int) -> None:
        start = index * chunk
        end = min(start + chunk, pin["bytes"]) - 1
        data = _range(pin["url"], start, end, 8)
        with partial.open("r+b") as file:
            file.seek(start)
            file.write(data)
        with ledger.open("r+b") as file:
            file.seek(index)
            file.write(b"\1")

    print(f"fetch {name} ({pin['bytes'] / 1e6:.0f} MB)", flush=True)
    with concurrent.futures.ThreadPoolExecutor(connections) as pool:
        list(pool.map(pull, [i for i in range(count) if not done[i]]))
    ledger.unlink()
    actual = _sha256(partial)
    if actual != pin["sha256"]:
        partial.unlink()
        raise SystemExit(f"{name}: SHA-256 is {actual}, expected {pin['sha256']}")
    partial.rename(target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("names", nargs="+", choices=sorted(pins()))
    parser.add_argument("--cache", type=pathlib.Path, default=pathlib.Path.home() / ".cache/limber-voice")
    parser.add_argument("--connections", type=int, default=8)
    arguments = parser.parse_args()
    for asset in arguments.names:
        print(fetch(asset, arguments.cache, arguments.connections))

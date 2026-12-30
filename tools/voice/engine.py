"""Run audio.cpp, the native TTS runtime, over a batch of lines."""
import json
import pathlib
import subprocess
import tarfile

from fetch import fetch

CONNECTIONS = 8


def install(build: str, cache: pathlib.Path) -> pathlib.Path:
    """Unpack a pinned audio.cpp build, such as `vulkan-amd64`, and return its directory."""
    target = cache / "engine" / f"audio.cpp-0.9.9-{build}"
    if (target / "app" / "model_specs").exists():
        return target / "app"
    for part in (f"{build}.lib", f"{build}.app", "model_specs"):
        with tarfile.open(fetch(f"audio.cpp-0.9.9-{part}.tar.gz", cache, CONNECTIONS)) as archive:
            archive.extractall(target, filter="data")
    return target / "app"


def synthesize(
    app: pathlib.Path,
    family: str,
    task: str,
    model: pathlib.Path,
    backend: str,
    device: str,
    threads: int,
    requests: list[dict],
    out: pathlib.Path,
) -> str:
    """Render each request to `<out>/<id>.wav` in one model session and return the engine's log."""
    out.mkdir(parents=True, exist_ok=True)
    batch = out / "requests.json"
    batch.write_text(json.dumps({"requests": requests}, ensure_ascii=False))
    command = [app / "audiocpp_cli", "--family", family, "--task", task, "--model", model]
    command += ["--backend", backend, "--device-name", device, "--threads", threads]
    command += ["--request-sequence", batch, "--out-dir", out, "--metrics"]
    result = subprocess.run(list(map(str, command)), cwd=app, capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(f"audio.cpp failed ({result.returncode}):\n{(result.stdout + result.stderr)[-3000:]}")
    return result.stdout

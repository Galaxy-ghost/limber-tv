"""Serve the companion's voice on this machine, laid out exactly as the Dockerfile lays it out.

Run `python3 tools/voice/companion/serve.py` (Python 3.12, x86-64 Linux; about 290 MB to download once), then
`curl localhost:8090/v1/audio/speech -d '{"model":"coach","input":"早上好呀"}' -H 'Content-Type: application/json' -o a.wav`.
"""
import os
import pathlib
import shutil
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import engine  # noqa: E402
from fetch import fetch  # noqa: E402

CACHE = pathlib.Path.home() / ".cache/limber-voice"
MODEL = "moss-tts-nano-100m-q8_0.gguf"

app = engine.install("cpu-amd64", CACHE)
voice = CACHE / "companion"
voice.mkdir(parents=True, exist_ok=True)
for name in ("server.json", "prompt.wav"):
    shutil.copyfile(HERE / name, voice / name)
(voice / MODEL).unlink(missing_ok=True)
(voice / MODEL).symlink_to(fetch(MODEL, CACHE, engine.CONNECTIONS))
os.chdir(app)
os.execv("./audiocpp_server", ["audiocpp_server", "--config", str(voice / "server.json"), "--no-ui"])

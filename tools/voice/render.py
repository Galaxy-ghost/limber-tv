#!/usr/bin/env -S uv run --script
# /// script
# requires-python = "==3.12.*"
# dependencies = [
#   "numpy==2.6.0",
#   "onnxruntime==1.32.0",
#   "praat-parselmouth==0.4.7",
#   "pykakasi==2.3.0",
#   "pypinyin==0.56.0",
#   "sherpa-onnx==2.0.4",
#   "speechmos==0.0.1.1",
# ]
# ///
"""Render the coach's lines to public/voice/<lang>/<clip-id>.mp3.

Run `uv run tools/voice/render.py tools/voice/lines.json` on a machine with ffmpeg and a Vulkan GPU
with 5 GB free. The first run downloads about 3.1 GB of pinned files to ~/.cache/limber-voice. The input is
`{ "<clip-id>": { "zh": "...", "en": "...", "ja": "..." } }`, and a clip may leave out a language. Where the ASR
writes the right sounds in other words, a line is `{ "say": "Tie chee", "heard": ["tai chi"] }`. Every line
is spoken in the voice of prompt.wav, transcribed back by an ASR, and rendered again with another seed until
the words match and the pitch is hers. rendered.json records what was accepted, so a second run renders only lines whose text or
voice changed and deletes clips that left the input. The exit status is 1 if any line never passed.
"""
import argparse
import dataclasses
import hashlib
import json
import pathlib
import re
import subprocess
import sys
import tempfile

import check
import engine
from fetch import fetch, pins

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
LANGUAGES = ("zh", "en", "ja")
MODEL = "qwen3-tts-12hz-1.7b-base-q8_0_v2.gguf"
# Only the timbre of prompt.wav is copied. Copying its rhythm too made English and Japanese drift in pitch.
VOICE = {"x_vector_only_mode": "true"}
LOUDNESS = -16.0  # LUFS
PEAK = 0.84  # -1.5 dBFS, headroom for the MP3 decoder's overshoot
LEAD, TAIL = 0.05, 0.12  # seconds kept around the voice
# Share of syllables, letters or kana the ASR may miss. It mishears a kana or a letter in clean speech.
ALLOWED_ERROR = {"zh": 0.0, "en": 0.05, "ja": 0.1}
PITCH = (140.0, 250.0)  # Hz, median. A take outside it no longer sounds like her, or is too high for older ears.


@dataclasses.dataclass(frozen=True)
class Line:
    say: str
    spellings: tuple[str, ...]  # what the ASR may write for it


def parse_clips(path: pathlib.Path) -> dict[str, Line]:
    """Return `{ "<lang>/<clip-id>": line }`, refusing anything that would make a bad file name."""
    lines = {}
    for clip, texts in json.loads(path.read_text()).items():
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", clip):
            raise SystemExit(f"clip id {clip!r} must be letters, digits, - or _")
        for language, entry in texts.items():
            text, heard = (entry, []) if isinstance(entry, str) else (entry["say"], entry["heard"])
            if language not in LANGUAGES:
                raise SystemExit(f"{clip}: unknown language {language!r}")
            if re.search(r"\d", text):
                raise SystemExit(f"{clip}: write the numbers in {language!r} as words, the ASR check needs them")
            if not check.units(text, language):
                raise SystemExit(f"{clip}: nothing to say in {language!r}")
            lines[f"{language}/{clip}"] = Line(text, (text, *heard))
    return lines


def voice_key() -> str:
    parts = [pins()[MODEL]["sha256"], json.dumps(VOICE)]
    return hashlib.sha256("\n".join(parts).encode() + (HERE / "prompt.wav").read_bytes()).hexdigest()


def line_key(text: str, voice: str) -> str:
    return hashlib.sha256(f"{voice}\n{text}".encode()).hexdigest()[:16]


def loudness(filters: str, source: pathlib.Path) -> float:
    command = ["ffmpeg", "-hide_banner", "-nostats", "-i", str(source)]
    command += ["-af", f"{filters},ebur128", "-f", "null", "-"]
    log = subprocess.run(command, check=True, capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])


def master(source: pathlib.Path, report: check.Report, target: pathlib.Path) -> None:
    """Trim, level and encode. 24 kHz keeps everything older ears can hear and suits 48 kbps."""
    start = max(0.0, report.lead - LEAD)
    end = report.seconds - max(0.0, report.tail - TAIL)
    trim = f"atrim={start:.3f}:{end:.3f},asetpts=PTS-STARTPTS,aresample=24000,aformat=channel_layouts=mono"
    gain = LOUDNESS - loudness(trim, source)
    level = f"{trim},volume={gain:.2f}dB,alimiter=limit={PEAK}:level=false,afade=d=0.01"
    command = ["ffmpeg", "-v", "error", "-y", "-i", str(source), "-af", level, "-c:a", "libmp3lame"]
    command += ["-b:a", "48k", "-map_metadata", "-1", "-id3v2_version", "0", str(target)]
    subprocess.run(command, check=True)


def requests(lines: dict[str, Line], seed: int) -> list[dict]:
    voice = {"voice_ref": str(HERE / "prompt.wav"), "options": VOICE}
    return [
        voice | {"id": name.replace("/", "_"), "text": line.say, "language": name[:2], "seed": seed}
        for name, line in lines.items()
    ]


def write_ledger(path: pathlib.Path, ledger: dict) -> None:
    path.write_text(json.dumps(dict(sorted(ledger.items())), ensure_ascii=False, indent=2) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("clips", type=pathlib.Path)
    parser.add_argument("--out", type=pathlib.Path, default=ROOT / "public/voice")
    parser.add_argument("--ledger", type=pathlib.Path, default=HERE / "rendered.json")
    parser.add_argument("--cache", type=pathlib.Path, default=pathlib.Path.home() / ".cache/limber-voice")
    parser.add_argument("--device", default="NVIDIA", help="part of the Vulkan device's name")
    parser.add_argument("--attempts", type=int, default=6)
    options = parser.parse_args()

    lines = parse_clips(options.clips)
    voice = voice_key()
    ledger = json.loads(options.ledger.read_text()) if options.ledger.exists() else {}

    for name in [name for name in ledger if name not in lines]:
        (options.out / f"{name}.mp3").unlink(missing_ok=True)
        del ledger[name]
    write_ledger(options.ledger, ledger)

    waiting = {
        name: line
        for name, line in lines.items()
        if ledger.get(name, {}).get("key") != line_key(line.say, voice) or not (options.out / f"{name}.mp3").exists()
    }
    print(f"{len(lines) - len(waiting)} up to date, {len(waiting)} to render")
    if not waiting:
        return 0

    app = engine.install("vulkan-amd64", options.cache)
    model = fetch(MODEL, options.cache, engine.CONNECTIONS)
    asr = [fetch(f"sense-voice.{part}", options.cache, engine.CONNECTIONS) for part in ("int8.onnx", "tokens.txt")]
    checker = check.Checker(*asr)
    for seed in range(1, options.attempts + 1):
        with tempfile.TemporaryDirectory(prefix="limber-voice-") as scratch:
            takes = pathlib.Path(scratch)
            batch = requests(waiting, seed)
            engine.synthesize(app, "qwen3_tts", "clon", model, "vulkan", options.device, 4, batch, takes)
            for name, line in list(waiting.items()):
                language = name[:2]
                take = takes / f"{name.replace('/', '_')}.wav"
                clip = takes / "clip.mp3"
                master(take, checker.report(take, line.spellings, language), clip)
                report = checker.report(clip, line.spellings, language)
                if report.error > ALLOWED_ERROR[language] or not PITCH[0] <= report.f0 <= PITCH[1]:
                    print(f"  {name} seed {seed}: heard {report.heard!r} at {report.f0:.0f} Hz")
                    continue
                target = options.out / f"{name}.mp3"
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(clip.read_bytes())
                ledger[name] = {"key": line_key(line.say, voice), "text": line.say, "seed": seed}
                write_ledger(options.ledger, ledger)
                del waiting[name]
        if not waiting:
            break
    for name, line in waiting.items():
        print(f"FAILED {name}: {line.say}")
    return 1 if waiting else 0


if __name__ == "__main__":
    sys.exit(main())

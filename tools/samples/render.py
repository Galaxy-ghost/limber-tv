# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2"]
# ///
"""Renders the band's instruments to public/samples/*.mp3 and writes the map of notes to src/audio/samples.ts.

Every note comes from FluidR3_GM.sf2 (Frank Wen, MIT licence, notice kept in public/samples/LICENSE.txt), played by
/usr/bin/fluidsynth and encoded with ffmpeg. One mono file holds one instrument: a two millisecond marker pulse,
then the notes with silence between them. The band finds the pulse to cancel the encoder delay, which differs between
browsers. Sustained notes carry a seamless loop. The soundfont is not in the repository. Get it from
http://deb.debian.org/debian/pool/main/f/fluid-soundfont/fluid-soundfont_3.1.orig.tar.gz and run
`uv run tools/samples/render.py /path/to/FluidR3_GM.sf2`.
"""

import json
import struct
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
RATE = 44100
SLOT = 6.0
MARKER = 0.002
FIRST_NOTE = 0.15
GAP = 0.08
LOOP_TAIL = 0.08


@dataclass(frozen=True)
class Note:
    """`name` is the pitch the band asks for, `key` the one the soundfont plays. `bend` retunes the recording in semitones."""

    name: int
    key: int
    bank: int
    program: int
    seconds: float
    bend: float = 0.0
    lowpass: float = 0.0


@dataclass(frozen=True)
class Instrument:
    id: str
    looped: bool
    notes: tuple[Note, ...]


def scale(program: int, seconds: float, keys: list[int], bank: int = 0) -> tuple[Note, ...]:
    return tuple(Note(key, key, bank, program, seconds) for key in keys)


INSTRUMENTS = (
    Instrument("flute", True, scale(73, 1.5, [62, 67, 72, 77, 82, 87])),
    Instrument("suona", True, scale(111, 1.2, [62, 67, 72, 77, 82, 87])),
    Instrument("erhu", True, scale(110, 1.6, [55, 60, 65, 70, 75, 80])),
    Instrument("accordion", True, scale(23, 1.2, [55, 61, 67, 73, 79, 85])),
    Instrument("pad", True, scale(48, 2.6, [48, 55, 62, 69])),
    Instrument("zheng", False, scale(107, 2.6, [45, 51, 57, 63, 69, 75, 81, 87])),
    Instrument("yangqin", False, scale(15, 1.8, [55, 61, 67, 73, 79, 85])),
    Instrument("bass", False, scale(32, 1.5, [33, 38, 43, 48, 53])),
    # Percussion: `name` is the index of the sound in HITS of src/audio/score.ts.
    Instrument(
        "drums",
        False,
        (
            Note(0, 36, 128, 0, 0.35),
            Note(1, 38, 128, 0, 0.3, 0, 5000),
            Note(2, 42, 128, 0, 0.12),
            Note(3, 39, 128, 0, 0.3, 0, 6000),
            Note(4, 45, 0, 116, 1.0),
            Note(5, 60, 0, 116, 0.45, 3),
            Note(6, 76, 128, 0, 0.18, -2),
            Note(7, 77, 128, 0, 0.2, -4),
            Note(8, 52, 128, 0, 0.45, -3, 7000),
            Note(9, 49, 128, 48, 3.0, -15, 2600),
            Note(10, 52, 128, 0, 0.9, -9, 4500),
        ),
    ),
)


def variable_length(value: int) -> bytes:
    out = [value & 0x7F]
    while value := value >> 7:
        out.insert(0, value & 0x7F | 0x80)
    return bytes(out)


def midi_file(notes: list[Note]) -> bytes:
    """One note per slot. 1000 ticks last one second."""
    track = bytearray(b"\x00\xff\x51\x03" + (1_000_000).to_bytes(3, "big"))
    for index, note in enumerate(notes):
        channel = 9 if note.bank == 128 else 0
        track += b"\x00" + bytes([0xC0 | channel, note.program])
        track += b"\x00" + bytes([0x90 | channel, note.key, 100])
        held = int((note.seconds + 1.0) * 1000)
        track += variable_length(held) + bytes([0x80 | channel, note.key, 0])
        track += variable_length(int(SLOT * 1000) - held) + b"\xff\x01\x00"
    track += b"\x00\xff\x2f\x00"
    return (
        b"MThd" + struct.pack(">IHHH", 6, 0, 1, 1000) + b"MTrk" + struct.pack(">I", len(track)) + bytes(track)
    )


def play(soundfont: Path, notes: list[Note], reverb: bool, work: Path) -> np.ndarray:
    midi, raw = work / "notes.mid", work / "notes.raw"
    midi.write_bytes(midi_file(notes))
    room = ["-R", "1", "-o", "synth.reverb.room-size=0.45", "-o", "synth.reverb.level=0.35"] if reverb else ["-R", "0"]
    subprocess.run(
        ["/usr/bin/fluidsynth", "-ni", "-q", "-C", "0", *room, "-g", "0.6", "-r", str(RATE)]
        + ["-T", "raw", "-O", "s16", "-F", str(raw), str(soundfont), str(midi)],
        check=True,
        stderr=subprocess.DEVNULL,
    )
    return np.fromfile(raw, dtype="<i2").reshape(-1, 2).mean(axis=1) / 32768


def retune(sound: np.ndarray, semitones: float) -> np.ndarray:
    step = 2 ** (semitones / 12)
    return np.interp(np.arange(0, len(sound) - 1, step), np.arange(len(sound)), sound)


def soften(sound: np.ndarray, cutoff: float) -> np.ndarray:
    spectrum = np.fft.rfft(sound)
    frequency = np.fft.rfftfreq(len(sound), 1 / RATE)
    return np.fft.irfft(spectrum / (1 + (frequency / cutoff) ** 4), len(sound))


def trim_start(sound: np.ndarray, lead: float) -> np.ndarray:
    """Starts where the note is already heard, so a slow attack does not arrive late."""
    loud = np.abs(sound) > 0.2 * np.abs(sound[: RATE // 2]).max()
    start = max(0, int(np.argmax(loud)) - int(lead * RATE))
    return sound[start:]


def fade(sound: np.ndarray, start: float, end: float) -> np.ndarray:
    out = sound.copy()
    head, tail = int(start * RATE), int(end * RATE)
    out[:head] *= np.linspace(0, 1, head)
    out[-tail:] *= np.linspace(1, 0, tail) ** 2
    return out


def loop(sound: np.ndarray, seconds: float) -> tuple[np.ndarray, float, float]:
    """Finds the best matching end for a loop, blends it into the start and repeats a little past the end."""
    first = int(min(0.45, seconds * 0.35) * RATE)
    blend = int(0.12 * RATE)
    window = sound[first - blend : first]
    earliest, latest = first + int((seconds * 0.6 - 0.1) * RATE), int(seconds * RATE)
    ends = np.arange(earliest, latest)
    windows = np.lib.stride_tricks.sliding_window_view(sound, blend)[earliest - blend : latest - blend]
    score = windows @ window / np.sqrt((windows**2).sum(axis=1) * (window**2).sum() + 1e-12)
    last = int(ends[np.argmax(score)])
    ramp = np.linspace(0, 1, blend)
    out = sound[:last].copy()
    out[last - blend :] = out[last - blend :] * (1 - ramp) + window * ramp
    tail = sound[first : first + int(LOOP_TAIL * RATE)]
    return np.concatenate([out, tail]), first / RATE, last / RATE


def record(instrument: Instrument, soundfont: Path, work: Path) -> tuple[np.ndarray, list[dict[str, float]]]:
    notes = list(instrument.notes)
    tape = play(soundfont, notes, not instrument.looped, work)
    takes = []
    for index, note in enumerate(notes):
        take = tape[int(index * SLOT * RATE) : int((index + 1) * SLOT * RATE)]
        take = trim_start(retune(take, note.bend), 0.004 if instrument.looped else 0.001)
        if note.lowpass:
            take = soften(take, note.lowpass)
        if instrument.looped:
            take, loop_start, loop_end = loop(fade(take, 0.004, 0.01), note.seconds)
        else:
            take, loop_start, loop_end = fade(take[: int(note.seconds * RATE)], 0.001, note.seconds * 0.35), 0, 0
        loudness = np.sqrt((take[: int(0.4 * RATE)] ** 2).mean())
        takes.append((note, take / loudness, loop_start, loop_end))

    ceiling = max(np.abs(take).max() for _, take, _, _ in takes)
    pulse = np.zeros(int(FIRST_NOTE * RATE))
    pulse[: int(MARKER * RATE)] = 0.9
    tape, rows = [pulse], []
    at = FIRST_NOTE
    for note, take, loop_start, loop_end in takes:
        level = 0.85 / (np.abs(take).max() if instrument.id == "drums" else ceiling)
        silence = np.zeros(int(GAP * RATE))
        tape += [take * level, silence]
        row = {"note": note.name, "at": round(at, 4), "length": round(len(take) / RATE, 4)}
        if instrument.looped:
            row |= {"loopStart": round(at + loop_start, 5), "loopEnd": round(at + loop_end, 5)}
        rows.append(row)
        at += (len(take) + len(silence)) / RATE
    return np.concatenate(tape), rows


def main() -> None:
    soundfont = Path(sys.argv[1]).resolve()
    target = ROOT / "public/samples"
    target.mkdir(parents=True, exist_ok=True)
    table = {}
    with tempfile.TemporaryDirectory() as folder:
        for instrument in INSTRUMENTS:
            tape, table[instrument.id] = record(instrument, soundfont, Path(folder))
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-f", "f64le", "-ar", str(RATE), "-ac", "1", "-i", "-"]
                + ["-ar", "32000", "-c:a", "libmp3lame", "-b:a", "48k", "-map_metadata", "-1", str(target / f"{instrument.id}.mp3")],
                input=tape.astype("<f8").tobytes(),
                check=True,
            )
    module = ROOT / "src/audio/samples.ts"
    module.write_text(
        "/** Written by tools/samples/render.py. Times are seconds after the marker pulse of the file. */\n"
        "export interface Sample {\n  note: number\n  at: number\n  length: number\n"
        "  loopStart?: number\n  loopEnd?: number\n}\n\n"
        f"export const SAMPLES = {json.dumps(table)} as const satisfies Record<string, readonly Sample[]>\n\n"
        "export type InstrumentId = keyof typeof SAMPLES\n"
    )
    subprocess.run(["npx", "biome", "format", "--write", str(module)], cwd=ROOT, check=True)


main()

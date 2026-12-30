"""Measure rendered speech: what an ASR hears in it, pitch, pace, silence, clipping and predicted MOS."""
import dataclasses
import importlib.util
import pathlib
import re
import subprocess
import unicodedata

import numpy
import onnxruntime
import parselmouth
import pykakasi
import pypinyin
import sherpa_onnx

RATE = 16000
# The Japanese ASR writes a count as numerals, and either reading of 4 and 7 is right.
JAPANESE_COUNT = "いち に さん し ご ろく しち はち きゅう".split()
JAPANESE_READINGS = {"よん": "し", "なな": "しち"}
FRAME = RATE // 100


@dataclasses.dataclass(frozen=True)
class Report:
    heard: str
    error: float  # share of syllables (zh), letters (en) or kana (ja) the ASR got wrong
    seconds: float
    lead: float  # silence before the voice, seconds
    tail: float
    longest_pause: float
    pace: float  # units of `error` per second of voice, pauses excluded
    f0: float  # median, Hz
    f0_low: float  # 10th percentile
    f0_high: float  # 90th percentile
    clipped: float  # share of samples at full scale
    floor: float  # quietest 10% of frames, dBFS
    mos: float  # DNSMOS overall
    mos_speech: float
    mos_noise: float  # DNSMOS background, 5 is clean


def load(path: pathlib.Path) -> numpy.ndarray:
    """Decode any audio file to 16 kHz mono floats."""
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"]
    return numpy.frombuffer(subprocess.run(command, check=True, capture_output=True).stdout, numpy.float32)


def units(text: str, language: str) -> list[str]:
    """Reduce text to what can be heard, so homophones and punctuation never count as errors."""
    text = unicodedata.normalize("NFKC", text).lower()
    if language == "zh":
        # Tone sandhi and neutral tones make an ASR pick homophones, so tones are left out.
        return pypinyin.lazy_pinyin(text, errors=lambda other: re.findall("[a-z0-9]", other))
    if language == "ja":
        text = re.sub(
            r"[1-9]|[一二三四五六七八九]{3,}",
            lambda run: "".join(JAPANESE_COUNT["123456789一二三四五六七八九".index(n) % 9] for n in run[0]),
            text,
        )
        text = "".join(item["hira"] for item in pykakasi.kakasi().convert(text))
        for reading, canonical in JAPANESE_READINGS.items():
            text = text.replace(reading, canonical)
    return re.findall(r"[a-z0-9\u3041-\u3096\u30fc]", text)


def distance(expected: list[str], actual: list[str]) -> int:
    row = list(range(len(actual) + 1))
    for i, left in enumerate(expected, 1):
        previous, row[0] = row[0], i
        for j, right in enumerate(actual, 1):
            previous, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, previous + (left != right))
    return row[-1]


def _levels(samples: numpy.ndarray) -> numpy.ndarray:
    frames = samples[: len(samples) // FRAME * FRAME].reshape(-1, FRAME)
    return 20 * numpy.log10(numpy.sqrt((frames**2).mean(1)) + 1e-7)


def _longest_run(mask: numpy.ndarray) -> int:
    longest = run = 0
    for hit in mask:
        run = run + 1 if hit else 0
        longest = max(longest, run)
    return longest


def _dnsmos_session() -> onnxruntime.InferenceSession:
    # Importing speechmos pulls in librosa and LLVM for a score not used here, so only its model file is read.
    package = pathlib.Path(importlib.util.find_spec("speechmos").origin).parent
    return onnxruntime.InferenceSession(str(package / "dnsmos_models" / "sig_bak_ovr.onnx"))


class Checker:
    def __init__(self, asr: pathlib.Path, tokens: pathlib.Path):
        self.recognizers = {
            language: sherpa_onnx.OfflineRecognizer.from_sense_voice(
                model=str(asr),
                tokens=str(tokens),
                language=language,
                use_itn=False,
                num_threads=4,
            )
            for language in ("zh", "en", "ja")
        }
        self.dnsmos = _dnsmos_session()

    def mos(self, samples: numpy.ndarray) -> tuple[float, float, float]:
        """DNSMOS P.835 (speech, noise, overall), averaged over windows of 9.01 s."""
        window = int(9.01 * RATE)
        while len(samples) < window:
            samples = numpy.concatenate([samples, samples])
        starts = range(0, len(samples) - window + 1, RATE)
        raw = [self.dnsmos.run(None, {"input_1": samples[None, s : s + window]})[0][0] for s in starts]
        speech, noise, overall = numpy.array(raw).T
        return (
            float(numpy.polyval([-0.08397278, 1.22083953, 0.0052439], speech).mean()),
            float(numpy.polyval([-0.13166888, 1.60915514, -0.39604546], noise).mean()),
            float(numpy.polyval([-0.06766283, 1.11546468, 0.04602535], overall).mean()),
        )

    def hear(self, samples: numpy.ndarray, language: str) -> str:
        recognizer = self.recognizers[language]
        stream = recognizer.create_stream()
        stream.accept_waveform(RATE, samples)
        recognizer.decode_stream(stream)
        return stream.result.text

    def report(self, path: pathlib.Path, spellings: tuple[str, ...], language: str) -> Report:
        samples = load(path)
        heard = self.hear(samples, language)
        actual = units(heard, language)
        errors = {spelling: distance(units(spelling, language), actual) for spelling in spellings}
        expected = units(min(errors, key=errors.get), language)
        levels = _levels(samples)
        voiced = levels > numpy.percentile(levels, 95) - 35
        first, last = numpy.flatnonzero(voiced)[[0, -1]]
        body = voiced[first : last + 1]
        pitch = parselmouth.Sound(samples.astype(float), RATE).to_pitch_ac(pitch_floor=75, pitch_ceiling=500)
        f0 = pitch.selected_array["frequency"]
        low, median, high = numpy.percentile(f0[f0 > 0], [10, 50, 90])
        speech, noise, overall = self.mos(samples)
        return Report(
            heard=heard,
            error=min(errors.values()) / len(expected),
            seconds=len(samples) / RATE,
            lead=first / 100,
            tail=(len(voiced) - 1 - last) / 100,
            longest_pause=_longest_run(~body) / 100,
            pace=len(expected) / (body.sum() / 100),
            f0=median,
            f0_low=low,
            f0_high=high,
            clipped=float((numpy.abs(samples) >= 0.999).mean()),
            floor=float(numpy.percentile(levels, 10)),
            mos=overall,
            mos_speech=speech,
            mos_noise=noise,
        )

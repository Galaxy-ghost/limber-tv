"""Cuts "Limber Cut", the display face, out of Noto Sans CJK Black.

    python3 -m venv /tmp/cut && /tmp/cut/bin/pip install fonttools brotli
    /tmp/cut/bin/python tools/font/cut.py [path/to/NotoSansCJK-Black.ttc]

Every curve becomes a few straight scissor cuts. Run it again whenever the copy in src/i18n changes.
"Source" and "Noto" are the names of others, so the result carries its own.
"""

import math
import pathlib
import re
import sys

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.basePen import BasePen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTCollection

ROOT = pathlib.Path(__file__).resolve().parents[2]
SOURCE = "/usr/share/fonts/noto-cjk/NotoSansCJK-Black.ttc"
CHORD = 150
LICENCE = "SIL Open Font License 1.1, https://openfontlicense.org"

LATIN = {chr(i) for i in range(32, 127)} | set("·–—‘’“”…×−")
KANA = {chr(i) for i in (*range(0x3041, 0x3097), *range(0x309B, 0x30FF))} | set("、。「」『』！？〜")
MARKS = set("，。、！？：；（）《》「」『』～　")


def common_chinese():
    """The 3755 characters of GB 2312 level 1, in place of the 3500 of the school list."""
    codes = (bytes((row, cell)) for row in range(0xB0, 0xD8) for cell in range(0xA1, 0xFF))
    return {code.decode("gb2312", "ignore") for code in codes} - {""}


# family file, face in the collection, copy files, characters beyond the copy
FACES = [
    ("sc", "Noto Sans CJK SC", re.compile(r"^(?!zh-hant|ja)"), LATIN | MARKS | common_chinese()),
    ("tc", "Noto Sans CJK TC", re.compile(r"^zh-hant"), LATIN | MARKS),
    ("ja", "Noto Sans CJK JP", re.compile(r"^ja"), LATIN | MARKS | KANA),
]


class Scissors(BasePen):
    """Replaces every curve by chords, so round strokes become facets."""

    def __init__(self, glyphs, out):
        super().__init__(glyphs)
        self.out = out

    def _moveTo(self, p):
        self.out.moveTo((round(p[0]), round(p[1])))

    def _lineTo(self, p):
        self.out.lineTo((round(p[0]), round(p[1])))

    def _closePath(self):
        self.out.closePath()

    def _curveToOne(self, b, c, d):
        a = self._getCurrentPoint()
        length = math.dist(a, b) + math.dist(b, c) + math.dist(c, d)
        n = max(1, round(length / CHORD))
        for i in range(1, n + 1):
            t = i / n
            u = 1 - t
            self._lineTo(
                [u**3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t**3 * d[k] for k in (0, 1)]
            )


def copy_characters(names):
    files = [f for f in (ROOT / "src/i18n").glob("*.ts") if names.match(f.name)]
    return {c for f in files for c in f.read_text() if ord(c) > 0x7F}


def cut(source, characters, target):
    cmap, glyphs = source.getBestCmap(), source.getGlyphSet()
    missing = sorted(c for c in characters if ord(c) not in cmap)
    if missing:
        print("no glyph for", " ".join(missing))
    codes = {ord(c): cmap[ord(c)] for c in characters if ord(c) in cmap}
    names = [".notdef", *sorted(set(codes.values()))]
    drawn, metrics = {}, {}
    for name in names:
        pen = TTGlyphPen(None)
        glyphs[name].draw(Scissors(glyphs, pen))
        drawn[name] = pen.glyph()
        drawn[name].recalcBounds(None)
        metrics[name] = (glyphs[name].width, getattr(drawn[name], "xMin", 0))
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(names)
    builder.setupCharacterMap(codes)
    builder.setupGlyf(drawn)
    builder.setupHorizontalMetrics(metrics)
    builder.setupHorizontalHeader(ascent=880, descent=-120)
    builder.setupNameTable(
        {
            "copyright": source["name"].getDebugName(0),
            "familyName": "Limber Cut",
            "styleName": "Heavy",
            "licenseDescription": LICENCE,
        }
    )
    builder.setupOS2(sTypoAscender=880, sTypoDescender=-120, usWinAscent=880, usWinDescent=120, usWeightClass=900)
    builder.setupPost(keepGlyphNames=False)
    builder.font.flavor = "woff2"
    builder.save(target)
    print(f"{target.relative_to(ROOT)}  {len(codes)} characters  {target.stat().st_size / 1024:.0f} KB")


collection = TTCollection(sys.argv[1] if len(sys.argv) > 1 else SOURCE)
by_name = {font["name"].getDebugName(1).removesuffix(" Black"): font for font in collection.fonts}
for suffix, face, names, characters in FACES:
    target = ROOT / "public/fonts" / f"limber-cut-{suffix}.woff2"
    cut(by_name[face], characters | copy_characters(names), target)

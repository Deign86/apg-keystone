#!/usr/bin/env python3
"""Makes Keystone Figures: Poppins' own digits, each set on one width, so amounts line up under each other.

Poppins (shared/fonts, SIL Open Font License 1.1, no Reserved Font Name) has no tabular figures: its 1 is about half as
wide as its 0, so `font-variant-numeric: tabular-nums` does nothing and a column of amounts never lined up. Keystone
Figures is a modified version of Poppins, under the same licence (shared/fonts/OFL-Poppins.txt): each weight's ten
digits, unchanged, centred on one width a little under its widest's, and nothing else. Everything but the digits still comes from
Poppins.

    python scripts/build-figures-font.py      (needs fontTools: pip install fonttools)

Writes shared/fonts/KeystoneFigures-<Weight>.ttf; then `npm run sync` copies them into the design system.
"""

from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parent.parent / "shared" / "fonts"
WEIGHTS = ["Regular", "Medium", "SemiBold", "Bold"]
DIGITS = [ord(d) for d in "0123456789"]
# A share of the widest digit's own width: a little tighter, so the space either side of a 1 does not split "11" in two.
FIT = 0.92


def build(weight):
    font = TTFont(FONTS / f"Poppins-{weight}.ttf")

    options = Options()
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.layout_features = []
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=DIGITS)
    subsetter.subset(font)

    cmap = font.getBestCmap()
    digits = [cmap[d] for d in DIGITS]
    width = round(max(font["hmtx"][g][0] for g in digits) * FIT)

    for name in digits:
        advance, lsb = font["hmtx"][name]
        shift = round((width - advance) / 2)
        glyph = font["glyf"][name]
        glyph.coordinates.translate((shift, 0))
        glyph.recalcBounds(font["glyf"])
        font["hmtx"][name] = (width, lsb + shift)

    family = "Keystone Figures"

    for record in font["name"].names:
        if record.nameID in (1, 16):
            record.string = family
        elif record.nameID == 4:
            record.string = f"{family} {weight}"
        elif record.nameID == 6:
            record.string = f"KeystoneFigures-{weight}"
        elif record.nameID == 3:
            record.string = f"Keystone Figures {weight}; derived from Poppins"

    out = FONTS / f"KeystoneFigures-{weight}.ttf"
    font.save(out)
    print(out.name, out.stat().st_size, "bytes", "digit width", width)


for w in WEIGHTS:
    build(w)

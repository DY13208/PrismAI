"""Generate the 棱镜 brand assets: the mark traced from the supplied bitmap, and the wordmark as outlines.

Usage: python scripts/brand.py   (needs fonttools and Noto Sans SC Bold, OFL licensed)
"""
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'apps/core-app/public/assets'
FONT = 'C:/Windows/Fonts/Noto Sans SC Bold (TrueType).otf'
INK, PAPER = '#0a0a0a', '#fafafa'

# Coordinates are the source bitmap's own 1024 grid.
MARK = (
    'M470 235H555L673 442L565 572L527 547L507 403H375z'
    'M496 416V544Q496 547 493 549L407 610L485 753H293Q286 753 282 747L235 665Q231 657 235 649L345 456z'
    'M695 482L575 578L637 628L633 633L528 577Q515 571 502 577L424 613L534 753H731Q738 753 742 747'
    'L790 665Q794 657 790 649z'
)
BOX = (212.5, 194, 600)  # x, y, side: the mark centred in a square


def mark_svg(style: str) -> str:
    x, y, side = BOX
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {side} {side}">{style}<path class="i" d="{MARK}"/></svg>\n'


def wordmark(text: str, left: float, height: float, middle: float) -> tuple[str, float]:
    font = TTFont(FONT)
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    names = [cmap[ord(c)] for c in text]
    bounds = BoundsPen(glyphs)
    glyphs[names[0]].draw(bounds)
    _, low, _, high = bounds.bounds
    scale = height / (high - low)
    baseline = middle + (high + low) / 2 * scale
    out, x = [], left
    for name in names:
        pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, baseline)))
        out.append(pen.getCommands())
        x += glyphs[name].width * scale
    return ''.join(out), x


def logo_svg(color: str) -> str:
    x, y, side = BOX
    text, right = wordmark('棱镜', 40, 20, 16)
    k = 32 / side
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {right:.1f} 32" fill="{color}">'
        f'<path transform="scale({k:.6f}) translate({-x} {-y})" d="{MARK}"/><path d="{text}"/></svg>\n'
    )


def fill(color: str) -> str:
    return f'<style>.i{{fill:{color}}}</style>'


files = {
    'prism-logo.svg': logo_svg(INK),
    'prism-logo-dark.svg': logo_svg(PAPER),
    'prism-mark.svg': mark_svg(fill(INK)),
    'prism-mark-dark.svg': mark_svg(fill(PAPER)),
    # The tab icon follows the browser's own light or dark tab bar.
    'favicon.svg': mark_svg(
        f'<style>.i{{fill:{INK}}}@media(prefers-color-scheme:dark){{.i{{fill:{PAPER}}}}}</style>'
    ),
}
for name, body in files.items():
    (ASSETS / name).write_text(body, encoding='utf-8', newline='\n')
    print(name, len(body))

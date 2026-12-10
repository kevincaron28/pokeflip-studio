"""Builds every Cardstead app icon from the painted source (assets/store/icon-source.png).

The source is the holo card with a maple leaf that Kevin picked on 10 Dec 2026 from three ChatGPT options
(original art: no Pokemon or Nintendo art or logos). Writes the Play 512 icon, the Android launcher icons
(legacy square and round, and the adaptive foreground, whose margin shows the ic_launcher_background color),
and the website icons (PWA, maskable, apple-touch, favicon.ico, icon.svg).

    python tools/build-app-icons.py      (needs Pillow)
"""
import base64, io, pathlib
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = Image.open(ROOT / "assets/store/icon-source.png").convert("RGB")
RES = ROOT / "mobile/android/app/src/main/res"
EDGE = "#01113C"  # the painting's navy edge, also ic_launcher_background


def sized(n):
    return SRC.resize((n, n), Image.LANCZOS)


def masked(n, shape):
    im = sized(n).convert("RGBA")
    m = Image.new("L", (n * 4, n * 4), 0)
    d = ImageDraw.Draw(m)
    if shape == "round":
        d.ellipse((0, 0, n * 4 - 1, n * 4 - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), radius=n * 4 * 0.18, fill=255)
    im.putalpha(m.resize((n, n), Image.LANCZOS))
    return im


def foreground(n):
    # The adaptive layer is 108 dp and launchers show the middle 72 dp; the painting takes 66 % of the layer
    # so the whole card shows inside a round mask; its navy edge matches the background color, so no seam shows.
    layer = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    inner = round(n * 0.66)
    layer.paste(sized(inner), ((n - inner) // 2, (n - inner) // 2))
    return layer


SRC.resize((512, 512), Image.LANCZOS).save(ROOT / "assets/store/play-icon-512.png", optimize=True)
for name, legacy in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    folder = RES / f"mipmap-{name}"
    masked(legacy, "square").save(folder / "ic_launcher.png", optimize=True)
    masked(legacy, "round").save(folder / "ic_launcher_round.png", optimize=True)
    foreground(legacy * 108 // 48).save(folder / "ic_launcher_foreground.png", optimize=True)
(RES / "values/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">'
    + EDGE + "</color>\n</resources>\n")

sized(512).save(ROOT / "icon-512.png", optimize=True)
sized(192).save(ROOT / "icon-192.png", optimize=True)
sized(180).save(ROOT / "apple-touch-icon.png", optimize=True)
maskable = Image.new("RGB", (512, 512), EDGE)  # maskable safe zone is the middle 80 %
maskable.paste(sized(440), (36, 36))
maskable.save(ROOT / "icon-maskable-512.png", optimize=True)
sized(48).save(ROOT / "favicon.ico", sizes=[(48, 48), (32, 32), (16, 16)])
buf = io.BytesIO()
sized(96).save(buf, "PNG", optimize=True)
(ROOT / "icon.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><image width="96" height="96" href="data:image/png;base64,'
    + base64.b64encode(buf.getvalue()).decode() + '"/></svg>\n')
print("wrote the Cardstead icons")

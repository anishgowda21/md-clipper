"""Generate MD Clipper extension icons.

Usage (from the tools folder):
    pip install pillow
    python make_icons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

SIZES = [16, 32, 48, 128]
CANVAS = 1024  # draw large, then downscale for smooth edges
BG = (79, 70, 229, 255)  # indigo
FG = (255, 255, 255, 255)

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "icons"


def draw_master() -> Image.Image:
    img = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Rounded square background
    pad = 32
    d.rounded_rectangle((pad, pad, CANVAS - pad, CANVAS - pad), radius=220, fill=BG)

    # "M"
    stroke = 100
    m_pts = [(200, 710), (200, 320), (380, 530), (560, 320), (560, 710)]
    d.line(m_pts, fill=FG, width=stroke, joint="curve")
    # Round the line ends
    r = stroke // 2
    for x, y in (m_pts[0], m_pts[-1]):
        d.ellipse((x - r, y - r, x + r, y + r), fill=FG)

    # Down arrow
    cx = 780
    d.rectangle((cx - 48, 300, cx + 48, 560), fill=FG)
    d.polygon([(cx - 150, 520), (cx + 150, 520), (cx, 720)], fill=FG)

    return img


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    master = draw_master()
    for size in SIZES:
        icon = master.resize((size, size), Image.LANCZOS)
        path = OUT_DIR / f"icon{size}.png"
        icon.save(path)
        print(f"wrote {path}")


if __name__ == "__main__":
    main()

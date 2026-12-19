"""生成「字句」应用图标（Pillow）

运行：
    python tools/make_icons.py

设计：暖纸底色 + 朱砂印章「字」，与界面里的品牌印章一致。
"""
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "icons"

BG = "#f5f0e6"
SEAL = "#b23a2a"
PAPER = "#fbf6ec"

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\simsun.ttc",
    r"C:\Windows\Fonts\simkai.ttf",
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
    "/System/Library/Fonts/Supplemental/Songti.ttc",
]


def find_font(size: int) -> ImageFont.FreeTypeFont:
    for candidate in FONT_CANDIDATES:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    raise SystemExit("找不到中文字体，请修改 FONT_CANDIDATES")


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def make_icon(size: int, seal_ratio: float = 0.56, transparent_bg: bool = False) -> Image.Image:
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    if not transparent_bg:
        draw.rectangle((0, 0, s, s), fill=BG)

    seal_size = int(s * seal_ratio)
    left = (s - seal_size) // 2
    top = (s - seal_size) // 2
    radius = max(2, int(seal_size * 0.10))
    draw.rounded_rectangle(
        (left, top, left + seal_size, top + seal_size),
        radius=radius,
        fill=SEAL,
    )

    # 内圈细线，像真正的印章
    inset = max(2, int(seal_size * 0.065))
    line_width = max(2, int(seal_size * 0.018))
    draw.rounded_rectangle(
        (left + inset, top + inset, left + seal_size - inset, top + seal_size - inset),
        radius=max(2, int(radius * 0.72)),
        outline=(251, 246, 236, 90),
        width=line_width,
    )

    font = find_font(int(seal_size * 0.56))
    bbox = draw.textbbox((0, 0), "字", font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    tx = left + (seal_size - text_w) / 2 - bbox[0]
    ty = top + (seal_size - text_h) / 2 - bbox[1] - int(seal_size * 0.015)
    draw.text((tx, ty), "字", font=font, fill=PAPER)

    img = img.resize((size, size), Image.LANCZOS)
    if transparent_bg:
        return img
    # 圆角（应用内图标与部分平台会自己裁切，这里保留轻微圆角）
    mask = rounded_mask(size, int(size * 0.22))
    result = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    result.paste(img, (0, 0), mask)
    return result


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    make_icon(512).save(OUT / "icon-512.png")
    make_icon(192).save(OUT / "icon-192.png")
    make_icon(180).save(OUT / "icon-180.png")
    make_icon(64).save(OUT / "favicon.png")
    # maskable：图案收在安全区内
    make_icon(512, seal_ratio=0.44).save(OUT / "maskable-512.png")

    print("icons written to", OUT)


if __name__ == "__main__":
    main()

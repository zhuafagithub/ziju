"""由「字句」图标生成 Android 图标与启动图。

先执行 `npx cap add android`（或 `npx cap sync android`），再运行：
    python tools/make_android_assets.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"

PAPER_BG = "#f4f0e8"
ICON_BG = "#f5f0e6"
SEAL = "#b23a2a"
SEAL_TEXT = "#fbf6ec"
INK = "#23201b"
MUTED = "#766e60"

FONT_SERIF = [
    r"C:\Windows\Fonts\simsun.ttc",
    r"C:\Windows\Fonts\simkai.ttf",
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
    "/System/Library/Fonts/Supplemental/Songti.ttc",
]
FONT_UI = [
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/System/Library/Fonts/PingFang.ttc",
]


def load_font(candidates, size):
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    raise SystemExit("找不到中文字体，请修改 FONT_SERIF / FONT_UI")


def draw_seal(draw, cx, cy, size, text_ratio=0.56):
    left = cx - size / 2
    top = cy - size / 2
    radius = max(1, size * 0.10)
    draw.rounded_rectangle((left, top, left + size, top + size), radius=radius, fill=SEAL)
    inset = max(1, size * 0.065)
    draw.rounded_rectangle(
        (left + inset, top + inset, left + size - inset, top + size - inset),
        radius=max(1, radius * 0.72),
        outline=(251, 246, 236, 90),
        width=max(1, int(size * 0.018)),
    )
    font = load_font(FONT_SERIF, max(8, int(size * text_ratio)))
    box = draw.textbbox((0, 0), "字", font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    tx = cx - tw / 2 - box[0]
    ty = cy - th / 2 - box[1] - size * 0.015
    draw.text((tx, ty), "字", font=font, fill=SEAL_TEXT)


def rounded_mask(size, radius):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def make_legacy_icon(size):
    scale = 3
    s = size * scale
    img = Image.new("RGBA", (s, s), ICON_BG + "ff")
    draw = ImageDraw.Draw(img)
    draw_seal(draw, s / 2, s / 2, s * 0.56)
    img = img.resize((size, size), Image.LANCZOS)
    result = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    result.paste(img, (0, 0), rounded_mask(size, int(size * 0.22)))
    return result


def make_foreground(size):
    scale = 3
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_seal(draw, s / 2, s / 2, s * 0.50)
    return img.resize((size, size), Image.LANCZOS)


def draw_spaced(draw, text, center_x, top, font, fill, spacing):
    widths = [draw.textlength(ch, font=font) for ch in text]
    total = sum(widths) + spacing * (len(text) - 1)
    x = center_x - total / 2
    for ch, width in zip(text, widths):
        draw.text((x, top), ch, font=font, fill=fill)
        x += width + spacing


def make_splash(width, height):
    scale = 3
    w, h = width * scale, height * scale
    img = Image.new("RGB", (w, h), PAPER_BG)
    draw = ImageDraw.Draw(img)
    short = min(w, h)
    seal = short * 0.21
    title_size = short * 0.070
    tag_size = short * 0.028
    gap1 = short * 0.055
    gap2 = short * 0.032
    title_h = title_size * 1.15
    tag_h = tag_size * 1.4
    block = seal + gap1 + title_h + gap2 + tag_h
    top = (h - block) / 2
    draw_seal(draw, w / 2, top + seal / 2, seal)
    title_font = load_font(FONT_SERIF, int(title_size))
    draw_spaced(draw, "字句", w / 2, top + seal + gap1, title_font, INK, title_size * 0.16)
    tag_font = load_font(FONT_UI, int(tag_size))
    draw_spaced(draw, "只写给自己", w / 2, top + seal + gap1 + title_h + gap2, tag_font, MUTED, tag_size * 0.22)
    return img.resize((width, height), Image.LANCZOS)


def main():
    if not RES.exists():
        raise SystemExit("找不到 android 工程，请先执行 npx cap add android")

    for density in ("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"):
        folder = RES / f"mipmap-{density}"
        if not folder.exists():
            continue
        for name in ("ic_launcher.png", "ic_launcher_round.png"):
            target = folder / name
            if target.exists():
                with Image.open(target) as ref:
                    size = ref.size[0]
                make_legacy_icon(size).save(target)
        foreground = folder / "ic_launcher_foreground.png"
        if foreground.exists():
            with Image.open(foreground) as ref:
                size = ref.size[0]
            make_foreground(size).save(foreground)

    for splash in sorted(RES.glob("drawable*/splash.png")):
        with Image.open(splash) as ref:
            width, height = ref.size
        make_splash(width, height).save(splash)

    print("Android icons & splash written under", RES)


if __name__ == "__main__":
    main()

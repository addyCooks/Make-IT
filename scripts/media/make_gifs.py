"""Joins the numbered pictures that `npm run media:capture` took into short animations.

For each folder in scripts/media/.frames/<name>/ it writes
  public/landing/<name>.gif          the animation (about 2 seconds per picture, repeats)
  public/landing/<name>-poster.png   one still picture (the last one) for people who asked their device for less motion

Needs Python 3 and Pillow (pip install pillow). It is a tool for making the pictures, not part of the app.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
FRAMES = ROOT / ".frames"
OUT = ROOT.parent.parent / "public" / "landing"
WIDTH = 960
SECONDS_PER_PICTURE = 2.2
LAST_PICTURE_SECONDS = 3.2


def resized(path: Path) -> Image.Image:
    picture = Image.open(path).convert("RGB")
    height = round(picture.height * WIDTH / picture.width)
    return picture.resize((WIDTH, height), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for folder in sorted(p for p in FRAMES.iterdir() if p.is_dir()):
        pictures = [resized(p) for p in sorted(folder.glob("*.png"))]
        if not pictures:
            continue
        pictures[-1].save(OUT / f"{folder.name}-poster.png", optimize=True)
        # one shared palette keeps the colours steady from picture to picture
        palette = pictures[0].quantize(colors=96, method=Image.MEDIANCUT)
        steps = [p.quantize(palette=palette, dither=Image.NONE) for p in pictures]
        durations = [int(SECONDS_PER_PICTURE * 1000)] * len(steps)
        durations[-1] = int(LAST_PICTURE_SECONDS * 1000)
        steps[0].save(
            OUT / f"{folder.name}.gif",
            save_all=True,
            append_images=steps[1:],
            duration=durations,
            loop=0,
            optimize=True,
        )
        size = (OUT / f"{folder.name}.gif").stat().st_size / 1024
        print(f"{folder.name}: {len(steps)} pictures, {size:.0f} KB")


if __name__ == "__main__":
    main()

"""Optional CLI script to convert a custom image into a drop-in portrait-data.js file.

Usage:
    python tools/build_portrait_data.py --input path/to/photo.jpg --output portrait-data.js
"""

import argparse
import json
import math
import os
from PIL import Image, ImageFilter
import numpy as np

# Region IDs matching wallpaper.js
R_HAIR = 1
R_FACE = 2
R_EYE_L = 3
R_EYE_R = 4
R_BINDI = 5
R_HAND = 6
R_BODY = 7

DEFAULT_RAMP = " .,:;-~=+*!?#%@08&$"
CHAR_ASPECT = 1.55


def parse_args():
    parser = argparse.ArgumentParser(
        description="Convert an image into a portrait-data.js file for Living ASCII Portrait."
    )
    parser.add_argument("--input", "-i", required=True, help="Path to input image file")
    parser.add_argument(
        "--output",
        "-o",
        default=os.path.join(os.path.dirname(__file__), "..", "portrait-data.js"),
        help="Output portrait-data.js path (default: project root)",
    )
    parser.add_argument("--cols", type=int, default=180, help="Grid width in columns (60-260)")
    parser.add_argument("--threshold", type=float, default=14.0, help="Black cutoff threshold (0-110)")
    parser.add_argument("--contrast", type=float, default=1.0, help="Contrast multiplier (e.g. 1.2)")
    parser.add_argument("--brightness", type=float, default=0.0, help="Brightness offset (-80 to 80)")
    parser.add_argument("--invert", action="store_true", help="Invert luminance for light backgrounds")
    parser.add_argument("--ramp", default=DEFAULT_RAMP, help="Custom ASCII density ramp (dark -> bright)")
    return parser.parse_args()


def build_portrait_data(args):
    img = Image.open(args.input).convert("RGBA")
    bg = Image.new("RGBA", img.size, (0, 0, 0, 255))
    img = Image.alpha_composite(bg, img).convert("L")
    img = img.filter(ImageFilter.GaussianBlur(radius=0.8))

    img_w, img_h = img.size
    cols = max(60, min(260, args.cols))
    rows = max(20, int(round((cols * (img_h / max(1, img_w))) / CHAR_ASPECT)))
    if rows > 150:
        ratio = 150.0 / rows
        rows = 150
        cols = max(40, int(round(cols * ratio)))

    resized = img.resize((cols, rows), Image.Resampling.LANCZOS)
    arr = np.array(resized, dtype=float)

    src_w = cols * 10
    src_h = int(round(rows * 10 * CHAR_ASPECT))
    ramp = args.ramp if len(args.ramp) >= 2 else DEFAULT_RAMP
    r_len = len(ramp)
    cells = []

    for r in range(rows):
        ny = r / max(1, rows - 1)
        for c in range(cols):
            nx = c / max(1, cols - 1)
            raw_v = arr[r, c]
            v = (raw_v - 128.0) * args.contrast + 128.0 + args.brightness
            v = max(0.0, min(255.0, v))
            if args.invert:
                v = 255.0 - v
            if v <= args.threshold:
                continue

            norm = (v - args.threshold) / max(1.0, 255.0 - args.threshold)
            idx = max(1, min(r_len - 1, 1 + int((norm ** 0.9) * (r_len - 2))))
            lum = int(round(v))

            dist_center = math.hypot((nx - 0.5) * 1.4, (ny - 0.44) * 1.1)
            if dist_center > 0.52:
                region = R_HAIR
                hw = int(round(max(8, min(42, (dist_center - 0.52) * 85))))
                hz = 1 if nx < 0.5 else 2
                hs = (c // 8) % 10
                edge = 1 if dist_center > 0.72 else 0
            else:
                region = R_BODY
                hw = 0
                hz = 0
                hs = 0
                edge = 0

            cells.append([c, r, idx, lum, region, hw, hs, hz, edge, 0])

    payload = {
        "isCustom": True,
        "cols": cols,
        "rows": rows,
        "srcW": src_w,
        "srcH": src_h,
        "ramp": ramp,
        "faceCenter": [0.5, 0.44],
        "eyes": None,
        "cells": cells,
    }

    out_path = os.path.abspath(args.output)
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(f"// Auto-generated from custom photo ({cols}x{rows} grid)\n")
        f.write("window.PORTRAIT_DATA = ")
        json.dump(payload, f, separators=(",", ":"))
        f.write(";\n")

    print(f"Exported {len(cells)} cells ({cols}x{rows}) -> {out_path}")
    print(f"File size: {round(os.path.getsize(out_path) / 1024, 1)} KB")


if __name__ == "__main__":
    build_portrait_data(parse_args())

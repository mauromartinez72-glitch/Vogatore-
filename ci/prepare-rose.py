"""Rectify the centre of the south rose in Chabe01's CC0 photograph."""
from pathlib import Path
import sys
from PIL import Image

with Image.open(sys.argv[1]) as source:
    scale_x = source.width / 582
    scale_y = source.height / 540
    corners = ((473, 302), (481, 365), (517, 364), (514, 302))
    quad = [v for x, y in corners for v in (x * scale_x, y * scale_y)]
    image = source.convert("RGB").transform(
        (320, 320), Image.Transform.QUAD, quad, Image.Resampling.BICUBIC,
    )
    image.save(Path(sys.argv[2]), "WEBP", quality=92, method=6)

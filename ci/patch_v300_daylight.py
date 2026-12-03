from hashlib import md5, sha256
from io import BytesIO
from pathlib import Path
import shutil
import subprocess
from urllib.parse import quote
from urllib.request import Request, urlopen

from PIL import Image, ImageEnhance

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
app = root / "dist/app"
native = root / "android/phone/src/main/assets"
paths = ("scene3d.js", "water-shader.js", "river-survey.js", "river-navigation3d.js", "river-life.js")
subprocess.run(["patch", "--batch", "--forward", "-p1", "-i", str(ci / "river-daylight.patch")], cwd=app, check=True)
shutil.copy2(ci / "river-daylight.js", app)

def download(url, expected):
    request = Request(url, headers={"User-Agent": "Vogata visual references/1.0"})
    with urlopen(request, timeout=45) as response:
        payload = response.read()
    if sha256(payload).hexdigest() != expected:
        raise ValueError(f"Fotografia di riferimento diversa dalla revisione attesa: {url}")
    return payload

def tower_material(title, target, points, digest):
    index = md5(title.encode()).hexdigest()
    filename = quote(title)
    url = f"https://thumb.wikimedia.org/wikipedia/commons/thumb/{index[0]}/{index[:2]}/{filename}/3840px-{filename}"
    image = Image.open(BytesIO(download(url, digest))).convert("RGB")
    polygon = tuple(point * image.width / 480 for point in points)
    rectified = image.transform((320, 852), Image.Transform.QUAD, polygon, Image.Resampling.BICUBIC)
    ImageEnhance.Color(rectified).enhance(.58).save(app / target, "WEBP", quality=92, method=6)

sky = "media/survey/seine-clear.hdr"
(app / sky).write_bytes(download(
    "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/qwantani_puresky_2k.hdr",
    "2759431583bc32ae741f276c10b0d7993375c81ca050c87cde844975bb9c0ea3",
))
front = "media/thames/tower-front-day.webp"
side = "media/thames/tower-side-day.webp"
tower_material("View_of_the_Tower_Bridge_from_the_Thames_from_northwest._London.jpg",
    front, (211,135, 211,197, 232,197, 232,135), "78862b13abd037dc5102e06fc149228c88bf803f4cd74bd2c994df3c8ea5cf3b")
tower_material("Tower_Bridge_spanning_the_River_Thames_in_London_under_a_clear_blue_sky.jpg",
    side, (292,166, 292,207, 306,216, 306,173), "1c8f51cf21684c0d92e1d0d470e4a1a22e6404ea92b4628524b49a81e10cde18")

credits = app / "media/paris-3d/crediti.html"
credits.write_text(credits.read_text().replace("</body>", (ci / "daylight-credits.html").read_text() + "</body>"))
for path in (*paths, "river-daylight.js", str(credits.relative_to(app)), sky, front, side):
    shutil.copy2(app / path, native / path)

vr = root / "dist/vr/index.html"
vr.write_text(vr.read_text().replace("VOGATA 2.9.0", "VOGATA 2.10.0"))

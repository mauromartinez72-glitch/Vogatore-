"""Install addressable, attributed architecture and update the phone and WebXR renderer."""
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.request import Request, urlopen

ci = Path(__file__).resolve().parent
root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path("source").resolve()
app = root / "dist/app"
native = root / "android/phone/src/main/assets"
media = app / "media/architecture"
media.mkdir(exist_ok=True)

def download(url, sha):
    request = Request(url, headers={"User-Agent": "Vogata visual references/1.0"})
    with urlopen(request, timeout=35) as response:
        payload = response.read()
    if hashlib.sha256(payload).hexdigest() != sha:
        raise ValueError(f"Hash mismatch for {url}")
    return payload

def fetch_model(entry):
    filename, sha = entry
    model, lod = filename.rsplit("-", 1)
    url = f"https://open-landmarks.benmaps.fr/models/{model}/{sha}/{lod}.glb"
    (media / (filename + ".glb")).write_bytes(download(url, sha))

models = json.loads((ci / "architecture-assets.json").read_text())
with ThreadPoolExecutor(max_workers=8) as pool:
    list(pool.map(fetch_model, models.items()))

# Chabe01, Wikimedia Commons, CC0. Pin the source before applying the crop.
with tempfile.TemporaryDirectory() as temp_dir:
    photo = Path(temp_dir) / "notre-dame.jpg"
    photo.write_bytes(download(
        "https://upload.wikimedia.org/wikipedia/commons/c/c5/Cath%C3%A9drale_Notre-Dame_fa%C3%A7ade_sud_Paris_1.jpg",
        "15aad2d44689cef96adb27f4f7162b97ba1795eef027cc3fe5d0a2bdfbf49c3a",
    ))
    subprocess.run([sys.executable, ci / "prepare-rose.py", photo, media / "rose-sud.webp"], check=True)

for name in ("photographic-route.patch", "photographic-light.patch"):
    subprocess.run(["patch", "--batch", "--forward", "-p0", "-i", ci / name], cwd=app, check=True)

shutil.copy2(ci / "architecture.js", app)
for name in ("architecture.js", "river-navigation3d.js", "scene3d.js"):
    shutil.copy2(app / name, native / name)
shutil.copytree(media, native / "media/architecture", dirs_exist_ok=True)

for directory in (app, native):
    credits = directory / "media/paris-3d/crediti.html"
    credits.write_text(credits.read_text().replace(
        "</body>", (ci / "architecture-credits.html").read_text() + "</body>",
    ))
vr = root / "dist/vr/index.html"
vr.write_text(vr.read_text().replace("VOGATA 2.7.0", "VOGATA 2.8.0"))

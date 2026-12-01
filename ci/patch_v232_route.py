"""Install the panoramic Thames route into the prepared 2.3.1 assets."""
from pathlib import Path
import shutil
import subprocess

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
assets = root / "dist/app"
phone = root / "android/phone/src/main/assets"
subprocess.run(
    ["patch", "-p1", "--fuzz=0", "--forward", "-i", str(ci / "thames-route.patch")],
    cwd=root,
    check=True,
)
shutil.copyfile(ci / "thames-route.js", assets / "thames-route.js")
shutil.copytree(ci / "thames-route-media", assets / "media/thames-route", dirs_exist_ok=True)
shutil.copytree(assets / "media/thames-route", phone / "media/thames-route", dirs_exist_ok=True)
for name in ("scene3d.js", "model3d.js", "water-shader.js", "thames-route.js", "app.js", "index.html"):
    shutil.copyfile(assets / name, phone / name)

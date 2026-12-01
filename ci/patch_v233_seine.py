"""Install the Seine alongside the Thames and Alpine Lake."""
from pathlib import Path
import shutil
import subprocess

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
assets = root / "dist/app"
phone = root / "android/phone/src/main/assets"
subprocess.run(
    ["patch", "-p1", "--fuzz=0", "--forward", "-i", str(ci / "seine-route.patch")],
    cwd=root,
    check=True,
)
for output in (assets, phone):
    shutil.copytree(ci / "seine-route-media", output / "media/seine-route", dirs_exist_ok=True)
for name in ("scene3d.js", "thames-route.js", "index.html", "sound.js"):
    shutil.copyfile(assets / name, phone / name)

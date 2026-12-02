"""Install continuous rivers with photographic banks and navigable bridges."""
from pathlib import Path
import shutil
import subprocess

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
assets = root / "dist/app"
phone = root / "android/phone/src/main/assets"
subprocess.run(
    ["patch", "-p1", "--fuzz=0", "--forward", "-i", str(ci / "river-bridges.patch")],
    cwd=root,
    check=True,
)
shutil.copyfile(ci / "river-navigation3d.js", assets / "river-navigation3d.js")
for output in (assets, phone):
    shutil.copytree(ci / "paris-3d", output / "media/paris-3d", dirs_exist_ok=True)
for name in ("scene3d.js", "index.html", "water-shader.js", "river-navigation3d.js"):
    shutil.copyfile(assets / name, phone / name)

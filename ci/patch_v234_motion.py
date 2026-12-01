"""Install the rowing movement fix in the web and Android assets."""
from pathlib import Path
import shutil
import subprocess

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
assets = root / "dist/app"
phone = root / "android/phone/src/main/assets"
subprocess.run(
    ["patch", "-p1", "--fuzz=0", "--forward", "-i", str(ci / "rowing-motion.patch")],
    cwd=root,
    check=True,
)
for name in ("app.js", "navigation.js", "lake.js", "scene3d.js", "thames-route.js"):
    shutil.copyfile(assets / name, phone / name)

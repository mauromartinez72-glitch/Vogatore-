"""Install river traffic, wildlife and the scenario workout shortcut."""
from pathlib import Path
import shutil
import subprocess

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
app = root/"dist/app"
phone = root/"android/phone/src/main/assets"
subprocess.run(["patch", "-p1", "--fuzz=0", "--forward", "-i", str(ci/"river-life.patch")], cwd=root, check=True)
shutil.copyfile(ci/"river-life.js", app/"river-life.js")
for output in (app, phone):
    shutil.copytree(ci/"river-life", output/"media/river-life", dirs_exist_ok=True)
for name in ("scene3d.js", "water-shader.js", "app.js", "style.css", "index.html", "river-life.js"):
    shutil.copyfile(app/name, phone/name)

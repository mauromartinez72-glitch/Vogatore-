"""Install continuous Thames and Seine routes in the web and Android builds."""
from pathlib import Path
import shutil
import subprocess

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
app = root / "dist/app"
phone = root / "android/phone/src/main/assets"
subprocess.run(
    ["patch", "-p1", "--fuzz=0", "--forward", "-i", str(ci / "river-itinerary.patch")],
    cwd=root, check=True,
)
for output in (app, phone):
    for source, target in (
        ("river-navigation-long.js", "river-navigation3d.js"),
        ("river-life-long.js", "river-life.js"),
        ("river-itinerary.js", "river-itinerary.js"),
    ):
        shutil.copyfile(ci / source, output / target)
    shutil.copytree(ci / "river-itinerary-media", output / "media/river-itinerary", dirs_exist_ok=True)
    shutil.copyfile(ci / "river-itinerary-credits.html", output / "media/paris-3d/crediti.html")
for name in ("scene3d.js", "water-shader.js", "index.html", "style.css"):
    shutil.copyfile(app / name, phone / name)

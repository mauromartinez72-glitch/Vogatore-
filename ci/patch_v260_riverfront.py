"""Install the route-specific riverside architecture in Android and the web build."""
from pathlib import Path
import shutil

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
for output in (root / "dist/app", root / "android/phone/src/main/assets"):
    shutil.copyfile(ci / "riverfront-navigation.js", output / "river-navigation3d.js")
    shutil.copyfile(ci / "riverfront.js", output / "riverfront.js")
    shutil.copytree(ci / "riverfront", output / "media/riverfront", dirs_exist_ok=True)
    shutil.copyfile(ci / "riverfront-credits.html", output / "media/paris-3d/crediti.html")

"""Install rebuilt bridge geometry and photographic materials for Android and web."""
from pathlib import Path
import shutil

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
for output in (root / "dist/app", root / "android/phone/src/main/assets"):
    shutil.copyfile(ci / "river-navigation-closeup.js", output / "river-navigation3d.js")
    shutil.copytree(ci / "river-closeup", output / "media/river-closeup", dirs_exist_ok=True)
    shutil.copyfile(ci / "river-closeup-credits.html", output / "media/paris-3d/crediti.html")

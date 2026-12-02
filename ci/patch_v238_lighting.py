"""Install the revised river lighting and water shading."""
from pathlib import Path
import shutil
import subprocess

root = Path("source").resolve()
patch = Path(__file__).with_name("river-light.patch").resolve()
subprocess.run(["patch", "-p1", "--fuzz=0", "--forward", "-i", str(patch)], cwd=root, check=True)
for name in ("scene3d.js", "water-shader.js", "model3d.js"):
    shutil.copyfile(root/"dist/app"/name, root/"android/phone/src/main/assets"/name)

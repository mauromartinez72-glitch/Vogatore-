from pathlib import Path
import shutil
import subprocess
import sys

ci=Path(__file__).resolve().parent
root=Path("source").resolve()
app=root/"dist/app"
native=root/"android/phone/src/main/assets"
sources=Path(sys.argv[1]).resolve()

subprocess.run([sys.executable,ci/"prepare-survey-sources.py",sources],check=True)
subprocess.run(["node",ci/"prepare-survey.mjs",app,sources],check=True)
subprocess.run([sys.executable,ci/"prepare-materials.py",app,sources],check=True)
subprocess.run([sys.executable,ci/"integrate-survey.py",app],check=True)
shutil.copy2(ci/"river-survey.js",app)

for folder in (app,native):
    credits=folder/"media/paris-3d/crediti.html"
    credits.write_text(credits.read_text().replace("</body>",(ci/"survey-credits.html").read_text()+"</body>"))
for name in ("river-survey.js","river-navigation3d.js","riverfront.js","photo-assets.js","environment3d.js","scene3d.js","water-shader.js"):
    shutil.copy2(app/name,native/name)
shutil.copytree(app/"media/survey",native/"media/survey",dirs_exist_ok=True)
vr=root/"dist/vr/index.html"
html=vr.read_text().replace("VOGATA 2.8.0","VOGATA 2.9.0")
vr.write_text(html.replace("</body>",'<p><a href="../app/media/paris-3d/crediti.html">Dati geografici &middot; Overture Maps e OpenStreetMap</a></p></body>'))

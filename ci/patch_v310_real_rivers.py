from hashlib import sha256
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.request import Request, urlopen

ci = Path(__file__).resolve().parent
local = len(sys.argv) > 1
root = Path("realwork" if local else "source")
app = root / "dist/app"
native = root / "android/phone/src/main"
assets = native / "assets"
films = {
    "senna": (34718049, "6a9d98089ff13047c5b2e757d70b8fb204e1b6d3d5f844391cc1bf2d265f8cda"),
    "tamigi": (35286692, "1778bd095d59ad43049368753f246028d12b5ba2d251a19b28e363b0e6f15517"),
}

def replace(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Atteso un solo blocco: {old[:80]}")
    return text.replace(old, new)

html = app / "index.html"
page = html.read_text()
page = replace(page, "</head>", '<link rel="stylesheet" href="real-rivers.css"></head>')
page = replace(page, '<div class="location">', '''<video id="riverFilm" muted playsinline preload="none" aria-label="Ripresa reale dal fiume" hidden></video>
<p id="riverFilmInfo" class="river-film-control" role="status" hidden></p>
<button id="closeRiverFilm" class="river-film-control" type="button" hidden>Torna al 3D</button>
<div class="location">''')
page = replace(page, '<label class="camera-label" for="graphicsQuality">', '''<button id="realRiversLaunch" class="secondary full" type="button">Riprese reali · Senna e Tamigi</button><label class="camera-label" for="graphicsQuality">''')
panel = (ci / "real-rivers.html").read_text()
page = replace(page, '<script src="signals.js">', panel + '<script src="signals.js">')
page = replace(page, "</body>", '<script src="real-rivers.js"></script></body>')
html.write_text(page)
for filename in ("real-rivers.css", "real-rivers.js"):
    shutil.copy2(ci / filename, app)
scene = app / "scene3d.js"
scene.write_text(replace(scene.read_text(),"if(draw)renderer.render(scene,camera);",
                         "if(draw&&!document.body.classList.contains('real-river'))renderer.render(scene,camera);"))
vr = root / "dist/vr/index.html"
vr_section = (ci / "vr-real-rivers.html").read_text()
vr.write_text(replace(vr.read_text().replace("VOGATA 2.10.0", "VOGATA 2.11.0"),
    '<p class="fine">', vr_section + '<p class="fine">'))

video_dir = app / "media/riprese"
video_dir.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as temp_dir:
    for name, (identifier, digest) in films.items():
        raw = Path(temp_dir) / (name + ".mp4")
        if local:
            shutil.copyfile(Path("realwork/filmati") / raw.name, raw)
        else:
            url = f"https://www.pexels.com/download/video/{identifier}/"
            request = Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"})
            with urlopen(request, timeout=100) as response, raw.open("wb") as target:
                shutil.copyfileobj(response, target)
        if sha256(raw.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Il filmato {name} è cambiato alla fonte")
        subprocess.run(["ffmpeg","-v","error","-nostdin","-y","-i",str(raw),
            "-vf","scale=1920:-2,fps=30","-an","-c:v","libx264","-preset","fast",
            "-crf","20","-maxrate","9M","-bufsize","18M","-pix_fmt","yuv420p",
            "-movflags","+faststart",str(video_dir / raw.name)],check=True)

if not local:
    for path in ("index.html", "scene3d.js", "real-rivers.css", "real-rivers.js"):
        shutil.copy2(app / path, assets / path)
    shutil.copytree(video_dir, assets / "media/riprese", dirs_exist_ok=True)
    activity = native / "java/it/ioclub/vogata/MainActivity.kt"
    allowed = __import__("re").findall(r'<a href="(https://[^"]+)', panel)
    entries = ",\n     ".join(f'"{url}"' for url in allowed)
    old = 'override fun shouldOverrideUrlLoading(v:WebView,r:WebResourceRequest)=r.url.host!="appassets.androidplatform.net"'
    new = '''override fun shouldOverrideUrlLoading(v:WebView,r:WebResourceRequest):Boolean{
    if(r.url.host=="appassets.androidplatform.net")return false
    val publicFilms=setOf(
     ''' + entries + '''
    )
    if(r.isForMainFrame&&r.hasGesture()&&r.url.toString() in publicFilms){
     try{startActivity(Intent(Intent.ACTION_VIEW,r.url))}
     catch(_:android.content.ActivityNotFoundException){event("notice","Nessun lettore disponibile per il filmato.")}
    }
    return true
   }'''
    activity.write_text(replace(activity.read_text(),old,new))

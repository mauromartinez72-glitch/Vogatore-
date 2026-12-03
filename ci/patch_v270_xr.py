"""Install the seasonal river refinement, engines and stereo WebXR renderer."""
from pathlib import Path
import re
import shutil
import subprocess

ci = Path(__file__).resolve().parent
root = Path("source").resolve()
app = root / "dist/app"
phone = root / "android/phone/src/main/assets"
vr = root / "dist/vr"

def edit(path, replacements):
    text = path.read_text()
    for before, after in replacements:
        if before not in text:
            raise RuntimeError(f"Missing expected anchor in {path.name}: {before[:65]}")
        text = text.replace(before, after, 1)
    path.write_text(text)

for name, target in [
    ("river-boats-xr.js", "river-life.js"),
    ("river-buildings-xr.js", "river-navigation3d.js"),
    ("boat-engines.js", "boat-engines.js"),
]:
    shutil.copyfile(ci / name, app / target)

edit(app / "scene3d.js", [
    ("vr=false,manual=false", "vr=false,vrRoute=null,vrDetail=false,manual=false"),
    ("logarithmicDepthBuffer:true", "logarithmicDepthBuffer:!vr"),
    ("renderer.xr.enabled=vr;renderer.shadowMap.enabled=!vr;",
     "renderer.xr.enabled=vr;\n if(vr){renderer.xr.setFramebufferScaleFactor(vrDetail?.94:.76);renderer.xr.setFoveation(vrDetail?.45:.76);}\n renderer.shadowMap.enabled=!vr;"),
    ("const riverRoutes=new Map(vr?[]:(await Promise.all(Object.keys(riverProfiles).map(async key=>{\n  try{return [key,await makeBridgeRoute(key)];}",
     "const routeKeys=vr?(Object.hasOwn(riverProfiles,vrRoute)?[vrRoute]:[]):Object.keys(riverProfiles);\n const compact=vr&&!vrDetail;\n const riverRoutes=new Map((await Promise.all(routeKeys.map(async key=>{\n  try{return [key,await makeBridgeRoute(key,{compact})];}"),
    ("textureHeight:vr?256:768,", "textureHeight:vr?256:768,reflection:!vr,"),
    ("uniforms.river=river;", "uniforms.river=river;uniforms.waterCity={value:photos.sky};"),
    ("configureWaterShader(water.material.fragmentShader)", "configureWaterShader(water.material.fragmentShader,{stereo:vr,compact})"),
    ("await makeRiverLife(scene)", "await makeRiverLife(scene,{compact})"),
    ("sky.material.uniforms.urbanSky.value=next.sky;", "sky.material.uniforms.urbanSky.value=next.sky;\n   uniforms.waterCity.value=next.sky;"),
    ("camera.lookAt(0,urban?1.18:.90,5);", "if(!renderer.xr.isPresenting)camera.lookAt(0,urban?1.18:.90,5);"),
    ("const smooth={angle", """const earPosition=new THREE.Vector3(),earQuaternion=new THREE.Quaternion(),headQuaternion=new THREE.Quaternion();
 const earForward=new THREE.Vector3(),earUp=new THREE.Vector3(),listenerFacing={quaternion:earQuaternion};
 function updateEars(xrFrame){
   const space=renderer.xr.getReferenceSpace();
   const pose=xrFrame&&space?xrFrame.getViewerPose(space):null;
   if(pose){
    const {position,orientation}=pose.transform;
    rig.updateWorldMatrix(true,false);
    earPosition.set(position.x,position.y,position.z).applyMatrix4(rig.matrixWorld);
    headQuaternion.set(orientation.x,orientation.y,orientation.z,orientation.w);
    rig.getWorldQuaternion(earQuaternion).multiply(headQuaternion);
   }else{
    camera.getWorldPosition(earPosition);
    camera.getWorldQuaternion(earQuaternion);
   }
   earForward.set(0,0,-1).applyQuaternion(earQuaternion);
   earUp.set(0,1,0).applyQuaternion(earQuaternion);
 }
 const smooth={angle"""),
    ("const distanceDelta=journey.update", "updateEars(xrFrame);\n  const distanceDelta=journey.update"),
    ("riverLife?.update(elapsed,station,camera,trafficWakes,activeRoute);", "riverLife?.update(elapsed,station,listenerFacing,trafficWakes,activeRoute);"),
    ("window.VogataSound?.immersion(blades,active,clock);", """if(riverLife)window.VogataSound?.traffic?.(riverLife.engines,earPosition,earForward,earUp);
  window.VogataSound?.immersion(blades,active,clock);"""),
    ("addEventListener('resize',resize);if(!manual)", """if(vr&&vrRoute)setLocation(vrRoute);
 addEventListener('resize',resize);if(!manual)"""),
    ("async enterVR(){const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']});rig.rotation.y=Math.PI;camera.position.set(0,0,0);await renderer.xr.setSession(session);session.addEventListener('end',()=>{rig.rotation.y=0;camera.position.set(0,1.28,-.18);camera.lookAt(0,.90,5)});return session}",
     """async enterVR(){
  const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});
  const restore=()=>{
   rig.rotation.y=0;rig.position.y=0;
   camera.position.set(0,1.28,-.18);camera.lookAt(0,activeRoute?1.18:.90,5);
  };
  session.addEventListener('end',restore,{once:true});
  rig.rotation.y=Math.PI;camera.position.set(0,0,0);camera.quaternion.identity();
  try{
   if(!vrDetail&&session.supportedFrameRates&&[...session.supportedFrameRates].includes(72)&&session.updateTargetFrameRate)
    await session.updateTargetFrameRate(72).catch(()=>{});
   const floor=await session.requestReferenceSpace('local-floor').catch(()=>null);
   renderer.xr.setReferenceSpaceType(floor?'local-floor':'local');
   if(!floor)rig.position.y=1.28;
   await renderer.xr.setSession(session);
   return session;
  }catch(error){restore();await session.end().catch(()=>{});throw error;}
 }"""),
])
edit(app / "vendor/Water.js", [
    ("const renderTarget = new WebGLRenderTarget( textureWidth, textureHeight );",
     "const renderTarget = options.reflection === false ? null : new WebGLRenderTarget( textureWidth, textureHeight );"),
    ("value = renderTarget.texture;", "value = renderTarget?.texture ?? null;"),
    ("scope.onBeforeRender = function ( renderer, scene, camera ) {",
     """scope.onBeforeRender = function ( renderer, scene, camera ) {
            if ( !renderTarget ) {
                eye.setFromMatrixPosition( camera.matrixWorld );
                return;
            }"""),
])
shader = app / "water-shader.js"
edit(shader, [
    ("export function configureWaterShader(fragmentShader){return fragmentShader",
     "export function configureWaterShader(fragmentShader,{stereo=false,compact=false}={}){const shader=fragmentShader"),
    (r"uniform sampler2D waterSky;\n", r"uniform sampler2D waterSky;\nuniform sampler2D waterCity;\n"),
])
source = shader.read_text().rstrip()
assert source.endswith(");}")
shader.write_text(source[:-1] + r"""
 if(!stereo)return shader;
 return shader
  .replace(/vec2 reflectedUV=mirrorCoord[\s\S]*?\.rgb\*\.15;(?=\n\s*float theta)/,'')
  .replace('vec3 directional=mix(mix(skyReflection,distant,panoWeight),mix(vec3(.42,.42,.40),vec3(.33,.37,.38),londonLight),river);',STEREO_TEMPLATE)
  .replace(/float realMirror=reflectionValidity[^;]+;\s*vec3 mirror=[^;]+;/,'vec3 mirror=directional*mix(vec3(.72,.84,.87),vec3(.76,.80,.79),river);')
  .replace('for(int j=0;j<12;j++)',compact?'for(int j=0;j<5;j++)':'for(int j=0;j<8;j++)')
  .replace('for(int j=0;j<5;j++){\n   vec4 wake',compact?'for(int j=0;j<2;j++){\n   vec4 wake':'for(int j=0;j<5;j++){\n   vec4 wake');
}
""".replace("STEREO_TEMPLATE", repr("""
 vec2 cityUV=vec2(atan(skyRay.z,skyRay.x)/6.283185307+.36,clamp(.10+up*1.44,.0,1.));
 vec3 city=texture2D(waterCity,cityUV).rgb;
 vec3 directional=mix(mix(skyReflection,distant,panoWeight),mix(vec3(.35,.38,.38),city,.62),river);""").replace('"', "'")))

for index in [app/"index.html", vr/"index.html"]:
    content, count = re.subn(r'(<script\s+src="([^"]*)sound\.js"></script>)',
                             r'\1<script src="\2boat-engines.js"></script>', index.read_text())
    if count != 1:
        raise RuntimeError(f"Sound entry point is missing in {index}")
    index.write_text(content)
edit(vr / "index.html", [
    ('<label for="vrProgram">Allenamento</label>',
     '<label for="vrRiver">Scenario</label><select id="vrRiver"><option value="lake">Lago alpino</option><option value="seine">Senna · 8,4 km</option><option value="thames">Tamigi · 8,0 km</option></select><label for="vrQuality">Qualità visore</label><select id="vrQuality"><option value="balanced">Bilanciata · Quest 2</option><option value="detail">Dettaglio · visori più recenti</option></select><label for="vrProgram">Allenamento</label>'),
    ('PROTOTIPO WEBXR · AMBIENTE 3D', 'WEBXR · VOGATA 2.7.0'),
])
edit(vr / "vr.js", [
    ("window.lakeState={running:false,cadence:0,speed:0,strokeAt:0,cameraMode:false};", """window.lakeState={running:false,cadence:0,speed:0,strokeAt:0,cameraMode:false};
const parameters=new URLSearchParams(location.search);
const requested=parameters.get('river');
const river=['lake','seine','thames'].includes(requested)?requested:'lake';
const quality=parameters.get('quality')==='detail'?'detail':'balanced';
$('vrRiver').value=river;
$('vrQuality').value=quality;
function changeWorld(){
 const next=new URL(location.href);
 next.searchParams.set('river',$('vrRiver').value);
 next.searchParams.set('quality',$('vrQuality').value);
 location.assign(next);
}
$('vrRiver').onchange=changeWorld;
$('vrQuality').onchange=changeWorld;
"""),
    ("{vr:true,onFrame:frame}", "{vr:true,vrRoute:river,vrDetail:quality==='detail',onFrame:frame}"),
    ("$('renderState').textContent='Scena 3D pronta · fondale fotografico e oggetti animati';",
     """if(!scene.locations.includes(river))throw Error('Lo scenario fluviale non è stato caricato.');
 $('renderState').textContent='Scena 3D pronta · audio spaziale nei percorsi fluviali';"""),
])
credits = app / "audio-credits.html"
s = credits.read_text()
s = s.replace("</body>", '<h2>Motori dei battelli</h2><p><a href="https://freesound.org/people/Sandermotions/sounds/328615/">Diesel engine 1.WAV</a>, Sandermotions, <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>. Ritaglio, conversione mono, filtro e dissolvenza per la ripetizione. La posizione segue il battello nello spazio.</p></body>')
credits.write_text(s)

# Fetch the CC0 reference from the original sound page's public preview. The
# output is a mono continuous loop, making each boat a point source for HRTF.
raw = root / "engine-source.mp3"
subprocess.run(["curl", "--fail", "--silent", "--show-error", "--location", "--retry", "3",
                "--max-time", "50", "https://cdn.freesound.org/previews/328/328615_1402315-hq.mp3", "-o", str(raw)], check=True)
filtergraph = ("[0:a]atrim=start=2:end=10,asetpts=PTS-STARTPTS,pan=mono|c0=.5*c0+.5*c1,"
               "highpass=f=42,lowpass=f=2300,asplit=3[a][b][c];"
               "[a]atrim=start=0.65:end=7.35,asetpts=PTS-STARTPTS[mid];"
               "[b]atrim=start=7.35:end=8,asetpts=PTS-STARTPTS[tail];"
               "[c]atrim=start=0:end=0.65,asetpts=PTS-STARTPTS[head];"
               "[tail][head]acrossfade=d=0.65:c1=tri:c2=tri[cross];"
               "[mid][cross]concat=n=2:v=0:a=1[out]")
subprocess.run(["ffmpeg","-v","error","-y","-i",str(raw),"-filter_complex",filtergraph,
                "-map","[out]","-ar","32000","-b:a","64k",str(app/"media/engine.mp3")],check=True)
raw.unlink()
shutil.copyfile(ci / "xr-traffic.test.mjs", root / "tests/scene/xr-traffic.mjs")

for name in ("river-navigation3d.js","river-life.js","boat-engines.js","scene3d.js","water-shader.js",
             "vendor/Water.js","audio-credits.html","index.html","media/engine.mp3"):
    shutil.copyfile(app/name,phone/name)

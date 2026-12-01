"""Install the Thames scene after the 2.3 Health and PULSOID patches."""

from pathlib import Path
import shutil
import sys

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("source")
ASSETS = ROOT / "dist/app"
SCENE_MODULE = Path(__file__).with_name("thames3d.js")
MEDIA = Path(__file__).with_name("thames-media")


def replace(text, old, new):
    if text.count(old) != 1:
        raise RuntimeError(f"Expected one occurrence of {old!r}")
    return text.replace(old, new)


def edit(filename, changes):
    path = ASSETS / filename
    text = path.read_text(encoding="utf-8")
    for old, new in changes:
        text = replace(text, old, new)
    path.write_text(text, encoding="utf-8")


edit("index.html", [
    ('>Vista lago</button>', '>Vista scenario</button>'),
    ('>ESPLORA IL LAGO</span>', '>ESPLORA</span>'),
    ('<a href="audio-credits.html">Fonti, licenze e modifiche</a>',
     '<a href="audio-credits.html">Fonti, licenze e modifiche</a></p>'
     '<p><a href="media/thames/crediti.html">Crediti fotografici del Tamigi</a>'),
    ('<span>UN MOMENTO PER TE</span>', '<span id="locationName">LAGO ALPINO</span>'),
    ('<label class="camera-label" for="graphicsQuality">',
     '<label class="camera-label" for="rowingLocation">Scenario</label>'
     '<select id="rowingLocation"><option value="lake">Lago alpino</option>'
     '<option value="thames">Tamigi · Londra</option></select>'
     '<label class="camera-label" for="graphicsQuality">'),
])

edit("app.js", [
    ("hidden?'Mostra dati':'Vista lago'", "hidden?'Mostra dati':'Vista scenario'"),
    ("'ESPLORA IL LAGO'", "'ESPLORA'"),
    ("'Lago vivo · nessun dato simulato'", "'Vogata · nessun dato simulato'"),
])

edit("scene3d.js", [
    ("import {makeEnvironment,terrain} from './environment3d.js';",
     "import {makeEnvironment,terrain} from './environment3d.js';\nimport {loadThamesPhotos,makeThames} from './thames3d.js';"),
    ("const skyClock={value:0};",
     "const thamesPhotos=vr?null:await loadThamesPhotos().catch(error=>{console.warn('Materiali del Tamigi:',error);return null;});const skyClock={value:0}, river={value:0};"),
    ("skyPhoto:{value:photos.sky},skyClock}", "skyPhoto:{value:photos.sky},skyClock,river,thamesSky:{value:thamesPhotos?.overcast??photos.sky}}"),
    ("uniform sampler2D skyPhoto;uniform float skyClock;", "uniform sampler2D skyPhoto;uniform sampler2D thamesSky;uniform float skyClock;uniform float river;"),
    ("  gl_FragColor=vec4(clearSky,1.);",
     """  vec2 riverUV=vec2(atan(d.z,d.x)/6.283185307+.36,clamp(.5+asin(clamp(d.y,-1.,1.))/3.141592654,.0,1.));
  vec3 clouds=texture2D(thamesSky,riverUV).rgb;
  vec3 overcast=mix(vec3(.57,.63,.66),clouds*vec3(.86,.91,.94),smoothstep(-.05,.14,d.y));
  gl_FragColor=vec4(mix(clearSky,overcast,river),1.);"""),
    ("uniforms.strokePoints={value:wakePoints};", "uniforms.river=river;uniforms.strokePoints={value:wakePoints};"),
    (" let hud=null", """ let thames=null,thamesStart=0;
 function setLocation(value) {
  const urban=value==='thames'&&Boolean(thamesPhotos);
  if(urban===Boolean(river.value))return urban?'thames':'lake';
  if(urban&&!thames){thames=makeThames(thamesPhotos);scene.add(thames.group);}
  if(urban){thamesStart=journey.distance+65;thames.update(-65,0);}
  if(thames)thames.group.visible=urban;
  river.value=Number(urban);
  updateCameraFov();
  environment.group.visible=details.group.visible=panorama.visible=!urban;
  scene.fog.color.setHex(urban?0xb7c2c6:0xa9c9d0);
  scene.fog.density=urban?.00135:.00014;
  scene.background.setHex(urban?0xb7c2c6:0xb9d2e1);
  scene.environmentIntensity=urban?.32:.42;
  hemi.color.setHex(urban?0xd4e0e5:0xd5e1e6);
  hemi.groundColor.setHex(urban?0x655f57:0x6f6049);
  hemi.intensity=urban?1.12:.65;
  sun.color.setHex(urban?0xf3f4f4:0xffefd9);
  sun.intensity=urban?1.32:3.15;
  window.VogataSound?.setLocation(urban?'thames':'lake');
  return urban?'thames':'lake';
 }
 let hud=null"""),
    ("environment.update(journey.distance,clock);details.update(journey.distance,clock,state.running,state.course,journey.speed);",
     """if(river.value)thames.update(journey.distance-thamesStart,clock);
  else{environment.update(journey.distance,clock);details.update(journey.distance,clock,state.running,state.course,journey.speed);}"""),
    ("wildlife.update(clock,journey.distance,camera);", "if(!river.value)wildlife.update(clock,journey.distance,camera);"),
    ("if(draw)renderer.render(scene,camera);",
     """// Lake wildlife is attached directly to the scene and should be excluded from both render passes on the river.
  for(const object of wildlifeObjects)if(river.value)object.visible=false;
  if(draw)renderer.render(scene,camera);"""),
    (" const wildlife=makeWildlife", " const existingObjects=new Set(scene.children);\n const wildlife=makeWildlife"),
    ("impact:(p,v,s)=>contact.impact(p,v,s)});",
     "impact:(p,v,s)=>contact.impact(p,v,s)});\n const wildlifeObjects=scene.children.filter(object=>!existingObjects.has(object));"),
    (" function resize(){", """ function updateCameraFov(){
  camera.fov=vr?70:river.value?Math.min(89,Math.max(64,THREE.MathUtils.radToDeg(2*Math.atan(.48/camera.aspect)))):64;
  camera.updateProjectionMatrix();
 }
 function resize(){"""),
    ("camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize", "camera.aspect=w/h;updateCameraFov();renderer.setSize"),
    ("return {renderer,camera,rig,scene,boat,contact,journey,details,wildlife,waterEffects,step",
     "return {renderer,camera,rig,scene,boat,contact,journey,details,wildlife,waterEffects,thamesAvailable:Boolean(thamesPhotos),setLocation,step"),
    ("details.dispose();wildlife.dispose();", "details.dispose();wildlife.dispose();thames?.dispose();Object.values(thamesPhotos??{}).forEach(texture=>texture.dispose());"),
    (" const selected=localStorage.getItem('vogata-quality')||'3d';if(selected!=='3d'){document.body.classList.add('graphics-limited');return;}",
     """ const selector=document.getElementById('rowingLocation');
 const selected=localStorage.getItem('vogata-quality')||'3d';
 if(selector)selector.disabled=true;
 if(selected!=='3d'){
  document.body.classList.add('graphics-limited');
  const label=document.getElementById('graphicsState');
  if(label)label.textContent='Attiva la grafica dettagliata per scegliere il Tamigi.';
  return;
 }
"""),
    ("if(label)label.textContent='Grafica dettagliata · lago e barca sportiva';window.phoneScene=scene",
     """window.phoneScene=scene;
  if(label)label.textContent=scene.thamesAvailable?'Grafica dettagliata · lago e Tamigi':'Grafica dettagliata · materiali del Tamigi non disponibili';
  function selectLocation(value){
   const location=scene.setLocation(value);
   const name=document.getElementById('locationName');
   if(name)name.textContent=location==='thames'?'TAMIGI · LONDRA':'LAGO ALPINO';
   if(selector)selector.value=location;
   return location;
  }
  selectLocation(localStorage.getItem('vogata-location'));
  if(selector&&scene.thamesAvailable){
   selector.disabled=false;
   selector.addEventListener('change',()=>localStorage.setItem('vogata-location',selectLocation(selector.value)));
  }"""),
    ("canvas.remove();window.__true3d=false;", "canvas.remove();if(selector)selector.disabled=true;window.__true3d=false;"),
])

edit("water-shader.js", [
    ("uniform float journey;\\n", "uniform float journey;\\nuniform float river;\\n"),
    ("vec2 drift=vec2(time*.12,time*.08);", "vec2 drift=vec2(time*.12,time*.08);\n p.y+=river*time*.42;"),
    ("(.018*pow(.953,i))", "(.018*pow(.953,i)*mix(1.,1.24,river))"),
    ("vec3 deep=vec3(.002,.035,.041);",
     "vec3 deep=mix(vec3(.002,.035,.041),vec3(.035,.044,.040),river);"),
    ("vec3 shallow=vec3(.007,.105,.101);",
     "vec3 shallow=mix(vec3(.007,.105,.101),vec3(.083,.090,.071),river);"),
    ("vec3 directional=mix(skyReflection,distant,panoWeight);",
     "vec3 directional=mix(mix(skyReflection,distant,panoWeight),vec3(.40,.46,.49),river);"),
    ("vec3 mirror=mix(directional,reflectionSample,realMirror)*vec3(.72,.84,.87);",
     "vec3 mirror=mix(directional,reflectionSample,realMirror)*mix(vec3(.72,.84,.87),vec3(.80,.83,.80),river);"),
    ("outgoingLight+=sunColor*sparkle*.40;", "outgoingLight+=sunColor*sparkle*mix(.40,.15,river);"),
])

edit("sound.js", [
    ("volume=.55;", "volume=.55,urban=false;"),
    ("ambientGain.gain.value=.30;", "ambientGain.gain.value=urban?.13:.30;"),
    ("birdGain.gain.value=.14;", "birdGain.gain.value=urban?0:.14;"),
    (" window.VogataSound={enable,tick,immersion,setVolume,",
     """ function setLocation(location){
  urban=location==='thames';
  if(ctx){
   ambientGain.gain.setTargetAtTime(urban?.13:.30,ctx.currentTime,.25);
   birdGain.gain.setTargetAtTime(urban?0:.14,ctx.currentTime,.25);
  }
 }
 window.VogataSound={enable,tick,immersion,setVolume,setLocation,"""),
])

shutil.copyfile(SCENE_MODULE, ASSETS / SCENE_MODULE.name)
phone_assets = ROOT / "android/phone/src/main/assets"
if phone_assets.is_dir():
    for name in ("app.js", "index.html", "scene3d.js", "sound.js", "water-shader.js", SCENE_MODULE.name):
        shutil.copyfile(ASSETS / name, phone_assets / name)

media_output = ASSETS / "media/thames"
shutil.copytree(MEDIA, media_output, dirs_exist_ok=True)
if phone_assets.is_dir():
    shutil.copytree(media_output, phone_assets / "media/thames", dirs_exist_ok=True)

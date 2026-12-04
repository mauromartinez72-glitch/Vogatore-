import * as THREE from './vendor/three.module.js';
import {RGBELoader} from './vendor/RGBELoader.js';
import {Water} from './vendor/Water.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {makeBoat} from './model3d.js';
import {makeSeatedCrowd} from './people3d.js';
import {half,rim,bladeCamber} from './lake-model.js';
import {makeEnvironment,terrain} from './environment3d.js';
import {riverProfiles} from './thames-route.js';
import {makeBridgeRoute} from './river-navigation3d.js';
import {makeWildlife} from './wildlife3d.js';
import {makeRiverLife} from './river-life.js';
import {loadPhotoAssets} from './photo-assets.js';
import {makeLakeDetails} from './lake-details.js';
import {makeWaterEffects} from './water-effects3d.js';
import {WaterContact, CONTACT_LIMIT} from './water-contact.js';
import {configureWaterShader} from './water-shader.js';
import {PhotoLens,refineMaterials} from './photo-lens.js';
import {makeCityShadow,enableCityShadows} from './city-shadows.js';
const here=new URL('./',import.meta.url);
function lakeSurface(){
 const v=[],ind=[];function quad(x0,x1,z0,z1,x2=x0,x3=x1){let i=v.length/3;v.push(x0,-z0,0,x1,-z0,0,x3,-z1,0,x2,-z1,0);ind.push(i,i+2,i+1,i,i+3,i+2);}
 const R=4500;quad(-R,R,-R,-.02);quad(-R,R,4.52,R);
 function width(z){if(z<0||z>4.5)return 0;let h=rim(z)/.70;return half(z)*Math.sqrt(Math.max(0,1-h*h));}
 for(let j=0;j<228;j++){const z0=-.02+j*4.54/228,z1=-.02+(j+1)*4.54/228,a=Math.max(0,width(z0)-.012),b=Math.max(0,width(z1)-.012);quad(-R,-a,z0,z1,-R,-b);quad(a,R,z0,z1,b,R);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ind);g.computeVertexNormals();return g;
}
// Paris cumulus field baked once on the CPU (double precision) into a tiling texture:
// phones that run fragment shaders at reduced precision turned the procedural noise into blocks.
// R: base shapes (lattice 16 per tile), G: detail (lattice 64 per tile). Octaves step through the
// integer matrix [[2,1],[-1,2]] (x2.24, rotated) so the field tiles exactly and shows no grid.
function bakeCloudField(size=1024){
 const hash=new Float32Array(4096);let seed=1234567;for(let i=0;i<4096;i++){seed=(seed*1103515245+12345)>>>0;hash[i]=(seed>>>8)/16777216;}
 const noise=(x,y,n)=>{const ix=Math.floor(x),iy=Math.floor(y);let fx=x-ix,fy=y-iy;fx=fx*fx*fx*(fx*(fx*6-15)+10);fy=fy*fy*fy*(fy*(fy*6-15)+10);
  const m=(v)=>((v%n)+n)%n,h=(a,b)=>hash[(m(a)*67+m(b)*4093)&4095];
  const a=h(ix,iy),b=h(ix+1,iy),c=h(ix,iy+1),d=h(ix+1,iy+1);return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy;};
 const fbm=(u,v,n,oct)=>{let x=u*n,y=v*n,a=.5,s=0;for(let k=0;k<oct;k++){s+=a*noise(x+k*.37,y+k*.71,n);const nx=2*x+y,ny=-x+2*y;x=nx;y=ny;a*=.5;}return s;};
 const data=new Uint8Array(size*size*4);
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){const u=i/size,v=j/size,o=(j*size+i)*4;
  data[o]=Math.round(255*Math.min(1,fbm(u,v,16,5)));data[o+1]=Math.round(255*Math.min(1,fbm(u,v,64,3)+.047));data[o+2]=0;data[o+3]=255;}
 const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat,THREE.UnsignedByteType);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
}
// VR: bake the fixed parts of a model into one mesh per material, so each eye draws far fewer objects.
// Nodes whose visibility is toggled (sport/standard trim) and moving parts keep their own meshes.
const sigCache=new WeakMap();
function materialSignature(m){if(sigCache.has(m))return sigCache.get(m);const parts=[m.type,m.onBeforeCompile?String(m.onBeforeCompile):'',m.customProgramCacheKey?m.customProgramCacheKey():''];
 for(const k of Object.keys(m).sort()){if(k==='uuid'||k==='name'||k==='id'||k==='version'||k[0]==='_')continue;const v=m[k];
  if(v==null||typeof v==='boolean'||typeof v==='number'||typeof v==='string')parts.push(k+'='+v);else if(v.isColor)parts.push(k+'=#'+v.getHexString());else if(v.isTexture)parts.push(k+'=T'+v.uuid);else if(v.isVector2||v.isVector3||v.isEuler)parts.push(k+'='+v.toArray().join(','));else if(k==='userData')parts.push(k+'='+JSON.stringify(v));}
 const sig=parts.join(';');sigCache.set(m,sig);return sig}
function mergeStatic(root,{moving=[],toggles=new Map()}={}){
 // toggles: node -> class name; meshes below a toggle are merged per class and shown or hidden together.
 root.updateMatrixWorld(true);const skip=new Set();
 for(const m of moving)m.traverse(n=>skip.add(n));
 const buckets=new Map(),classOf=n=>{for(let q=n;q&&q!==root;q=q.parent)if(toggles.has(q))return toggles.get(q);return ''};
 root.traverse(n=>{if(!n.isMesh||n.isInstancedMesh||n.isSkinnedMesh||skip.has(n)||n.children.length||Array.isArray(n.material)||n.morphTargetInfluences)return;
  for(let q=n;q&&q!==root;q=q.parent)if(!q.visible&&!toggles.has(q))return;
  const g=n.geometry,cls=classOf(n),key=[cls,materialSignature(n.material),n.renderOrder,n.castShadow,n.receiveShadow,!!g.index,Object.keys(g.attributes).sort().join(',')].join('|');
  if(!buckets.has(key))buckets.set(key,{cls,list:[]});buckets.get(key).list.push(n)});
 const made=[];const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),mat=new THREE.Matrix4();
 for(const {cls,list} of buckets.values()){if(list.length<2)continue;
  const geos=list.map(n=>{const c=n.geometry.clone();for(const k of Object.keys(c.morphAttributes))delete c.morphAttributes[k];c.applyMatrix4(mat.multiplyMatrices(inv,n.matrixWorld));return c});
  const merged=mergeGeometries(geos,false);geos.forEach(c=>c.dispose());if(!merged)continue;
  const first=list[0],mesh=new THREE.Mesh(merged,first.material);mesh.name=(first.name||'parti')+' (unite)';mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;mesh.renderOrder=first.renderOrder;mesh.layers.mask=first.layers.mask;mesh.userData.cls=cls;
  root.add(mesh);made.push(mesh);for(const n of list)n.removeFromParent()}
 return made;
}
export async function buildScene(canvas,{vr=false,routes=null,vrPanel=null,onPanelSelect=null,manual=false,previewWildlife=false,onFrame=null,onStatus=()=>{}}={}){
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,stencil:!vr,logarithmicDepthBuffer:!vr,alpha:false,powerPreference:'high-performance'});
 const maxPixelRatio=Math.min(devicePixelRatio||1,vr?1:2);let renderScale=maxPixelRatio;renderer.setPixelRatio(renderScale);renderer.setSize(canvas.clientWidth||innerWidth,canvas.clientHeight||innerHeight,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.xr.enabled=vr;renderer.shadowMap.enabled=!vr;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 let lensWanted=true;try{lensWanted=localStorage.getItem('vogata-lens')!=='off'}catch(e){}
 let lens=null;if(!vr&&lensWanted){try{lens=new PhotoLens(renderer)}catch(e){console.warn('Resa fotografica non disponibile:',e);lens=null}}
 const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0xa9c9d0,.00009);scene.background=new THREE.Color(0xb9d2e1);
 const camera=new THREE.PerspectiveCamera(vr?70:64,(canvas.clientWidth||innerWidth)/(canvas.clientHeight||innerHeight),vr?.2:.25,vr?3400:9000);camera.layers.enable(1);
 const rig=new THREE.Group();rig.position.set(0,0,0);rig.add(camera);scene.add(rig);
 camera.position.set(0,1.28,-.18);camera.lookAt(0,.90,5);
 const hemi=new THREE.HemisphereLight(0xd5e1e6,0x6f6049,.65);scene.add(hemi);const sun=new THREE.DirectionalLight(0xffefd9,3.15);sun.position.set(22,30,23);sun.castShadow=!vr;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-4,right:4,top:5,bottom:-5,near:.5,far:65});sun.shadow.bias=-.0003;sun.shadow.normalBias=.0025;sun.target.position.set(0,0,4);scene.add(sun,sun.target);
 const cityShadow=vr?null:makeCityShadow(scene,sun);
 const hdr=await new RGBELoader().loadAsync(new URL('media/lake-light.hdr',here).href);hdr.mapping=THREE.EquirectangularReflectionMapping;
 const pmrem=new THREE.PMREMGenerator(renderer);const env=pmrem.fromEquirectangular(hdr);scene.environment=env.texture;scene.environmentIntensity=.42;
 // Photographic sky only: its hills are cropped out. Actual banks still move in 3D.
 const photos=await loadPhotoAssets();
 const riverRoutes=new Map((await Promise.all(Object.keys(riverProfiles).filter(key=>!routes||routes.includes(key)).map(async key=>{
  try{return [key,await makeBridgeRoute(key,{vr})];}
  catch(error){console.warn('Materiali dello scenario '+key+':',error);return null;}
 }))).filter(Boolean));
 const skyClock={value:0},river={value:0},londonLight={value:0};
 photos.sky.wrapS=THREE.RepeatWrapping;
 const cloudField=bakeCloudField();
 const sky=new THREE.Mesh(new THREE.SphereGeometry(vr?3200:7800,32,16),new THREE.ShaderMaterial({uniforms:{cloudField:{value:cloudField},skyPhoto:{value:photos.sky},urbanSky:{value:riverRoutes.get('seine')?.sky??photos.sky},skyClock,river,londonLight},side:THREE.BackSide,depthWrite:false,vertexShader:`varying vec3 skyPosition;void main(){skyPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
 uniform sampler2D skyPhoto;uniform sampler2D urbanSky;uniform sampler2D cloudField;uniform float skyClock,river,londonLight;varying vec3 skyPosition;
 void main(){
  vec3 d=normalize(skyPosition);
  vec2 uv=vec2(atan(d.z,d.x)/6.283185307+.5+skyClock*.000015,.50+asin(max(0.,d.y))/3.141592654);
  vec3 clearSky=mix(vec3(.28,.48,.60),vec3(.045,.23,.43),pow(max(0.,d.y),.55));
  vec3 cloudPhoto=texture2D(skyPhoto,uv).rgb;
  clearSky=mix(clearSky,cloudPhoto,.62*smoothstep(.02,.18,d.y));
  vec2 cityUV=vec2(atan(d.z,d.x)/6.283185307+.36,clamp(.10+max(0.,d.y)*1.44,0.,1.));
  vec3 clouds=texture2D(urbanSky,cityUV).rgb;
  vec3 horizon=mix(vec3(.54,.44,.34),vec3(.48,.49,.48),londonLight);
  float luminance=dot(clouds,vec3(.2126,.7152,.0722));
  clouds=mix(clouds,vec3(luminance),.14);
  clouds=mix(clouds,horizon,.11);
  vec3 citySky=mix(horizon,clouds,smoothstep(-.04,.082,d.y));
  // Paris: clear blue sky with a few fair-weather cumulus, drawn in perspective on a cloud layer.
  vec3 parisSky=citySky;
  if(river>.5&&londonLight<.5){
   float e=max(d.y,0.);
   vec3 zenith=vec3(.040,.135,.42),horizonBlue=vec3(.46,.60,.76);
   vec3 sunDir=normalize(vec3(26.,19.,13.));
   float sunAmt=max(dot(d,sunDir),0.);
   parisSky=mix(horizonBlue,zenith,pow(e,.48));
   parisSky+=vec3(1.,.86,.66)*(.10*pow(sunAmt,8.)+.5*pow(sunAmt,256.));
   // Cloud layer at a fixed altitude: x/z over height gives true perspective foreshortening.
   vec2 q=d.xz/(e+.06)*.42+vec2(mod(skyClock*.0016,16./1.1),mod(skyClock*.0005,16./1.1));
   float c=texture2D(cloudField,q*(1.1/16.)).r;
   float detail=texture2D(cloudField,(q*4.3+3.1)*(1./64.)).g;
   float dens=smoothstep(.525,.645,c*.84+detail*.24);
   // Lit from the sun side: sample toward the sun, thinner there means brighter.
   vec2 sunStep=normalize(sunDir.xz)*.09;
   float toward=smoothstep(.525,.645,texture2D(cloudField,(q+sunStep)*(1.1/16.)).r*.84+texture2D(cloudField,((q+sunStep)*4.3+3.1)*(1./64.)).g*.24);
   float lit=clamp(.95-(toward-dens)*1.3-smoothstep(.6,1.,dens)*.15,0.,1.);float core=smoothstep(.645,.765,c*.84+detail*.24);lit*=1.-.35*core;
   vec3 base=vec3(.42,.47,.56),top=vec3(1.06,1.03,.98);
   vec3 cloud=mix(base,top,lit);
   cloud+=vec3(1.,.9,.75)*pow(sunAmt,6.)*(1.-dens)*.6;
   float far=smoothstep(.0,.05,e);
   dens*=far*(1.-.25*smoothstep(.6,1.,e));
   parisSky=mix(parisSky,mix(cloud,horizonBlue*1.1,.55*(1.-smoothstep(.0,.25,e))),dens*.97);
   parisSky=mix(horizonBlue*1.04,parisSky,smoothstep(-.02,.06,d.y));
  }
  gl_FragColor=vec4(mix(clearSky,mix(parisSky,citySky,londonLight),river),1.);
  #include <colorspace_fragment>
 }
 `}));sky.material.toneMapped=false;scene.add(sky);
 // Distant photographic backdrop, with no baked foreground water. It stays fixed during the journey and is visible in the live mirror pass.
 const mountainPhoto=await new THREE.TextureLoader().loadAsync(new URL('media/reference-mountains.jpg',here).href);mountainPhoto.colorSpace=THREE.SRGBColorSpace;
 const panoW=3100,panoH=0.69*panoW*mountainPhoto.image.height/mountainPhoto.image.width;
 // Continuous cylindrical backdrop: mirrored photographic extensions outside
 // the frontal field, with an upper fade into the sky. No exposed side edges.
 mountainPhoto.wrapS=THREE.MirroredRepeatWrapping;
 const radius=1285,coverAngle=Math.PI/2,pv=[],pu=[],pi=[];
 for(let i=0;i<=256;i++){const theta=-Math.PI+i/256*Math.PI*2;for(let j=0;j<=1;j++){
  pv.push(Math.sin(theta)*radius,j*panoH-4,Math.cos(theta)*radius);pu.push(.5-theta/coverAngle,j);
  if(i<256&&j===0){const k=i*2;pi.push(k,k+2,k+1,k+1,k+2,k+3);}
 }}
 const panoramaGeo=new THREE.BufferGeometry();panoramaGeo.setAttribute('position',new THREE.Float32BufferAttribute(pv,3));panoramaGeo.setAttribute('uv',new THREE.Float32BufferAttribute(pu,2));panoramaGeo.setIndex(pi);panoramaGeo.computeVertexNormals();
 const panoMat=new THREE.MeshBasicMaterial({map:mountainPhoto,side:THREE.DoubleSide,fog:false,toneMapped:false,transparent:true,depthWrite:false});
 panoMat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.a*=1.-smoothstep('+(vr?'.75':'.85')+',1.,vMapUv.y);\n// Wet, shaded contact where the far shore meets the lake.\ndiffuseColor.rgb*=1.-.28*(1.-smoothstep(.0,.014,vMapUv.y));');};panoMat.customProgramCacheKey=()=> 'curved-lake-panorama-shore'+(vr?'-vr':'');
 const panorama=new THREE.Mesh(panoramaGeo,panoMat);panorama.name='Fondale fotografico curvo';scene.add(panorama);

 const environment=makeEnvironment(photos,{vr});scene.add(environment.group);const journey=new globalThis.VogataWorld.Journey();
 const normals=await new THREE.TextureLoader().loadAsync(new URL('media/water-normal.jpg',here).href);normals.wrapS=normals.wrapT=THREE.RepeatWrapping;
 const water=new Water(lakeSurface(),{textureWidth:vr?512:1024,textureHeight:vr?512:768,shouldRender:vr?(cam=>mirrorWanted(cam)):null,waterNormals:normals,sunDirection:sun.position.clone().normalize(),sunColor:0xfff5e7,waterColor:0x145a80,distortionScale:.12,alpha:1,fog:true,obliqueClip:false});water.rotation.x=-Math.PI/2;water.material.transparent=false;water.material.depthWrite=true;
 // Physically plausible Fresnel for water (IOR 1.333), calm normals and world-space advection.
 const uniforms=water.material.uniforms;uniforms.boatInverse={value:new THREE.Matrix4()};uniforms.journey={value:0};uniforms.rowSpeed={value:0};uniforms.waterSky={value:photos.sky};uniforms.lakePanorama={value:mountainPhoto};uniforms.panoramaSize={value:new THREE.Vector3(panoW,panoH,1285)};uniforms.panoramaAngle={value:coverAngle};
 const contact=new WaterContact();const wakePoints=Array.from({length:CONTACT_LIMIT},()=>new THREE.Vector4());const wakeDirections=Array.from({length:CONTACT_LIMIT},()=>new THREE.Vector4());
 uniforms.river=river;uniforms.londonLight=londonLight;uniforms.bridgeShade={value:new THREE.Vector2(10000,0)};uniforms.strokePoints={value:wakePoints};uniforms.strokeDirections={value:wakeDirections};
 water.material.fragmentShader=configureWaterShader(water.material.fragmentShader);scene.add(water);
 const boat=await makeBoat();boat.group.traverse(n=>{if(n.isMesh)n.receiveShadow=true;});scene.add(boat.group);
 // Ghost boat: your best previous session, translucent, rowing in the next lane.
 const ghost=await makeBoat();ghost.setSport(false);const ghostRoot=new THREE.Group();ghostRoot.add(ghost.group);{const rower=makeSeatedCrowd([{x:0,y:.30,z:3.2,facing:-1}],{seed:11,fill:1});if(rower)ghostRoot.add(rower);}
 ghostRoot.traverse(n=>{if(!n.isMesh)return;n.castShadow=false;n.receiveShadow=false;n.renderOrder=3;const tint=m=>{m=m.clone();m.transparent=true;m.opacity=.62;m.depthWrite=false;if(m.color)m.color.lerp(new THREE.Color(0x9fe6ff),.55);if('emissive' in m){m.emissive=new THREE.Color(0x3fb6dc);m.emissiveIntensity=.55}if('envMapIntensity' in m)m.envMapIntensity=.6;return m};n.material=Array.isArray(n.material)?n.material.map(tint):tint(n.material)});
 if(vr){for(const b of [boat,ghost]){const before=new Map();b.setSport(false);b.group.traverse(n=>before.set(n,n.visible));b.setSport(true);const toggles=new Map();b.group.traverse(n=>{if(n.visible!==before.get(n))toggles.set(n,before.get(n)?'std':'sport')});b.setSport(false);
   const moving=b.oars.flatMap(o=>[o.loom,o.handle,o.collar,o.blade].filter(Boolean)),made=mergeStatic(b.group,{moving,toggles}),set=b.setSport;
   b.setSport=active=>{set(active);for(const m of made)if(m.userData.cls)m.visible=m.userData.cls===(active?'sport':'std')};b.setSport(false);}
  mergeStatic(ghostRoot,{moving:[ghost.group]});}
 ghostRoot.visible=false;scene.add(ghostRoot);const ghostPose={angle:0,height:0,feather:0,drive:false};let ghostPhase=0;
 for(const route of riverRoutes.values()){scene.add(route.group);if(cityShadow)enableCityShadows(route.group,{skip:o=>o.material.transparent||!o.material.isMeshStandardMaterial||(o.material.userData.needsCenter&&!o.material.vertexColors)});}
 const filmTexture=await new THREE.TextureLoader().loadAsync(new URL('media/water-film-v6.png',here).href);filmTexture.colorSpace=THREE.SRGBColorSpace;filmTexture.repeat.x=-1;filmTexture.offset.x=1;const waterEffects=makeWaterEffects(scene,boat,{filmTexture});
 const detailWood=boat.group.children.find(n=>n.isMesh&&n.material?.map)?.material.map||photos.wood;
 const details=makeLakeDetails({...photos,wood:detailWood},terrain,{vr});scene.add(details.group);
 const existingObjects=new Set(scene.children);
 const wildlife=makeWildlife(photos,scene,{preview:previewWildlife,seed:previewWildlife?1731:(Math.random()*0x100000000)>>>0,impact:(p,v,s)=>contact.impact(p,v,s)});
 const wildlifeObjects=scene.children.filter(object=>!existingObjects.has(object));
 const trafficWakes=Array.from({length:5},()=>new THREE.Vector4());
 uniforms.trafficWakes={value:trafficWakes};
 const riverLife=riverRoutes.size?await makeRiverLife(scene).catch(error=>{
  console.warn('Fauna e traffico fluviale:',error);
  return null;
 }):null;
 let location='lake',activeRoute=null,routeStart=0,routeSession=null;
 function setLocation(value) {
  const next=riverRoutes.get(value)??null;
  if(next===activeRoute)return location;
  if(activeRoute)activeRoute.group.visible=false;
  activeRoute=next;
  location=next?value:'lake';
  riverLife?.setLocation(location);
  const urban=Boolean(next);
  if(next){
   routeStart=journey.distance;
   routeSession=window.lakeState?.sessionId??null;
   next.update(0,camera.aspect);
   next.group.visible=true;
   sky.material.uniforms.urbanSky.value=next.sky;
  }
  river.value=Number(urban);
  lens?.setPreset(location);refineMaterials(scene,renderer);
  const london=location==='thames';
  londonLight.value=Number(london);
  boat.setSport(urban);ghost.setSport(urban);
  uniforms.bridgeShade.value.set(10000,0);
  camera.lookAt(0,urban?1.18:.90,5);
  updateCameraFov();
  environment.group.visible=details.group.visible=panorama.visible=!urban;
  scene.fog.color.setHex(urban?(london?0xa9b0b1:0xb3c2d1):0xa9c9d0);
  scene.fog.density=urban ? (london?.0028:.0019) : .00014;
  scene.background.setHex(urban?(london?0xb7c2c6:0x9fbbd8):0xb9d2e1);
  scene.environmentIntensity=urban?(london?.47:.42):.42;
  hemi.color.setHex(urban?(london?0xcbd4dc:0xc9d8ea):0xd5e1e6);
  hemi.groundColor.setHex(urban?(london?0x6f726e:0x736a5a):0x6f6049);
  hemi.intensity=urban?(london?1.24:.86):.65;
  sun.color.setHex(urban?(london?0xe9e9e3:0xfff0dc):0xffefd9);
  sun.intensity=urban?(london?.85:3.0):3.15;
  // Paris: a lower afternoon sun, so the city and its monuments throw long shadows across the river.
  if(urban&&!london)sun.position.set(26,19,17);else sun.position.set(22,30,23);
  water.material.uniforms.sunDirection.value.copy(sun.position).normalize();
  // Sunny Paris: the whole city casts shadows; overcast London keeps soft, shadowless light.
  cityShadow?.setEnabled(urban&&!london);
  window.VogataSound?.setLocation(location);
  return location;
 }
 let hud=null,setHUD=()=>{};
 // Quest profile: mirror throttling, adaptive detail, a cockpit panel and controller rays.
 let frameNo=0,mirrorFrame=-1,mirrorEvery=1,vrLevel=3,vrFrames=0,vrBudget=0,vrGood=0;const vrFailed=[0,0,0,0];
 function mirrorWanted(cam){if(!renderer.xr.isPresenting)return true;if(mirrorEvery<=0)return mirrorFrame<0&&(mirrorFrame=frameNo,true);if(mirrorFrame===frameNo)return false;if(mirrorFrame>=0&&frameNo-mirrorFrame<mirrorEvery)return false;mirrorFrame=frameNo;return true}
 function applyVRLevel(level){vrLevel=Math.max(0,Math.min(3,level));mirrorEvery=[0,3,2,1][vrLevel];for(const route of riverRoutes.values())route.setDetail?.(vrLevel);sprayMesh.visible=vrLevel>=1;try{renderer.xr.setFoveation(vrLevel>=3?.5:1)}catch(e){}}
 function adaptVR(elapsed){vrFrames++;vrBudget+=elapsed;if(vrFrames<90)return;const avg=vrBudget/vrFrames,target=1/(renderer.xr.getSession()?.frameRate||72);vrFrames=0;vrBudget=0;
  if(avg>target*1.12&&vrLevel>0){vrFailed[vrLevel]++;vrGood=0;applyVRLevel(vrLevel-1);}
  else if(avg<target*1.03){vrGood++;if(vrGood>=8&&vrLevel<3&&vrFailed[vrLevel+1]<2){vrGood=0;applyVRLevel(vrLevel+1);}}else vrGood=0;}
 const raycaster=new THREE.Raycaster(),rayMatrix=new THREE.Matrix4(),controllers=[];
 if(vr&&vrPanel){const tex=new THREE.CanvasTexture(vrPanel);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;const w=.78,h=w*vrPanel.height/vrPanel.width;
  hud=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false}));hud.renderOrder=20;hud.name='Pannello VR';
  // A rowing-monitor panel just past the footstretcher, tilted up towards the eyes.
  hud.position.set(0,.80,1.62);hud.rotation.set(-.55,Math.PI,0,"YXZ");scene.add(hud);setHUD=()=>{tex.needsUpdate=true};
  const lineGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]);
  for(let i=0;i<2;i++){const c=renderer.xr.getController(i);const line=new THREE.Line(lineGeo,new THREE.LineBasicMaterial({color:0x9ff0ff,transparent:true,opacity:.75}));line.scale.z=3;c.add(line);rig.add(c);controllers.push(c);
   c.addEventListener('select',()=>{c.updateMatrixWorld();rayMatrix.identity().extractRotation(c.matrixWorld);raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);raycaster.ray.direction.set(0,0,-1).applyMatrix4(rayMatrix);const hit=raycaster.intersectObject(hud,false)[0];if(hit&&hit.uv)onPanelSelect?.(hit.uv.x,1-hit.uv.y);});}}
 function pointerHits(){if(!hud)return;for(const c of controllers){const line=c.children[0];if(!line)continue;rayMatrix.identity().extractRotation(c.matrixWorld);raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);raycaster.ray.direction.set(0,0,-1).applyMatrix4(rayMatrix);const hit=raycaster.intersectObject(hud,false)[0];line.scale.z=hit?hit.distance:3;line.material.opacity=hit?.95:.35;}}
 // Place the seated rower's head at the camera spot of the boat, facing the stern.
 const headTarget=new THREE.Vector3(0,1.28,-.18),headEuler=new THREE.Euler(0,0,0,'YXZ');
 function recenter(){const p=camera.position.clone();headEuler.setFromQuaternion(camera.quaternion);const yaw=Math.PI-headEuler.y;rig.rotation.set(0,yaw,0);rig.position.copy(headTarget).sub(p.applyAxisAngle(new THREE.Vector3(0,1,0),yaw));rig.updateMatrixWorld(true)}
 let needRecenter=false;

 // Shared instanced spray pool. Drops are small, lit, elongated in flight, not opaque white balls.
 const sprayMaterial=new THREE.MeshPhysicalMaterial({color:0xebf9f8,roughness:.025,metalness:0,clearcoat:.25,ior:1.333,transparent:true,opacity:.82,depthWrite:false,envMapIntensity:1.1});
 sprayMaterial.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`#include <opaque_fragment>
  float dropRim=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.);
  float dropGlint=smoothstep(.9,2.,max(max(gl_FragColor.r,gl_FragColor.g),gl_FragColor.b));gl_FragColor.a*=clamp(.03+.35*dropRim+.55*dropGlint,0.,1.);`);};sprayMaterial.customProgramCacheKey=()=> 'clear-water-droplets-Q';
 const sprayMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),sprayMaterial,220);sprayMesh.renderOrder=4;
 sprayMesh.count=0;sprayMesh.frustumCulled=false;scene.add(sprayMesh);const sprayDummy=new THREE.Object3D();const sprayAxis=new THREE.Vector3(),sprayUp=new THREE.Vector3(0,1,0);
 let clock=0,phase=0,lastStroke=0,last=0;
 const smooth={angle:.52,height:.19,feather:Math.PI/2,drive:false};
 let disposed=false,qualityFrames=0,qualityBudget=0;
 function frame(ms,xrFrame,manualDt=null,draw=true){if(disposed)return;const t=ms/1000,elapsed=manualDt??(last?Math.min(.25,Math.max(0,t-last)):1/60),dt=Math.min(.05,elapsed);last=t;clock+=elapsed;skyClock.value=clock;frameNo++;
  if(vr&&renderer.xr.isPresenting){if(needRecenter&&camera.position.lengthSq()>0){needRecenter=false;recenter();}if(!manual)adaptVR(elapsed);pointerHits();}
  if(!manual&&!vr&&dt>0){qualityFrames++;qualityBudget+=elapsed;if(qualityFrames>=180){const average=qualityBudget/qualityFrames;let next=renderScale;
   if(average>.026&&renderScale>1)next=Math.max(1,renderScale*.85);
   else if(average<.018&&renderScale<maxPixelRatio)next=Math.min(maxPixelRatio,renderScale*1.08);
   if(Math.abs(next-renderScale)>.02){renderScale=next;renderer.setPixelRatio(renderScale);}qualityFrames=0;qualityBudget=0;}}

  const state=window.lakeState||{};onFrame?.({ms,dt,xrFrame,renderer,camera,rig,state,setHUD});
  const distanceDelta=journey.update(elapsed,state.running,state.visualSpeed??state.speed);if(activeRoute){
   if(state.running&&state.sessionId&&state.sessionId!==routeSession){
    routeStart=journey.distance-distanceDelta;
    routeSession=state.sessionId;
   }
   const position=activeRoute.update(journey.distance-routeStart,camera.aspect,clock);
   uniforms.bridgeShade.value.set(position.axial,position.halfDepth);
   riverLife?.update(elapsed,journey.distance-routeStart,camera,trafficWakes);
  }
  else{riverLife?.update(0,0,camera,trafficWakes);environment.update(journey.distance,clock);details.update(journey.distance,clock,state.running,state.course,journey.speed);}uniforms.journey.value=journey.distance;uniforms.rowSpeed.value=Math.min(1,journey.speed/2);
  const active=state.running&&state.cadence>0;if(active){phase+=elapsed*state.cadence/60;if(state.strokeAt&&state.strokeAt!==lastStroke){phase=0;lastStroke=state.strokeAt}}
  const propulsion=Math.min(1,journey.speed/2);
  if(!vr){
   camera.position.x=Math.sin(phase*Math.PI*2)*.018*propulsion;
   camera.position.y=1.28+Math.sin(phase*Math.PI*4)*.009*propulsion;
  }
  let target=window.RowingGeometry.pose(phase,active);
  if(active&&state.cameraMode&&state.motion&&Date.now()-state.motionAt<700&&state.motion.calibrated&&state.motion.quality>.15){const drive=state.motion.direction<0,sweep=1-state.motion.position;target={angle:.68-1.3*sweep,height:drive?-.11:.19,feather:drive?0:Math.PI/2,drive}}
  const k=1-Math.exp(-dt*14);for(const key of ['angle','height','feather'])smooth[key]+=(target[key]-smooth[key])*k;smooth.drive=target.drive;
  boat.group.position.y=Math.sin(clock*1.2)*.007;boat.group.rotation.z=Math.sin(clock*.8)*.004;boat.group.updateMatrixWorld(true);uniforms.boatInverse.value.copy(boat.group.matrixWorld).invert();
  boat.update(smooth,dt);boat.group.updateMatrixWorld(true);
  {const g=state.ghost;const show=!!g&&state.running!==undefined&&g.gap>-25&&g.gap<320;ghostRoot.visible=show;
   if(show){ghostPhase+=elapsed*(g.cad||22)/60;const gp=window.RowingGeometry.pose(ghostPhase,state.running);const gk=1-Math.exp(-dt*14);for(const key of ['angle','height','feather'])ghostPose[key]+=(gp[key]-ghostPose[key])*gk;ghostPose.drive=gp.drive;
    const lane=activeRoute?4.2:3.2;ghostRoot.position.set(lane,Math.sin(clock*1.3+1)*.007,g.gap);ghostRoot.rotation.z=Math.sin(clock*.9+2)*.004;ghost.update(ghostPose,dt);}}
  camera.updateWorldMatrix(true,false);
  const blades=boat.oars.map(o=>{
   // Sample actual blade geometry after rotation, including feathering and boat roll.
   const local=new THREE.Vector3();let below=0,n=0,x=0,z=0,minY=Infinity,lowX=0,lowZ=0;
   for(const point of o.samplePoints){local.copy(point).applyMatrix4(o.blade.matrixWorld);if(local.y<minY){minY=local.y;lowX=local.x;lowZ=local.z;}n++;if(local.y<=0){below++;x+=local.x;z+=local.z;}}
   local.set(.26,0,bladeCamber(.26,0)).applyMatrix4(o.blade.matrixWorld);
   return {x:below?x/below:local.x,z:below?z/below:local.z,y:local.y,cx:local.x,cz:local.z,wet:below/n,minY,lowX,lowZ,pan:THREE.MathUtils.clamp(local.clone().project(camera).x,-.85,.85)};
  });const wet=active&&blades.some(b=>b.wet>.05);
  contact.update(dt,distanceDelta,blades,active);waterEffects.update({dt,time:clock,advance:distanceDelta,blades,active});if(!river.value)wildlife.update(clock,journey.distance,camera);contact.writeUniforms(wakePoints,wakeDirections);
  sprayMesh.count=contact.drops.length;for(let i=0;i<contact.drops.length;i++){const d=contact.drops[i];sprayDummy.position.set(d.x,d.y,d.z);sprayAxis.set(d.vx,d.vy,d.vz).normalize();sprayDummy.quaternion.setFromUnitVectors(sprayUp,sprayAxis);sprayDummy.scale.set(d.radius,d.radius*(1+Math.min(2,Math.hypot(d.vx,d.vy,d.vz)*1.2)),d.radius);sprayDummy.updateMatrix();sprayMesh.setMatrixAt(i,sprayDummy.matrix);}sprayMesh.instanceMatrix.needsUpdate=true;
  water.material.uniforms.time.value=clock*.95;water.position.z=0;
  window.VogataSound?.immersion(blades,active,clock);
  // Lake wildlife is attached directly to the scene and should be excluded from both render passes on the river.
  for(const object of wildlifeObjects)if(river.value)object.visible=false;
  if(draw){if(lens)lens.render(scene,camera,clock);else renderer.render(scene,camera);}
 }
 function updateCameraFov(){
  camera.fov=vr?70:river.value?Math.min(89,Math.max(64,THREE.MathUtils.radToDeg(2*Math.atan(.48/camera.aspect)))):64;
  camera.updateProjectionMatrix();
 }
 function resize(){if(!renderer.xr.isPresenting){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;camera.aspect=w/h;updateCameraFov();renderer.setSize(w,h,false)}}
 refineMaterials(scene,renderer);addEventListener('resize',resize);if(!manual)renderer.setAnimationLoop(frame);onStatus('ready');
 return {lens,renderer,camera,rig,scene,boat,contact,journey,details,wildlife,riverLife,waterEffects,locations:['lake',...riverRoutes.keys()],setLocation,step(dt=1/30,draw=true){renderer.setAnimationLoop(null);frame((last+dt)*1000,null,dt,draw);},dispose(){disposed=true;renderer.setAnimationLoop(null);removeEventListener('resize',resize);details.dispose();wildlife.dispose();riverLife?.dispose();for(const route of riverRoutes.values())route.dispose();waterEffects.dispose();filmTexture.dispose();lens?.dispose();renderer.dispose();env.dispose();pmrem.dispose();hdr.dispose()},async enterVR({scale=.9}={}){const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']});rig.rotation.y=Math.PI;camera.position.set(0,0,0);try{renderer.xr.setFramebufferScaleFactor(scale)}catch(e){}renderer.xr.setReferenceSpaceType('local-floor');await renderer.xr.setSession(session);try{if(session.supportedFrameRates&&session.updateTargetFrameRate)await session.updateTargetFrameRate(72)}catch(e){}applyVRLevel(3);vrFailed.fill(0);needRecenter=true;session.addEventListener('end',()=>{rig.rotation.set(0,0,0);rig.position.set(0,0,0);camera.position.set(0,1.28,-.18);camera.lookAt(0,.90,5)});return session},recenter(){needRecenter=true},setPanel(){setHUD()},setVRLevel:applyVRLevel,get vrLevel(){return vrLevel},get frameNo(){return frameNo}};
}
async function startPhone(){const canvas=document.getElementById('scene3d');if(!canvas)return;
 const selector=document.getElementById('rowingLocation');
 const selected=localStorage.getItem('vogata-quality')||'3d';
 if(selector)selector.disabled=true;
 if(selected!=='3d'){
  document.body.classList.add('graphics-limited');
  const label=document.getElementById('graphicsState');
  if(label)label.textContent='Attiva la grafica dettagliata per scegliere un percorso fluviale.';
  return;
 }

 try{const scene=await buildScene(canvas);window.__true3d=true;document.body.classList.add('true3d');const label=document.getElementById('graphicsState');window.phoneScene=scene;
  if(label)label.textContent=scene.locations.length>1?'Grafica dettagliata · scenari disponibili':'Grafica dettagliata · materiali dei fiumi non disponibili';
  function selectLocation(value){
   const location=scene.setLocation(value);
   const name=document.getElementById('locationName');
   if(name)name.textContent=(riverProfiles[location]?.label??'Lago alpino').toLocaleUpperCase('it-IT');
   if(selector)selector.value=location;
   return location;
  }
  selectLocation(localStorage.getItem('vogata-location'));
  if(selector&&scene.locations.length>1){
   for(const option of selector.options)option.disabled=!scene.locations.includes(option.value);
   selector.disabled=false;
   selector.addEventListener('change',()=>localStorage.setItem('vogata-location',selectLocation(selector.value)));
  }}
 catch(e){canvas.remove();if(selector)selector.disabled=true;window.__true3d=false;document.body.classList.add('graphics-limited');const label=document.getElementById('graphicsState');if(label)label.textContent='Grafica compatibile · 3D non disponibile su questo renderer';console.warn('3D fallback:',e.message)}
}
if(document.getElementById('scene3d'))startPhone();

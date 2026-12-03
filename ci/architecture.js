import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

// Coordinates are the published model origins. This local projection uses the same
// west/north axes as the river centreline; model axes are east/up/south.
const references={
 seine:{anchors:[
  ['Pont d’Iéna',2.29222,48.85972],['Pont Alexandre III',2.3136,48.8636],
  ['Passerelle Léopold-Sédar-Senghor',2.32472,48.86194],['Pont au Double',2.3484889,48.8526361],
 ],models:[
  ['eiffel-tower','Tour Eiffel',2.29449616,48.85826211,85],
  ['musee-dorsay','Musée d’Orsay',2.32653661,48.85992909,115],
  ['notre-dame','Notre-Dame',2.34990957,48.85297290,81,110],
  ['grand-palais','Grand Palais',2.31237814,48.86615824,105],
  ['palais-de-chaillot','Palais de Chaillot',2.28834572,48.86219828,164],
  ['louvre','Louvre',2.33584988,48.86102131,310],
 ]},
 thames:{anchors:[['Westminster Bridge',-.122,51.500832]],models:[
  ['palace-of-westminster','Palace of Westminster',-.12468658,51.49935725,158],
  ['elizabeth-tower','Elizabeth Tower',-.12457353,51.50070047,17],
  ['london-eye','London Eye',-.11967650,51.50334160,48],
 ]},
};

function locate(itinerary,reference,longitude,latitude,minimumSetback){
 const [bridge,lon,lat]=reference.anchors.reduce((nearest,anchor)=>{
  const error=point=>Math.hypot((point[1]-longitude)*.65,point[2]-latitude);
  return error(anchor)<error(nearest)?anchor:nearest;
 });
 const base=itinerary.sample(itinerary.crossings.find(crossing=>crossing.name===bridge).distance);
 const x=base.x+(lon-longitude)*111319.49*Math.cos(lat*Math.PI/180);
 const z=base.z+(latitude-lat)*111319.49;
 const error=distance=>{
  const point=itinerary.sample(distance);
  return (point.x-x)**2+(point.z-z)**2;
 };
 let station=0;
 for(let distance=0;distance<=itinerary.length+24;distance+=24){
  if(error(distance)<error(station))station=distance;
 }
 let lo=station-24,hi=station+24;
 for(let i=0;i<20;i++){
  const a=(lo*2+hi)/3,b=(lo+hi*2)/3;
  if(error(a)<error(b))hi=b;
  else lo=a;
 }
 station=(lo+hi)/2;
 const point=itinerary.sample(station);
 const lateral=(x-point.x)*Math.cos(point.yaw)-(z-point.z)*Math.sin(point.yaw);
 const setback=Math.sign(lateral)*Math.max(Math.abs(lateral),minimumSetback);
 return {station,lateral:setback,turn:Math.PI-point.yaw};
}

function projectSurface(mesh,map,detail,tile,bumpStrength){
 const geometry=mesh.geometry;
 const {position,normal}=geometry.attributes;
 const uv=new THREE.BufferAttribute(new Float32Array(position.count*2),2);
 const transform=mesh.matrixWorld;
 const normalMatrix=new THREE.Matrix3().getNormalMatrix(transform);
 const vertex=new THREE.Vector3(),outward=new THREE.Vector3();
 for(let i=0;i<position.count;i++){
  vertex.fromBufferAttribute(position,i).applyMatrix4(transform);
  outward.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
  const x=Math.abs(outward.x),y=Math.abs(outward.y),z=Math.abs(outward.z);
  const u=x>=z?vertex.z:vertex.x;
  uv.setXY(i,u/tile,(y>Math.max(x,z)?vertex.z:vertex.y)/tile);
 }
 geometry.setAttribute('uv',uv);
 mesh.material.map=map;
 mesh.material.bumpMap=detail;
 mesh.material.bumpScale=bumpStrength;
 // Preserve variation between materials while modulating the photographic textures.
 mesh.material.color.lerp(new THREE.Color(0xffffff),.48).multiplyScalar(1.48);
}

// Project the photographed river elevation onto the Westminster geometry.
// Its opaque interior is used, while alpha and normal direction protect the
// sky, roof silhouette and the returns from spill at oblique angles.
function projectWestminster(mesh,photo){
 const geometry=mesh.geometry;
 const {position,normal}=geometry.attributes;
 const projected=new THREE.BufferAttribute(new Float32Array(position.count*3),3);
 const vertex=new THREE.Vector3(),outward=new THREE.Vector3();
 const normalMatrix=new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
 for(let i=0;i<position.count;i++){
  vertex.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
  outward.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
  const u=(140-vertex.z)/273;
  const v=(vertex.y+2)/104;
  projected.setXYZ(i,u,v,THREE.MathUtils.smoothstep(outward.x,.38,.76));
 }
 geometry.setAttribute('westminsterProjection',projected);
 mesh.material.onBeforeCompile=shader=>{
  shader.uniforms.westminsterPhoto={value:photo};
  shader.vertexShader=shader.vertexShader.replace('#include <common>',
   '#include <common>\nattribute vec3 westminsterProjection; varying vec3 photoProjection;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nphotoProjection=westminsterProjection;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
   '#include <common>\nuniform sampler2D westminsterPhoto; varying vec3 photoProjection;')
   .replace('#include <map_fragment>',`#include <map_fragment>
    vec2 p=photoProjection.xy;
    vec4 oldElevation=texture2D(westminsterPhoto,clamp(p,vec2(.002),vec2(.998)));
    vec2 safe=smoothstep(vec2(0.),vec2(.018),p)*(1.-smoothstep(vec2(.982),vec2(1.),p));
    float opacity=safe.x*safe.y*photoProjection.z*smoothstep(.86,.99,oldElevation.a);
    diffuseColor.rgb=mix(diffuseColor.rgb,oldElevation.rgb*1.27,opacity*.94);
   `);
 };
 mesh.material.customProgramCacheKey=()=> 'westminster-photo';
}

function addClockFaces(tower,photo){
 const face=new THREE.CircleGeometry(3.12,40);
 const uv=face.getAttribute('uv');
 for(let i=0;i<uv.count;i++){
  // The actual clock face is inside the source photograph's stone border.
  uv.setXY(i,(55+uv.getX(i)*92)/224,1-(436-uv.getY(i)*83)/1000);
 }
 const finish=new THREE.MeshStandardMaterial({map:photo,roughness:.72,emissive:0x15120c,emissiveIntensity:.3});
 for(let side=0;side<4;side++){
  const angle=Math.PI/2-.11+side*Math.PI/2;
  const dial=new THREE.Mesh(face,finish);
  dial.position.set(7.23*Math.sin(angle),55.18,7.23*Math.cos(angle));
  dial.rotation.y=angle;
  tower.add(dial);
 }
}

function addSouthRose(cathedral,photo){
 const angle=THREE.MathUtils.degToRad(-24.7);
 const face=new THREE.Mesh(new THREE.CircleGeometry(4.27,48),
  new THREE.MeshStandardMaterial({map:photo,color:0xbbad97,roughness:.88}));
 const wall=22.46,along=2.79;
 face.position.set(Math.sin(angle)*wall+Math.cos(angle)*along,27.80,
  Math.cos(angle)*wall-Math.sin(angle)*along);
 face.rotation.y=angle;
 cathedral.add(face);
}

export async function loadArchitecture(location,itinerary,compact,surfaces,textures){
 const reference=references[location],loader=new GLTFLoader();
 return Promise.all(reference.models.map(async ([id,name,lon,lat,radius,min=0])=>{
  const lod=compact&&id!=='eiffel-tower'?'low':'detail';
  const {scene}=await loader.loadAsync(new URL(`media/architecture/${id}-${lod}.glb`,import.meta.url).href);
  scene.name=name;
  scene.userData.architectureAsset=id;
  scene.updateMatrixWorld(true);
  scene.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const finish=mesh.material.name;
   if(finish==='window')mesh.material.color.setHex(0x606360);
   if(/stone|trim|concrete/.test(finish)){
    projectSurface(mesh,surfaces.stone.color,surfaces.stone.detail,4.7,compact?.023:.05);
   }else if(/roof/.test(finish)){
    projectSurface(mesh,textures.roof,surfaces.iron.detail,5.25,.04);
    mesh.material.color.multiplyScalar(.72);
   }else if(/iron|metal/.test(finish)){
    projectSurface(mesh,surfaces.iron.color,surfaces.iron.detail,3.8,.038);
    mesh.material.color.multiplyScalar(finish==='eiffel-iron-dark'?.36:.68);
   }
   if(id==='palace-of-westminster'&&/stone|trim|window/.test(finish)){
    projectWestminster(mesh,textures.westminster);
   }
  });
  if(id==='elizabeth-tower')addClockFaces(scene,textures.elizabeth);
  if(id==='notre-dame')addSouthRose(scene,textures.rose);
  return {scene,radius,...locate(itinerary,reference,lon,lat,min)};
 }));
}

export function disposeArchitecture(buildings){
 const materials=new Set(),geometries=new Set();
 for(const {scene} of buildings){
  scene.traverse(mesh=>{
   if(!mesh.isMesh)return;
   geometries.add(mesh.geometry);
   materials.add(mesh.material);
  });
 }
 for(const geometry of geometries)geometry.dispose();
 for(const material of materials)material.dispose();
}

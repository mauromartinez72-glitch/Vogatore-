import * as THREE from './vendor/three.module.js';

const segmentSize=192;
const materialsByRoute={
 seine:['paris-limestone','paris-parapet','paris-shutters','office','london-brick'],
 thames:['london-stone','london-stucco','london-brick','office','london-warehouse'],
};
const repeatPerFacade=[11.5,12,10.8,13.4,11.3];
const geometryData=()=>({position:[],uv:[],color:[]});

function triangle(output,positions,uvs,colors){
 for(let i=0;i<3;i++){
  output.position.push(...positions[i]);
  output.uv.push(...uvs[i]);
  output.color.push(colors[i],colors[i],colors[i]);
 }
}

function wall(output,a,b,base,top,facadeScale,seed,tint){
 const edge=Math.hypot(a[0]-b[0],a[1]-b[1]);
 if(edge<.13)return;
 const start=seed*.23,end=start+edge/facadeScale;
 const high=(top-base)/(Math.max(1,Math.round((top-base)/3.2))*3.2);
 const rings=[[base,0,.49],[base+.72,.72/(top-base)*high,.90],[top,high,1]];
 for(let i=1;i<rings.length;i++){
  const [lo,v0,light0]=rings[i-1],[hi,v1,light1]=rings[i];
  const p=[a[0],lo,a[1]],q=[a[0],hi,a[1]],r=[b[0],hi,b[1]],s=[b[0],lo,b[1]];
  triangle(output,[p,q,r],[[start,v0],[start,v1],[end,v1]],[light0*tint,light1*tint,light1*tint]);
  triangle(output,[p,r,s],[[start,v0],[end,v1],[end,v0]],[light0*tint,light1*tint,light0*tint]);
 }
}

function roofShape(output,outline,holes,top,hip,tint){
 const polygon=outline.map(([x,z])=>new THREE.Vector2(x,z));
 const interior=holes.map(ring=>ring.map(([x,z])=>new THREE.Vector2(x,z)));
 const faces=THREE.ShapeUtils.triangulateShape(polygon,interior);
 const points=polygon.concat(...interior);
 const center=polygon.reduce((c,p)=>c.add(p),new THREE.Vector2()).divideScalar(polygon.length);
 const upper=hip?points.map(p=>p.clone().lerp(center,.34)):points;
 function surface(a,b,c,heights,color){
  triangle(output,[[a.x,heights[0],a.y],[b.x,heights[1],b.y],[c.x,heights[2],c.y]],
   [[a.x*.15,a.y*.15],[b.x*.15,b.y*.15],[c.x*.15,c.y*.15]],[color,color,color]);
 }
 for(const [a,b,c] of faces)surface(upper[c],upper[b],upper[a],[top+hip,top+hip,top+hip],tint);
 if(hip){
  for(let i=0;i<points.length;i++){
   const j=(i+1)%points.length;
   surface(points[i],upper[i],upper[j],[top,top+hip,top+hip],tint*.90);
   surface(points[i],upper[j],points[j],[top,top+hip,top],tint*.90);
  }
 }
}

function meshFrom(data,material){
 const geometry=new THREE.BufferGeometry();
 for(const [name,list] of Object.entries(data)){
  geometry.setAttribute(name,new THREE.Float32BufferAttribute(list,name==='uv'?2:3));
 }
 geometry.computeVertexNormals();
 return new THREE.Mesh(geometry,material);
}

export async function makeSurvey(route,itinerary,{compact,base,keepClear}){
 const sourceDir=new URL('media/survey/',import.meta.url),loader=new THREE.TextureLoader();
 const names=materialsByRoute[route];
 const response=await fetch(new URL(route+'.json',sourceDir));
 if(!response.ok)throw new Error('Dati geografici '+route+' non disponibili: '+response.status);
 const dataset=await response.json();
 if(!Array.isArray(dataset.blocks)||dataset.blocks.length<150)throw new Error('Dati geografici '+route+' incompleti');
 const textures=await Promise.all([...names,'slate'].map(name=>loader.loadAsync(new URL(name+'.webp',sourceDir).href)));
 for(const texture of textures){
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=compact?4:12;
 }
 const mats=textures.map((map,i)=>new THREE.MeshStandardMaterial({
  map,vertexColors:true,side:THREE.DoubleSide,roughness:i===3?.65:.90,
  bumpMap:map,bumpScale:i===textures.length-1?.026:compact?.027:.060,envMapIntensity:.22,
 }));
 const roofs=mats.at(-1),rows=new Map(),residents=new Map();
 const group=new THREE.Group();
 group.name='Edifici georeferenziati '+route;
 group.userData.surveyFootprints=dataset.blocks.length;
 for(const block of dataset.blocks){
  const cell=Math.floor(block[0]/segmentSize);
  if(!rows.has(cell))rows.set(cell,[]);
  rows.get(cell).push(block);
 }
 function create(index){
  const part=new THREE.Group(),origin=itinerary.sample(index*segmentSize);
  const walls=mats.slice(0,-1).map(geometryData),cap=geometryData();
  for(const [s,lateral,cx,cz,height,style,shape,holes,,name] of rows.get(index)||[]){
   if(keepClear(s,lateral,name))continue;
   if(compact&&Math.abs(lateral)>245&&height<37)continue;
   const move=ring=>ring.map(([x,z])=>[cx-origin.x+x,cz-origin.z+z]);
   const outline=move(shape),inner=holes.map(move);
   const variation=Math.abs(Math.sin(cx*.123+cz*.451));
   const tint=.69+variation*.35;
   const hip=route==='seine'&&height<26&&shape.length===4&&!holes.length?(1.1+variation*1.25):0;
   const top=base+height-hip;
   for(const ring of [outline,...inner]){
    for(let i=0;i<ring.length;i++){
     wall(walls[style],ring[i],ring[(i+1)%ring.length],base,top,repeatPerFacade[style],variation,tint);
    }
   }
   roofShape(cap,outline,inner,top,hip,tint*.94);
  }
  walls.forEach((batch,i)=>{if(batch.position.length)part.add(meshFrom(batch,mats[i]));});
  if(cap.position.length)part.add(meshFrom(cap,roofs));
  group.add(part);
  return {part,origin};
 }
 function release({part}){
  part.removeFromParent();
  for(const mesh of part.children)mesh.geometry.dispose();
 }
 function update(station,frame){
  const first=Math.floor((station-(compact?215:350))/segmentSize),last=Math.ceil((station+(compact?620:1160))/segmentSize);
  for(const [index,tile] of residents){
   if(index<first||index>last){release(tile);residents.delete(index);}
  }
  const sin=Math.sin(frame.yaw),cos=Math.cos(frame.yaw);
  for(let i=first;i<=last;i++){
   if(!rows.has(i))continue;
   if(!residents.has(i))residents.set(i,create(i));
   const {part,origin}=residents.get(i),x=origin.x-frame.x,z=origin.z-frame.z;
   part.position.set(cos*x-sin*z,0,sin*x+cos*z);
   part.rotation.y=-frame.yaw;
  }
 }
 return {group,update,dispose(){
  for(const tile of residents.values())release(tile);
  residents.clear();
  textures.forEach(texture=>texture.dispose());
  mats.forEach(material=>material.dispose());
 }};
}

import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const riverTrafficRange = 560;
const section = [
 [-1,.63,.052],[-.96,.72,.036],[-.84,.89,.013],[-.50,.98,0],[-.14,1,0],[.30,.98,.03],[.55,.86,.085],[.72,.68,.17],[.86,.45,.25],[.95,.23,.33],[1,.025,.40],
];
const wrap = (number, period) => ((number % period) + period) % period;

export async function makeRiverLife(scene,{compact=false}={}){
 const loader=new THREE.TextureLoader();
 const names=['seine-launch','thames-launch','swan','duck','gull','airliner','seine-front','thames-front'];
 const maps=await Promise.all(names.map(async name=>{
  const map=await loader.loadAsync(new URL(`media/river-life/${name}.webp`,import.meta.url));
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
 }));
 const group=new THREE.Group();
 group.name='Traffico e fauna dei fiumi';
 group.visible=false;
 scene.add(group);
 const geometries=[],materials=[];
 const put=(parent,geometry,finish)=>{
  if(!geometries.includes(geometry))geometries.push(geometry);
  if(!materials.includes(finish))materials.push(finish);
  const object=new THREE.Mesh(geometry,finish);
  parent.add(object);
  return object;
 };
 const unitBox=new THREE.BoxGeometry(1,1,1);
 const ivory=new THREE.MeshStandardMaterial({color:0xc9cbc5,roughness:.43,metalness:.17});
 const roof=new THREE.MeshStandardMaterial({color:0xc2c3bd,roughness:.51,metalness:.15,side:THREE.DoubleSide});
 const dark=new THREE.MeshStandardMaterial({color:0x30363a,roughness:.58,metalness:.24});
 const glass=new THREE.MeshStandardMaterial({
  color:0x55666a,metalness:.37,roughness:.27,envMapIntensity:.75,side:THREE.DoubleSide,
 });
 function box(parent,material,x,y,z,w,h,d){
  const mesh=put(parent,unitBox,material);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  return mesh;
 }
 function surface(parent,material,rows,flip=false){
  const vertices=[],uvs=[],indices=[],cols=rows[0].length;
  rows.forEach((row,i)=>row.forEach((vertex,j)=>{
   vertices.push(...vertex);
   uvs.push(i/(rows.length-1),j/(cols-1));
   if(i===rows.length-1||j===cols-1)return;
   const n=i*cols+j,m=n+cols;
   indices.push(...(flip?[n,n+1,m,m,n+1,m+1]:[n,m,n+1,m,m+1,n+1]));
  }));
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return put(parent,geo,material);
 }
 function hull(length,width,material,parent){
  const points=section.map(([along,span,rise])=>[along*length*.5,span*width*.5,.57+rise]);
  const sides=compact?10:20;
  const cross=(z,r,y,i)=>{
   const a=Math.PI*i/sides;
   return [Math.cos(a)*r,y-Math.sin(a)*(.70+.04*Math.cos(a)**2),z];
  };
  surface(parent,material,points.map(([z,r,y])=>Array.from({length:sides+1},(_,i)=>cross(z,r,y,i))));
  surface(parent,roof,points.map(([z,r,y])=>[[-r,y,z],[0,y+.045,z],[r,y,z]]));
  const [z,r,y]=points[0],stern=Array.from({length:sides+1},(_,i)=>cross(z,r,y,i));
  surface(parent,material,[stern,stern.map(([x])=>[x,y,z])]);
  for(const sign of [-1,1]){
   const stripe=(offset,thick,widthScale,finish)=>surface(parent,finish,points.map(([z,r,y])=>[
    [sign*r*widthScale,y-offset-thick,z],[sign*r*widthScale,y-offset,z],
   ]),sign>0);
   stripe(.008,.066,1.012,ivory);
   stripe(.079,.029,1.006,dark);
   for(let i=1;i<points.length;i++){
    const [z0,r0,y0]=points[i-1],[z1,r1,y1]=points[i];
    beam(parent,dark,[sign*r0,y0,z0],[sign*r1,y1,z1],.035);
   }
  }
 }
 const up=new THREE.Vector3(0,1,0);
 const frameFinish=new THREE.MeshStandardMaterial({color:0xb5b8b4,roughness:.36,metalness:.61});
 const deckFinish=new THREE.MeshStandardMaterial({color:0x5c6664,roughness:.89});
 function beam(parent,material,a,b,width){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),axis=end.clone().sub(start);
  const mid=start.addScaledVector(axis,.5);
  const mesh=box(parent,material,mid.x,mid.y,mid.z,width,axis.length(),width);
  mesh.quaternion.setFromUnitVectors(up,axis.normalize());
 }
 function cabinSide(parent,map,windshield,z0,z1,width,y){
  const spans=compact?10:20;
  const positions=[],uvs=[],indices=[],roofPosition=[],roofIndices=[];
  for(const sign of [-1,1]){
   const offset=positions.length/3;
   for(let i=0;i<=spans;i++){
    const t=i/spans;
    const curve=.69+.31*Math.sin(Math.PI*t)**.52;
    const z=THREE.MathUtils.lerp(z0,z1,t);
    const raisedZ=z+(1.-t)*.32-t*.83;
    positions.push(sign*width*curve,.61,z,sign*width*curve*.91,y,raisedZ);
    const u=sign>0?t:1-t;
    uvs.push(u,0,u,1);
    if(i<spans){
     const n=offset+i*2;
     indices.push(n,n+2,n+1,n+1,n+2,n+3);
    }
    if(sign>0){
     roofPosition.push(-width*curve*.94,y+.012,raisedZ,0,y+.078,raisedZ,width*curve*.94,y+.012,raisedZ);
     if(i<spans){
      const n=i*3;
      roofIndices.push(n,n+1,n+3,n+3,n+1,n+4,n+1,n+2,n+4,n+4,n+2,n+5);
     }
    }
   }
  }
  function indexed(points,index,material,uv){
   const geo=new THREE.BufferGeometry();
   geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
   geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv??new Float32Array(points.length/3*2),2));
   geo.setIndex(index);
   geo.computeVertexNormals();
   return put(parent,geo,material);
  }
  indexed(positions,indices,map,uvs);
  indexed(roofPosition,roofIndices,roof);
  for(const side of [-1,1]){
   const point=(t,v)=>{
    const curve=.69+.31*Math.sin(Math.PI*t)**.52;
    const z=THREE.MathUtils.lerp(z0,z1,t),rz=z+(1.-t)*.32-t*.83;
    return [side*(width*curve*(1-.09*v)+.016),THREE.MathUtils.lerp(.61,y,v),THREE.MathUtils.lerp(z,rz,v)];
   };
   for(let i=0;i<spans;i++){
    for(const v of [.18,.93])beam(parent,frameFinish,point(i/spans,v),point((i+1)/spans,v),.037);
    if(i>0&&i%2===0)beam(parent,frameFinish,point(i/spans,.18),point(i/spans,.93),.034);
   }
  }
  for(const sign of [-1,1]){
   const z=sign>0?z1:z0;
   const setback=sign>0?.83:.32;
   const panelWidth=width*.69;
   const point=(u,v)=>[
    u*panelWidth*(1.-v*.09),
    THREE.MathUtils.lerp(.61,y,v),
    z-sign*(setback*v-.26*(1.-u*u)),
   ];
   function panel(u0,u1,v0,v1,material,depth=0,photos=false){
    const points=[point(u0,v0),point(u1,v0),point(u0,v1),point(u1,v1)];
    for(const vertex of points)vertex[2]+=sign*depth;
    const x0=(u0+1)*.5,x1=(u1+1)*.5;
    indexed(points.flat(),sign>0?[0,1,2,2,1,3]:[1,0,2,1,2,3],material,
     photos?[x0,0,x1,0,x0,1,x1,1]:null);
   }
   for(let i=0;i<8;i++){
    const a=-1+i*.25,b=a+.25;
    panel(a,b,0,.17,ivory);
    if(sign>0)panel(a,b,.17,.97,windshield,0,true);
    else panel(a,b,.17,.97,glass);
    panel(a,b,.97,1,ivory);
   }
   if(sign<0)for(const x of [-.50,0,.50])panel(x-.025,x+.025,.17,.97,ivory,.012);
  }
 }
 function launch(name,texture,bowTexture,livery,length,width,high){
  const model=new THREE.Group();
  model.name=name;
  group.add(model);
  const painted=new THREE.MeshStandardMaterial({color:livery,roughness:.42,metalness:.20,side:THREE.DoubleSide});
  const cabin=new THREE.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:0xbecccb,emissiveIntensity:.23,color:0xe4e5e0,side:THREE.DoubleSide,roughness:.44,metalness:.17});
  hull(length,width,painted,model);
  const bow=new THREE.MeshStandardMaterial({map:bowTexture,emissiveMap:bowTexture,emissive:0xbdc7cb,emissiveIntensity:.18,color:0xd9dfdc,metalness:.23,roughness:.32,side:THREE.DoubleSide});
  cabinSide(model,cabin,bow,-length*.36,length*.36,width*.485,high);
  // Raised pilot house, paired rails and navigation lamps on top of the cabin.
  box(model,ivory,0,high+.11,length*.17,width*.41,.22,.93);
  box(model,glass,0,high+.156,length*.17+.47,width*.34,.13,.025);
  box(model,roof,0,high+.25,length*.17,width*.44,.07,1.02);
  for(const direction of [-1,1]){
   const x=direction*width*.36;
   box(model,ivory,x,high+.255,-length*.10,.027,.027,length*.32);
   for(const pos of [-.23,-.10,.04])box(model,ivory,x,high+.13,length*pos,.03,.24,.03);
  }
  for(const sign of [-1,1]){
   box(model,dark,sign*width*.42,.55,-length*.083,.10,.14,length*.49);
   for(const z of [-.42,-.36,.34,.39]){
    box(model,ivory,sign*width*.37,.91,z*length,.035,.43,.035);
   }
   for(const z of [-.39,.365]){
    box(model,ivory,sign*width*.38,1.10,z*length,.035,.04,length*.078);
   }
  }
  box(model,dark,0,high+.11,-length*.13,.43,.15,.65);
  box(model,ivory,0,high+.22,-length*.13,.035,.38,.035);
  box(model,deckFinish,0,high+.037,-length*.14,width*.63,.075,length*.19);
  for(const z of [-.21,-.13,-.05])box(model,roof,0,high+.099,length*z,width*.58,.039,.037);
  const light=(color)=>new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.44,roughness:.32});
  for(const side of [-1,1]){
   box(model,light(side===1?0xb72622:0x39734b),side*width*.429,high-.16,length*.271,.094,.084,.13);
   if(!compact){
    const ring=put(model,new THREE.TorusGeometry(.165,.049,8,16),light(0xd4713f));
    ring.position.set(side*width*.442,high-.39,-length*.22);ring.rotation.y=Math.PI*.5;
   }
  }
  batchBoat(model);
  return {model,length};
 }
 function batchBoat(model){
  const buckets=new Map();
  for(const mesh of model.children){
   mesh.updateMatrix();
   const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
   geometry.applyMatrix4(mesh.matrix);
   if(!buckets.has(mesh.material))buckets.set(mesh.material,[]);
   buckets.get(mesh.material).push(geometry);
  }
  model.clear();
  for(const [material,batches] of buckets){
   const merged=mergeGeometries(batches);
   for(const geometry of batches)geometry.dispose();
   put(model,merged,material);
  }
 }
 const fleets={
  seine:[launch('Vedetta della Senna',maps[0],maps[6],0x243b43,13.4,2.85,2.15),launch('Battello turistico della Senna',maps[0],maps[6],0x444952,15.2,3.05,2.29)],
  thames:[launch('Battello del Tamigi',maps[1],maps[7],0x86342f,14.1,3.05,2.20),launch('Lancia del Tamigi',maps[1],maps[7],0x593a34,11.9,2.75,2.05)],
 };
 const billboard=new THREE.PlaneGeometry(1,1,10,3);
 function animal(name,texture,tint){
  const material=new THREE.MeshBasicMaterial({
   map:texture,color:tint,alphaTest:.42,side:THREE.DoubleSide,toneMapped:false,
  });
  const object=put(group,billboard,material);
  object.name=name;
  return object;
 }
 const swimmers=[
  {object:animal('Cigno reale',maps[2],0xe9e9e3),size:1.04,side:-1,offset:52},
  {object:animal('Germano reale',maps[3],0xe0ded4),size:.61,side:1,offset:48},
  {object:animal('Germano reale',maps[3],0xe5e2dc),size:.57,side:1,offset:50.1},
 ];
 const gullClock={value:0};
 const gulls=Array.from({length:3},()=>animal('Gabbiano in volo',maps[4],0xe2e6e8));
 const gullMaterial=gulls[0].material;
 gullMaterial.onBeforeCompile=shader=>{
  shader.uniforms.gullClock=gullClock;
  shader.vertexShader='uniform float gullClock;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float wing = smoothstep(.08,.47,abs(position.x));
   transformed.y += wing * sin(gullClock*10.0+position.x*1.6) * .17;
  `);
 };
 gullMaterial.customProgramCacheKey=()=> 'river-gull';
 // A single material and geometry for all members of the flock.
 for(const gull of gulls)gull.material=gullMaterial;
 const engines=[0,1].map(i=>({position:new THREE.Vector3(),visible:false,pitch:i===0?.97:.88}));
 const aircraft=animal('Aereo di linea in lontananza',maps[5],0xdde1e3);
 aircraft.material.fog=false;
 function face(object,camera,map,width,heading=1){
  object.quaternion.copy(camera.quaternion);
  object.scale.set(width*heading,width*map.image.height/map.image.width,1);
 }
 let location=null,elapsed=0;
 function setLocation(value){
  if(location===value)return;
  location=value;
  elapsed=0;
  group.visible=Boolean(fleets[location]);
  for(const engine of engines)engine.visible=false;
  for(const [key,fleet] of Object.entries(fleets)){
   for(const {model} of fleet)model.visible=key===location;
  }
 }
 function update(dt,distance,camera,wakes,route){
  if(!group.visible||!route){for(const wake of wakes)wake.set(0,0,0,0);return;}
  elapsed+=dt;
  const fleet=fleets[location];
  fleet.forEach(({model,length},index)=>{
   const direction=index===0?-1:1;
   const laneSign=index===0?1:-1;
   const speed=index===0?2.45:1.75;
   const seed=index===0?37:58;
   const z=wrap(seed+direction*speed*elapsed-distance+120,riverTrafficRange)-120;
   const absolute=z+distance;
   const lane=route.trafficLane(absolute);
   const curvature=laneSign*(route.trafficLane(absolute+1)-route.trafficLane(absolute-1))/2;
   const point=route.pointAt(absolute,laneSign*lane);
   const yaw=point.yaw+Math.atan(curvature)+(direction<0?Math.PI:0);
   model.position.set(point.x,.023*Math.sin(elapsed*1.7+index*2.7),point.z);
   model.rotation.set(.006*Math.sin(elapsed*1.5+index),yaw,.012*Math.sin(elapsed*1.4+index));
   model.visible=z>-45&&z<415&&point.z>-60;
   const motor=engines[index];
   motor.position.set(point.x-Math.sin(yaw)*length*.33,.56,point.z-Math.cos(yaw)*length*.33);
   motor.visible=z>-100&&z<215;
   motor.pitch=(index===0?.98:.89)*(location==='thames'?1.04:.96);
   const wake=wakes[index];
   if(model.visible)wake.set(point.x-Math.sin(yaw)*length*.43,point.z-Math.cos(yaw)*length*.43,yaw,speed);
   else wake.set(0,0,0,0);
  });
  for(let i=0;i<swimmers.length;i++){
   const {object,size,side,offset}=swimmers[i];
   const z=wrap(offset+elapsed*.39-distance+100,176)-100;
   const x=side*(11.2+2.35*Math.sin(z*.04+i*.7))+i*.62*side;
   // Ducks and swans stay close to the bank and vanish behind the nearby bridge.
   const bankX=side*(25.7+Math.sin(elapsed*.24+i)*1.7)+i*.78*side;
   const map=maps[i===0?2:3];
   const point=route.pointAt(distance+z,THREE.MathUtils.lerp(x,bankX,.84));
   object.position.set(point.x,size*map.image.height/map.image.width*.46+.013*Math.sin(elapsed*2.5+i),point.z);
   face(object,camera,map,size,side);
   object.visible=z>2&&z<72;
   if(object.visible)wakes[i+2].set(point.x-Math.sin(point.yaw)*.24,point.z-Math.cos(point.yaw)*.24,point.yaw,.28);
   else wakes[i+2].set(0,0,0,0);
  }
  // Flocks and flights traverse the scene at separate, infrequent intervals.
  const birdPhase=wrap(elapsed+2,57);
  gullClock.value=birdPhase;
  for(let i=0;i<gulls.length;i++){
   const gull=gulls[i],t=birdPhase-i*.62;
   gull.visible=t>0&&t<15.2;
   gull.position.set(-49+t*6.2,15.3+i*.82+Math.sin(t*.58+i)*1.1,46+i*3.2+Math.sin(t*.43)*4);
   face(gull,camera,maps[4],.94+i*.09,-1);
   gull.rotateZ(.10*Math.sin(t*.85+i));
  }
  const flightPhase=wrap(elapsed+8,177);
  aircraft.visible=flightPhase<25;
  aircraft.position.set(1170-flightPhase*99,284+flightPhase*1.3,1030);
  // The photograph faces screen-left. The path travels screen-right.
  face(aircraft,camera,maps[5],33,-1);
  aircraft.rotateZ(.34);
 }
 return {group,engines,update,setLocation,dispose(){
  group.removeFromParent();
  for(const map of maps)map.dispose();
  for(const material of materials)material.dispose();
  for(const geometry of geometries)geometry.dispose();
 }};
}

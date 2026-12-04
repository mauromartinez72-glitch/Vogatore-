import * as THREE from './vendor/three.module.js';
import {makeBateauMouche,makeVedette,makeThamesCruiser} from './river-boats3d.js';

const riverTrafficRange = 560;
const lanes = {
 thames: [[-90,11],[65,14.85],[112,14.85],[161,8],[207,8],[251,11],[310,11]],
 seine: [[-90,7.3],[57,7.3],[73,11.8],[112,11.8],[237,19.2],[312,19.2]],
};
const section = [
 [-1,.59,.56],[-.87,.94,.13],[-.58,1,0],[.5,1,0],[.72,.87,.10],[.88,.59,.25],[1,.08,.54],
];
const wrap = (number, period) => ((number % period) + period) % period;

function lateral(location,z){
 const route=lanes[location];
 const next=route.findIndex(([end])=>end>=z);
 if(next<0)return route.at(-1)[1];
 if(next===0)return route[0][1];
 const [from,startX]=route[next-1], [to,endX]=route[next];
 return THREE.MathUtils.lerp(startX,endX,THREE.MathUtils.smoothstep(z,from,to));
}

export async function makeRiverLife(scene){
 const loader=new THREE.TextureLoader();
 const names=['seine-launch','thames-launch','swan','duck','gull','airliner'];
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
 const glass=new THREE.MeshPhysicalMaterial({
  color:0x55666a,metalness:.37,roughness:.27,clearcoat:.58,envMapIntensity:.75,side:THREE.DoubleSide,
 });
 function box(parent,material,x,y,z,w,h,d){
  const mesh=put(parent,unitBox,material);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  return mesh;
 }
 function hull(length,width,material,parent){
  const positions=[],indices=[];
  const sides=16;
  for(const [along,span,rise] of section){
   for(let i=0;i<=sides;i++){
    const angle=Math.PI*i/sides;
    positions.push(Math.cos(angle)*span*width*.5,.53+rise-Math.sin(angle)*.80,along*length*.5);
   }
  }
  for(let row=0;row<section.length-1;row++){
   for(let i=0;i<sides;i++){
    const j=row*(sides+1)+i,k=j+sides+1;
    indices.push(j,j+1,k,k,j+1,k+1);
   }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  // Close the weather deck and transom with their own shaded surfaces.
  put(parent,geo,material);
  box(parent,ivory,0,.60,-length*.035,width*.91,.15,length*.83);
  box(parent,material,0,.21,-length*.47,width*.57,.66,.13);
 }
 function cabinSide(parent,map,z0,z1,width,y){
  const spans=16;
  const positions=[],uvs=[],indices=[],roofPosition=[],roofIndices=[];
  for(const sign of [-1,1]){
   const offset=positions.length/3;
   for(let i=0;i<=spans;i++){
    const t=i/spans;
    const curve=.60+.40*Math.sin(Math.PI*t)**.40;
    const z=THREE.MathUtils.lerp(z0,z1,t);
    const raisedZ=z+(1.-t)*.32-t*.52;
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
   if(uv)geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
   geo.setIndex(index);
   geo.computeVertexNormals();
   return put(parent,geo,material);
  }
  indexed(positions,indices,map,uvs);
  indexed(roofPosition,roofIndices,roof);
  for(const sign of [-1,1]){
   const z=sign>0?z1:z0;
   const setback=sign>0?.52:.32;
   const panelWidth=width*.60;
   const point=(u,v)=>[
    u*panelWidth*(1.-v*.09),
    THREE.MathUtils.lerp(.61,y,v),
    z-sign*(setback*v-.17*(1.-Math.abs(u))),
   ];
   function panel(u0,u1,v0,v1,material,depth=0){
    const points=[point(u0,v0),point(u1,v0),point(u0,v1),point(u1,v1)];
    for(const vertex of points)vertex[2]+=sign*depth;
    indexed(points.flat(),sign>0?[0,1,2,2,1,3]:[1,0,2,1,2,3],material);
   }
   for(const direction of [-1,1]){
    const a=direction>0?0:-1,b=direction>0?1:0;
    panel(a,b,0,.25,ivory);
    panel(a,b,.25,.93,glass);
    panel(a,b,.93,1,ivory);
   }
   panel(-.035,.035,.25,.93,ivory,.012);
  }
 }
 function launch(name,texture,livery,length,width,high){
  const model=new THREE.Group();
  model.name=name;
  group.add(model);
  const painted=new THREE.MeshStandardMaterial({color:livery,roughness:.42,metalness:.20,side:THREE.DoubleSide});
  const cabin=new THREE.MeshBasicMaterial({map:texture,color:0xdfdfda,side:THREE.DoubleSide,toneMapped:false});
  hull(length,width,painted,model);
  cabinSide(model,cabin,-length*.36,length*.33,width*.485,high);
  for(const sign of [-1,1]){
   box(model,ivory,sign*width*.49,.67,-length*.02,.065,.09,length*.77);
   for(const z of [-.42,-.36,.34,.39]){
    box(model,ivory,sign*width*.37,.91,z*length,.035,.43,.035);
   }
   for(const z of [-.39,.365]){
    box(model,ivory,sign*width*.38,1.10,z*length,.035,.04,length*.078);
   }
  }
  box(model,dark,0,high+.11,-length*.13,.43,.15,.65);
  box(model,ivory,0,high+.22,-length*.13,.035,.38,.035);
  return {model,length};
 }
 // Modelled boats: glass, painted steel, chrome and teak lit by the scene, not photo cut-outs.
 const boat=(model,length)=>{group.add(model);return {model,length};};
 const fleets={
  seine:[boat(makeVedette({name:'Vedetta della Senna',livery:0x2f4a50,L:14,W:3.3}),14),boat(makeBateauMouche({name:'Bateau-mouche',livery:0x22303c,L:24,W:4.6}),24)],
  thames:[boat(makeThamesCruiser({name:'Battello del Tamigi',livery:0x7a2b29,L:21,W:4.9}),21),boat(makeThamesCruiser({name:'Battello turistico del Tamigi',livery:0x1f3550,L:17,W:4.3}),17)],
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
 // More water birds spread along the whole river: duck families (mother and ducklings) and swans near the banks.
 const bankBirds=[];
 for(let f=0;f<9;f++){
  const side=f%2?1:-1,offset=f*67+13,swan=f%3===0;
  bankBirds.push({object:animal(swan?'Cigno reale':'Germano reale',maps[swan?2:3],swan?0xeae9e2:0xe0ded4),size:swan?1.04:.6,side,offset,lead:0,swan});
  if(!swan)for(let d=1;d<=3+f%2;d++)bankBirds.push({object:animal('Anatroccolo',maps[3],0xcbbf8e),size:.3,side,offset:offset-d*.9,lead:d,swan:false});
 }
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
 // A second flock that keeps circling high over the river ahead.
 const circlers=Array.from({length:5},()=>animal('Gabbiano in volo',maps[4],0xe2e6e8));
 for(const gull of circlers)gull.material=gullMaterial;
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
  for(const [key,fleet] of Object.entries(fleets)){
   for(const {model} of fleet)model.visible=key===location;
  }
 }
 function update(dt,distance,camera,wakes){
  if(!group.visible){for(const wake of wakes)wake.set(0,0,0,0);return;}
  elapsed+=dt;
  const fleet=fleets[location];
  fleet.forEach(({model,length},index)=>{
   const direction=index===0?-1:1;
   const laneSign=index===0?1:-1;
   const speed=index===0?2.45:1.75;
   const seed=index===0?37:58;
   const z=wrap(seed+direction*speed*elapsed-distance+120,riverTrafficRange)-120;
   const absolute=z+distance;
   const x=laneSign*lateral(location,absolute);
   const curvature=laneSign*(lateral(location,absolute+1)-lateral(location,absolute-1))/2;
   model.position.set(x,.023*Math.sin(elapsed*1.7+index*2.7),z);
   model.rotation.set(.006*Math.sin(elapsed*1.5+index),Math.atan(curvature)+(direction<0?Math.PI:0),.012*Math.sin(elapsed*1.4+index));
   model.visible=z>-45&&z<415;
   const wake=wakes[index];
   if(model.visible)wake.set(x,z-direction*length*.43,direction,speed);
   else wake.set(0,0,0,0);
  });
  for(let i=0;i<swimmers.length;i++){
   const {object,size,side,offset}=swimmers[i];
   const z=wrap(offset+elapsed*.39-distance+100,176)-100;
   const x=side*(11.2+2.35*Math.sin(z*.04+i*.7))+i*.62*side;
   // Ducks and swans stay close to the bank and vanish behind the nearby bridge.
   const bankX=side*(25.7+Math.sin(elapsed*.24+i)*1.7)+i*.78*side;
   const map=maps[i===0?2:3];
   object.position.set(THREE.MathUtils.lerp(x,bankX,.84),size*map.image.height/map.image.width*.46+.013*Math.sin(elapsed*2.5+i),z);
   face(object,camera,map,size,side);
   object.visible=z>2&&z<72;
   if(object.visible)wakes[i+2].set(object.position.x,z-.24,1,.28);
   else wakes[i+2].set(0,0,0,0);
  }
  for(let i=0;i<bankBirds.length;i++){
   const b=bankBirds[i],map=maps[b.swan?2:3];
   const z=wrap(b.offset+elapsed*.33-distance+60,600)-60;
   const x=b.side*(39.5-1.4*Math.sin(z*.05+b.offset)+(b.lead?.35*Math.sin(elapsed*1.3+b.lead):0));
   b.object.position.set(x,b.size*map.image.height/map.image.width*.46+.012*Math.sin(elapsed*2.3+i),z);
   face(b.object,camera,map,b.size,b.side);
   b.object.visible=z>3&&z<420;
  }
  for(let i=0;i<circlers.length;i++){
   const a=elapsed*.22+i*1.26,r=26+i*3;
   const gull=circlers[i];
   gull.position.set(Math.cos(a)*r,24+i*1.6+Math.sin(elapsed*.5+i)*2,150+Math.sin(a)*r);
   // Mirror the sprite according to where the bird flies on screen.
   const vx=-Math.sin(a),vz=Math.cos(a),right=vx*camera.matrixWorld.elements[0]+vz*camera.matrixWorld.elements[2];
   face(gull,camera,maps[4],1.0,right>0?1:-1);
   gull.rotateZ(.25*Math.sin(a));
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
  // The photo has the nose on the left: mirror it whenever the flight goes to the right of the screen.
  const flightRight=-99*camera.matrixWorld.elements[0]+1.3*camera.matrixWorld.elements[1];
  face(aircraft,camera,maps[5],33,flightRight>0?-1:1);
 }
 return {group,update,setLocation,dispose(){
  group.removeFromParent();
  for(const map of maps)map.dispose();
  for(const material of materials)material.dispose();
  for(const geometry of geometries)geometry.dispose();
  for(const fleet of Object.values(fleets))for(const {model} of fleet){model.userData.dispose?.();model.traverse(o=>o.geometry?.dispose());}
 }};
}

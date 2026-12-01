import * as THREE from './vendor/three.module.js';

// The route is compressed for indoor rowing. +X appears to port as the camera looks along +Z.
const bank=68;
const sectionLength=180;
const westminster=165;
const waterloo=780;
const blackfriars=1435;
const towerBridge=2450;

export function makeThames() {
 const group=new THREE.Group();
 group.name='Tamigi · Londra';
 const geometry=new THREE.BoxGeometry();
 const materials=new Map();
 const shapes=[];
 const textures=[];
 const tail=[];
 const traffic=[];
 const landmarks=new THREE.Group();
 group.add(landmarks);

 function material(color) {
  if(!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.86}));
  return materials.get(color);
 }
 function mesh(geo,finish,parent,x,y,z) {
  const part=new THREE.Mesh(geo,typeof finish==='number'?material(finish):finish);
  part.position.set(x,y,z);
  parent.add(part);
  return part;
 }
 function box(parent,x,y,z,width,height,depth,finish) {
  const part=mesh(geometry,finish,parent,x,y,z);
  part.scale.set(width,height,depth);
  return part;
 }
 function facade(stone,trim,glass,gothic=false) {
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=stone;
  ctx.fillRect(0,0,256,256);
  for(let y=0;y<256;y+=16){
   ctx.fillStyle='rgba(20,15,12,.14)';
   ctx.fillRect(0,y,256,1);
   for(let x=(y%32?12:0);x<256;x+=24)ctx.fillRect(x,y,1,16);
  }
  ctx.fillStyle=trim;
  for(let y=0;y<256;y+=64){
   ctx.fillRect(0,y,256,5);
   for(let x=10;x<256;x+=32){
    ctx.fillRect(x-2,y+13,20,39);
    ctx.fillStyle=glass;
    ctx.fillRect(x,y+15,16,34);
    if(gothic){
     ctx.beginPath();
     ctx.moveTo(x,y+17);ctx.lineTo(x+8,y+7);ctx.lineTo(x+16,y+17);ctx.fill();
    }
    ctx.fillStyle=trim;
    ctx.fillRect(x+7,y+16,2,34);ctx.fillRect(x,y+30,16,2);
   }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  textures.push(map);
  const surface=new THREE.MeshStandardMaterial({map,roughness:.9});
  materials.set(stone,surface);
  return surface;
 }
 const limestone=facade('#a49377','#bfb092','#343a3b',true);
 const brick=facade('#886955','#ab8c75','#333b42');
 const offices=facade('#98938b','#c0b9a8','#485761');
 const glass=facade('#6d838d','#a0abb0','#354d5a');
 const quarry=0x8c8275, coping=0xb5aa98, roof=0x3e4547, green=0x526e60;
 const treeGeo=new THREE.IcosahedronGeometry(1,1);
 const lampGeo=new THREE.SphereGeometry(.20,8,6);
 const sphereGeo=new THREE.SphereGeometry(1,12,8);
 shapes.push(treeGeo,lampGeo,sphereGeo);

 function tree(parent,x,z,size,variant) {
  box(parent,x,4.6,z,.42,4.6,.42,0x554539);
  for(let i=0;i<5;i++){
   const angle=i*2.39+variant;
   const crown=mesh(treeGeo,[0x485635,0x53603b,0x606946][(i+variant)%3],parent,x+Math.cos(angle)*size*.38,6.1+size*.22+(i%2),z+Math.sin(angle)*size*.38);
   crown.scale.set(size*.65,size*.88,size*.62);
   crown.rotation.y=angle;
  }
 }
 function riverwalk(parent,x,z) {
  box(parent,x,1.05,z,3.8,4.1,sectionLength+1,quarry);
  box(parent,x,3.24,z,4.2,.36,sectionLength+1,coping);
  box(parent,x+Math.sign(x)*8,2.4,z,15.8,1.2,sectionLength+1,0x75746e);
  for(let i=-1;i<=1;i++){
   const postZ=z+i*52;
   box(parent,x,5.25,postZ,.13,4.05,.13,0x313d3b);
   mesh(lampGeo,0xe5d9bb,parent,x,7.33,postZ);
   box(parent,x-Math.sign(x)*2,2.8,postZ+8,.40,.65,.42,0x3a4040);
  }
 }
 // The embankments extend through and beyond the landmark stretch.
 function embankment(parent,z,variant,urbanTail=false) {
  for(const side of [-1,1]){
   const x=side*bank;
   riverwalk(parent,x,z);
   for(let i=0;i<4;i++){
    const blockZ=z-63+i*42;
    const seed=(variant*17+i*11+(side===1?9:0))%23;
    const landmarkClear=side===1?blockZ>=-65&&blockZ<=155: blockZ>=155&&blockZ<=555;
    if(urbanTail||!landmarkClear){
     const height=12+seed*.82;
     const finish=[brick,offices,glass][seed%3];
     box(parent,x+side*25,3+height/2,blockZ,17+seed*.45,height,24+seed*.3,finish);
     box(parent,x+side*25,3.25+height,blockZ,18+seed*.45,.60,25+seed*.3,coping);
    }
    if(seed%3===0)tree(parent,x+side*8,blockZ,3+seed*.05,seed);
   }
  }
 }
 for(let i=0;i<18;i++)embankment(landmarks,i*sectionLength-180,i);
 for(let i=0;i<10;i++){
  const segment=new THREE.Group();
  embankment(segment,0,i+18,true);
  group.add(segment);
  tail.push(segment);
 }

 // Stone piers with curved intrados. Every arch has an open navigable passage.
 function bridge(z,style,arches=5) {
  const archWidth=(bank+5)*2/arches;
  const profile=new THREE.Shape();
  const half=archWidth/2, opening=half-1.6;
  profile.moveTo(-half,-2);
  profile.lineTo(-opening,-2);
  profile.lineTo(-opening,3.6);
  profile.absarc(0,3.6,opening,Math.PI,0,true);
  // Flatten the arch above the spring line for the low Thames road decks.
  profile.lineTo(opening,-2);
  profile.lineTo(half,-2);
  profile.lineTo(half,opening+6.6);
  profile.lineTo(-half,opening+6.6);
  profile.closePath();
  const arch=new THREE.ExtrudeGeometry(profile,{depth:9,bevelEnabled:false,curveSegments:26});
  const positions=arch.getAttribute('position');
  for(let i=0;i<positions.count;i++){
   const y=positions.getY(i);
   if(y>3.6)positions.setY(i,3.6+(y-3.6)*.50);
  }
  arch.computeVertexNormals();arch.computeBoundingBox();arch.computeBoundingSphere();
  shapes.push(arch);
  const deck=3.6+(opening+3)*.50;
  for(let i=0;i<arches;i++){
   const x=(i-(arches-1)/2)*archWidth;
   mesh(arch,style,landmarks,x,0,z-4.5);
   box(landmarks,x-half,1.4,z,3.8,5,11.8,coping);
   for(let j=0;j<5;j++)box(landmarks,x-half+2+j*archWidth/5,deck+.48,z-4.76,.17,.85,.23,style);
  }
  box(landmarks,0,deck+.18,z,(bank+5)*2,.36,9.7,coping);
  box(landmarks,0,deck+.95,z-4.74,(bank+5)*2,.16,.28,style);
  for(const x of [-55,-27,0,27,55]){
   box(landmarks,x,deck+1.85,z-4.58,.15,3,.18,0x304439);
   mesh(lampGeo,0xe8dbc1,landmarks,x,deck+3.43,z-4.58);
  }
 }
 bridge(westminster,green,7);
 bridge(waterloo,0xa6a49b,5);
 bridge(blackfriars,0x724b45,5);

 const spire=new THREE.ConeGeometry(1,1,4);
 spire.rotateY(Math.PI/4);
 shapes.push(spire);
 function pointedRoof(parent,x,y,z,width,height,depth,color) {
  const part=mesh(spire,color,parent,x,y,z);
  part.scale.set(width*.707,height,depth*.707);
 }
 function clockFace() {
  const face=document.createElement('canvas');
  face.width=face.height=256;
  const ctx=face.getContext('2d');
  ctx.translate(128,128);
  ctx.fillStyle='#efe2b7';ctx.beginPath();ctx.arc(0,0,122,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#51472d';ctx.lineWidth=7;ctx.stroke();
  for(let i=0;i<12;i++){
   ctx.save();ctx.rotate(i*Math.PI/6);ctx.fillStyle='#332c24';ctx.fillRect(-3,-106,6,14);ctx.restore();
  }
  ctx.strokeStyle='#302a23';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(-31,-39);ctx.lineTo(0,0);ctx.lineTo(61,-32);ctx.stroke();
  const map=new THREE.CanvasTexture(face);map.colorSpace=THREE.SRGBColorSpace;textures.push(map);
  const finish=new THREE.MeshStandardMaterial({map,transparent:true,alphaTest:.5,roughness:.6});
  materials.set('clock',finish);
  return finish;
 }
 const clock=clockFace();
 const disk=new THREE.PlaneGeometry(5.3,5.3);
 shapes.push(disk);
 for(let i=0;i<8;i++){
  const z=-54+i*24;
  box(landmarks,bank+12,14,z,17,22,25,limestone);
  box(landmarks,bank+2.9,22.5,z,.9,4.8,25,coping);
  pointedRoof(landmarks,bank+13,28,z,17,7,26,roof);
  for(const dz of [-9,9]){
   box(landmarks,bank+3.7,17,z+dz,1.1,26,1.25,coping);
   pointedRoof(landmarks,bank+3.7,31,z+dz,2,4,2,roof);
  }
 }
 const towerX=bank+10,towerZ=132;
 box(landmarks,towerX,24,towerZ,10.6,43.5,10.6,limestone);
 for(const x of [-4.75,4.75])for(const z of [-4.75,4.75]){
  box(landmarks,towerX+x,25,towerZ+z,1,45,1,coping);
  pointedRoof(landmarks,towerX+x,51,towerZ+z,2.3,6,2.3,roof);
 }
 box(landmarks,towerX,46.6,towerZ,11.5,7.6,11.5,0xa78c5d);
 for(let side=0;side<4;side++){
  const angle=side*Math.PI/2;
  const dial=mesh(disk,clock,landmarks,towerX+Math.sin(angle)*5.77,47,towerZ+Math.cos(angle)*5.77);
  dial.rotation.y=angle;
 }
 box(landmarks,towerX,51.25,towerZ,12.2,1.3,12.2,coping);
 pointedRoof(landmarks,towerX,61,towerZ,11,18,11,roof);
 box(landmarks,towerX,71,towerZ,.29,5.5,.29,0xa6895d);

 function bar(parent,from,to,radius,color) {
  const delta=new THREE.Vector3().subVectors(to,from);
  const midpoint=new THREE.Vector3().addVectors(from,to).multiplyScalar(.5);
  const beam=box(parent,midpoint.x,midpoint.y,midpoint.z,radius,delta.length(),radius,color);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
 }
 const wheelX=-bank-15,wheelY=45,wheelZ=360;
 const wheel=new THREE.Group();
 wheel.position.set(wheelX,wheelY,wheelZ);
 wheel.rotation.y=-.58;
 landmarks.add(wheel);
 const ring=new THREE.TorusGeometry(38,.33,7,72);
 shapes.push(ring);
 const rotor=new THREE.Group();
 wheel.add(rotor);
 mesh(ring,0xcacccd,rotor,0,0,0);
 const capsules=[];
 for(let i=0;i<32;i++){
  const angle=i*Math.PI/16,x=Math.cos(angle)*38,y=Math.sin(angle)*38;
  if(i%2===0)bar(rotor,new THREE.Vector3(),new THREE.Vector3(x,y,0),.08,0xb7bdbe);
  const cabin=new THREE.Group();
  cabin.position.set(x,y,0);
  rotor.add(cabin);
  capsules.push(cabin);
  const shell=mesh(sphereGeo,0xc1cccf,cabin,0,0,0);
  shell.scale.set(1.48,.76,.72);
  box(cabin,0,0,.57,1.65,.43,.18,0x5d7884);
 }
 for(const x of [-17,17])bar(wheel,new THREE.Vector3(x,-42,-12),new THREE.Vector3(0,0,0),1.25,0xc4c6c3);
 box(wheel,0,0,0,2.2,2.2,3.6,0xc8ccce);
 for(let i=0;i<4;i++)box(landmarks,-bank-20,7.4,220+i*29,23,9,28,limestone);

 for(const x of [-35,35]){
  box(landmarks,x,18,towerBridge,12,39,14,limestone);
  box(landmarks,x,38,towerBridge,13,3,15,coping);
  pointedRoof(landmarks,x,47,towerBridge,13,16,15,roof);
  for(const dx of [-5,5])for(const dz of [-5.5,5.5]){
   box(landmarks,x+dx,35,towerBridge+dz,2.2,15,2.2,coping);
   pointedRoof(landmarks,x+dx,44,towerBridge+dz,2.6,6,2.6,roof);
  }
  for(const side of [-1,1]){
   const sign=Math.sign(x);
   bar(landmarks,new THREE.Vector3(x,25,towerBridge+side*5),new THREE.Vector3(sign*bank,8,towerBridge+side*5),.64,0x5683a0);
  }
 }
 box(landmarks,0,7.6,towerBridge,146,1.5,10,0x566776);
 for(const z of [-3.8,3.8])box(landmarks,0,30,towerBridge+z,70,2,2.4,0x65819a);

 function vessel(x,z,fixed) {
  const boat=new THREE.Group();
  group.add(boat);
  const hull=mesh(sphereGeo,0x263542,boat,0,.14,0);
  hull.scale.set(2.15,.85,10);
  box(boat,0,.87,0,3.65,.55,13.3,0xe4e0d4);
  box(boat,0,1.54,-1,3.2,1.05,9.6,offices);
  box(boat,0,2.14,-1,3.5,.20,10.2,0xe4e0d4);
  box(boat,0,2.58,-3,.43,.85,.43,0x4d565a);
  traffic.push({boat,x,z,fixed});
 }
 vessel(-34,105,false);
 vessel(55,70,true);
 vessel(-53,465,true);
 vessel(34,610,false);

 // Merge static meshes by material to keep the mirror pass affordable on phones.
 function batch(parent) {
  const byMaterial=new Map();
  parent.updateWorldMatrix(true,false);
  const inverse=parent.matrixWorld.clone().invert();
  for(const child of [...parent.children]){
   if(!child.isMesh)continue;
   if(!byMaterial.has(child.material))byMaterial.set(child.material,[]);
   byMaterial.get(child.material).push(child);
  }
  for(const [finish,parts] of byMaterial){
   const positions=[],normals=[],uvs=[];
   const matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),point=new THREE.Vector3();
   for(const part of parts){
    const geo=part.geometry;
    const loc=geo.getAttribute('position'),normal=geo.getAttribute('normal'),uv=geo.getAttribute('uv');
    matrix.multiplyMatrices(inverse,part.matrixWorld);
    normalMatrix.getNormalMatrix(matrix);
    for(let i=0;i<(geo.index?.count??loc.count);i++){
     const j=geo.index?geo.index.getX(i):i;
     point.fromBufferAttribute(loc,j).applyMatrix4(matrix).toArray(positions,positions.length);
     point.fromBufferAttribute(normal,j).applyNormalMatrix(normalMatrix).toArray(normals,normals.length);
     uvs.push(uv.getX(j),uv.getY(j));
    }
    parent.remove(part);
   }
   const geo=new THREE.BufferGeometry();
   geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
   geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
   geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
   shapes.push(geo);
   parent.add(new THREE.Mesh(geo,finish));
  }
 }
 batch(landmarks);
 tail.forEach(batch);
 traffic.forEach(({boat})=>batch(boat));

 function update(distance,time) {
  landmarks.position.z=-distance;
  landmarks.visible=distance<3350;
  rotor.rotation.z=time*.0039;
  for(const cabin of capsules)cabin.rotation.z=-rotor.rotation.z;
  const tailStart=3060;
  const tailIndex=Math.max(0,Math.floor((distance-tailStart-240)/sectionLength));
  for(let i=0;i<tail.length;i++){
   const index=tailIndex+(i-tailIndex%tail.length+tail.length)%tail.length;
   tail[i].position.z=tailStart+index*sectionLength-distance;
  }
  for(const {boat,x,z,fixed} of traffic){
   const offset=fixed?z:((z+time*(x<0?1.9:-1.3)+11500)%1150)-180;
   boat.position.set(x,Math.sin(time*1.1+x)*.06,offset-distance);
   boat.visible=Math.abs(boat.position.z)<900;
   boat.rotation.y=x<0?0:Math.PI;
   boat.rotation.z=Math.sin(time*.7+x)*.015;
  }
 }
 update(0,0);
 return {group,update,dispose(){
  group.removeFromParent();
  geometry.dispose();shapes.forEach(shape=>shape.dispose());
  textures.forEach(texture=>texture.dispose());materials.forEach(finish=>finish.dispose());
 }};
}

import * as THREE from './vendor/three.module.js';

// A compressed river section in metres. Advancing moves the entire world by -distance.
const quay=46,sectionLength=96,bridgeCenter=89,bridgeWidth=104,bridgeDepth=24;
const archSpan=bridgeWidth/2;
const archHeight=x=>2.30+5.25*Math.sqrt(Math.max(0,1-(x/archSpan)**2));

const banks=[
 [
  ['quais-notre-rive-gauche','quais-notre-rive-droite'],
  ['quais-eiffel-rive-gauche','quais-eiffel-rive-droite'],
 ],
 [
  ['tamigi-westminster-rive-gauche','tamigi-westminster-rive-droite'],
  ['tamigi-torre-rive-gauche','tamigi-torre-rive-droite'],
 ],
];
export async function makeBridgeRoute(location) {
 const london=location==='thames';
 const shoreNames=banks[Number(london)].flat();
 const loader=new THREE.TextureLoader();
 const images=['media/thames/embankment.webp','media/paris-3d/ciel-de-la-seine.webp','media/paris-3d/facade-1.webp',
  'media/paris-3d/facade-2.webp','media/paris-3d/facade-3.webp','media/paris-3d/plane-tree.webp',...shoreNames.map(name=>`media/paris-3d/${name}.webp`)];
 const [stone,sky,...facades]=await Promise.all(images.map(async name=>{
  const texture=await loader.loadAsync(new URL(name,import.meta.url));
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
 }));
 const shoreTextures=facades.splice(4);
 const foliage=facades.pop();
 stone.wrapS=stone.wrapT=sky.wrapS=THREE.RepeatWrapping;
 const concrete=stone.clone();
 concrete.repeat.set(3,.8);
 const group=new THREE.Group();
 group.name=london?'Tamigi navigabile in 3D':'Senna navigabile in 3D';
 group.visible=false;
 const channel=new THREE.Group(),deck=new THREE.Group();
 deck.name=london?'Westminster Bridge':'Pont Alexandre III';
 group.add(channel);
 channel.add(deck);
 deck.position.z=bridgeCenter;
 const houseFinishes=facades.map(map=>new THREE.MeshStandardMaterial({map,roughness:.89,envMapIntensity:.22}));
 const dark=new THREE.MeshStandardMaterial({color:0x242e34,roughness:.77,metalness:.18});
 const iron=new THREE.MeshStandardMaterial({color:0x40525b,roughness:.67,metalness:.32,envMapIntensity:.55});
 const gilding=new THREE.MeshStandardMaterial({color:0xa98239,roughness:.42,metalness:.37,envMapIntensity:.84});
 const ashlar=new THREE.MeshStandardMaterial({map:stone,color:0xdfcec0,roughness:.89});
 const cutwater=new THREE.MeshStandardMaterial({map:stone,color:0x9a8b76,roughness:.95});
 const capstone=new THREE.MeshStandardMaterial({color:0xb1a48f,roughness:.83});
 const deckstone=new THREE.MeshStandardMaterial({map:concrete,color:0x9b8e79,roughness:.95,emissive:0xa9a092,emissiveMap:concrete,emissiveIntensity:.52});
 const paving=new THREE.MeshStandardMaterial({color:0x76736c,roughness:.92});
 const roof=new THREE.MeshStandardMaterial({color:0x42464c,roughness:.84});
 const glass=new THREE.MeshStandardMaterial({color:0xe9d7ab,emissive:0xffae51,emissiveIntensity:.12,roughness:.48});
 const vegetation=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.49,side:THREE.DoubleSide,roughness:1,envMapIntensity:.24});
 const materials=[...houseFinishes,dark,iron,gilding,ashlar,cutwater,capstone,deckstone,paving,roof,glass,vegetation];
 const cube=new THREE.BoxGeometry(1,1,1),ball=new THREE.SphereGeometry(1,10,7),peg=new THREE.CylinderGeometry(1,1,1,10),plane=new THREE.PlaneGeometry(1,1);
 const geometries=[cube,ball,peg,plane];
 function part(parent,geometry,finish,x,y,z,sx=1,sy=1,sz=1){
  const item=new THREE.Mesh(geometry,finish);
  item.position.set(x,y,z);
  item.scale.set(sx,sy,sz);
  parent.add(item);
  return item;
 }
 function box(parent,finish,x,y,z,w,h,d){
  return part(parent,cube,finish,x,y,z,w,h,d);
 }
 function rail(parent,finish,x1,y1,z1,x2,y2,z2,width){
  const vector=new THREE.Vector3(x2-x1,y2-y1,z2-z1);
  const beam=box(parent,finish,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,width,vector.length(),width);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vector.normalize());
  return beam;
 }

 // Closed meshes for the deck and ribs; the ellipse below is an open navigable passage.
 function archSolid(span,zMin,zMax,bottom,top){
  const position=[],uv=[];
  const bottomAt=x=>bottom(x),topAt=x=>top(x);
  function face(a,b,c,d,repeat,depth){const corners=[a,b,c,a,c,d];position.push(...corners.flat());uv.push(0,0,repeat,0,repeat,depth,0,0,repeat,depth,0,depth);}
  for(let i=0;i<64;i++){
   const x0=-span+2*span*i/64,x1=-span+2*span*(i+1)/64;
   const y0=bottomAt(x0),y1=bottomAt(x1),t0=topAt(x0),t1=topAt(x1);
   const repeat=(x1-x0)/1.9, depth=(zMax-zMin)/3.2;
   face([x0,y0,zMin],[x1,y1,zMin],[x1,y1,zMax],[x0,y0,zMax],repeat,depth);
   face([x0,t0,zMax],[x1,t1,zMax],[x1,t1,zMin],[x0,t0,zMin],repeat,depth);
   face([x1,y1,zMin],[x0,y0,zMin],[x0,t0,zMin],[x1,t1,zMin],repeat,Math.max(.15,(t0-y0)/2.8));
   face([x0,y0,zMax],[x1,y1,zMax],[x1,t1,zMax],[x0,t0,zMax],repeat,Math.max(.15,(t0-y0)/2.8));
  }
  for(const x of [-span,span]){
   const y=bottomAt(x),t=topAt(x);
   const corners=[[x,y,zMin],[x,y,zMax],[x,t,zMax],[x,t,zMin]];
   if(x>0)corners.reverse();
   face(...corners,1,1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  geometries.push(geo);
  return geo;
 }

 if(!london){
 const roadTop=x=>8.55+.10*(1-(x/archSpan)**2);
 const underside=part(deck,archSolid(archSpan,-bridgeDepth/2,bridgeDepth/2,archHeight,roadTop),deckstone,0,0,0);
 underside.castShadow=true;
 for(const z of [-11.4,-7.55,-3.85,0,3.85,7.55,11.4]){
  part(deck,archSolid(archSpan,z-.26,z+.26,x=>archHeight(x)-.27,x=>archHeight(x)+.08),iron,0,0,0);
 }
 for(const x of [-28,-18,-9,0,9,18,28]){
  const y=archHeight(x)-.075;
  box(deck,iron,x,y,0,.135,.18,bridgeDepth+.06);
 }
 for(const side of [-1,1]){
  const z=side*bridgeDepth/2;
  part(deck,archSolid(archSpan,z-.23,z+.23,x=>archHeight(x)-.36,x=>archHeight(x)+.25),iron,0,0,0);
  part(deck,archSolid(archSpan,z-.26,z+.26,x=>archHeight(x)-.22,x=>archHeight(x)-.15),gilding,0,0,0);
  box(deck,iron,0,8.48,z,bridgeWidth,.48,.53);
  box(deck,dark,0,9.82,z,bridgeWidth,.095,.16);
  box(deck,iron,0,8.94,z,bridgeWidth,.088,.12);
  for(let x=-50;x<=50;x+=1.13)box(deck,iron,x,9.36,z,.072,.91,.095);
  for(let x=-46;x<=46;x+=4.5){
   const y=archHeight(x)+.04;
   const zFace=z+side*.26;
   rail(deck,iron,x-.32,y+.30,zFace,x-.32,8.36,zFace,.11);
   const rosette=part(deck,ball,gilding,x,y+.31,zFace,.10,.10,.055);
   rosette.rotation.y=Math.PI/5;
  }
 }
 }
 function streetlamp(parent,x,y,z,ornate=false){
  part(parent,peg,dark,x,y+1.48,z,.076,2.95,.076);
  part(parent,peg,iron,x,y+.16,z,.195,.32,.195);
  part(parent,ball,glass,x,y+3.12,z,.18,.27,.18);
  part(parent,ball,dark,x,y+3.37,z,.205,.09,.205);
  if(ornate){
   for(const side of [-1,1]){
    rail(parent,dark,x,y+2.35,z,x+side*.57,y+2.70,z,.065);
    part(parent,ball,glass,x+side*.57,y+2.81,z,.15,.23,.15);
    part(parent,ball,dark,x+side*.57,y+3.03,z,.17,.08,.17);
   }
  }
 }
 if(london){
  const green=new THREE.MeshStandardMaterial({color:0x577060,metalness:.27,roughness:.72});
  materials.push(green);
  const halfSpan=bridgeWidth/14;
  for(let n=-3;n<=3;n++){
   const x=n*halfSpan*2;
   const curve=u=>1.15+4.72*Math.sqrt(Math.max(0,1-(u/halfSpan)**2));
   const span=part(deck,archSolid(halfSpan,-bridgeDepth/2,bridgeDepth/2,curve,()=>6.75),deckstone,x,0,0);
   span.castShadow=true;
   for(const z of [-12.15,12.15])part(deck,archSolid(halfSpan,z-.18,z+.18,u=>curve(u)-.12,u=>curve(u)+.42),green,x,0,0);
  }
  for(let n=-3.5;n<=3.5;n++){
   const x=n*halfSpan*2;
   box(deck,cutwater,x,1.22,0,1.7,5.25,bridgeDepth+2.3);
   for(const z of [-12.14,12.14])streetlamp(deck,x,7.63,z,true);
  }
  for(const z of [-12.12,12.12]){
   box(deck,green,0,6.70,z,bridgeWidth,.30,.48);
   box(deck,green,0,7.88,z,bridgeWidth,.14,.25);
   for(let x=-51;x<51;x+=1.3){
    box(deck,green,x,7.32,z,.09,1,.16);
    rail(deck,green,x+.09,6.91,z,x+1.12,7.73,z,.068);
    rail(deck,green,x+.09,7.73,z,x+1.12,6.91,z,.068);
   }
  }
 }else{
 for(const z of [-12.24,12.24])for(const x of [-37,-24,-12,0,12,24,37])streetlamp(deck,x,8.70,z,true);
 for(const x of [-47,47])for(const z of [-12.2,12.2]){
  box(deck,ashlar,x,8.24,z,4.2,16.9,4.25);
  box(deck,capstone,x,16.45,z,4.7,.58,4.6);
  box(deck,gilding,x,17,z,2.45,.60,2.36);
  // Approximate gilded winged ornaments above each stone end pier.
  part(deck,ball,gilding,x,18,z,.93,.68,.43);
  const body=part(deck,ball,gilding,x-.68,18.55,z,.31,.76,.38);body.rotation.z=.33;
  part(deck,ball,gilding,x-.98,19.04,z,.37,.31,.29);
  for(const f of [-1,1]){
   const wing=part(deck,ball,gilding,x+.40,18.62,z+f*.42,.23,.88,.13);
   wing.rotation.z=-.49;wing.rotation.x=f*.40;
   rail(deck,gilding,x-.53,17.92,z+f*.17,x-1.09,17.35,z+f*.25,.14);
   rail(deck,gilding,x+.68,17.94,z+f*.15,x+.76,17.35,z+f*.25,.15);
  }
 }

 }
 // The third crossing shares the same world and has its own traversable opening.
 const additional=new THREE.Group();
 additional.name=london?'Hungerford e Golden Jubilee Bridges':'Pont de l’Archevêché';
 additional.position.z=london?182:34;
 channel.add(additional);
 if(london){
  const pale=new THREE.MeshStandardMaterial({color:0xc2c3b9,metalness:.18,roughness:.71});
  materials.push(pale);
  box(additional,iron,0,6.45,0,bridgeWidth,1.35,7.3).castShadow=true;
  for(const z of [-5,5]){
   box(additional,pale,0,6.05,z,bridgeWidth,.60,2.4);
   box(additional,pale,0,6.49,z,bridgeWidth,.08,.14);
   for(const base of [-38,-19,19,38]){
    rail(additional,pale,base,6.1,z,base+Math.sign(base)*2.65,14.4,z+.9,.28);
    for(const offset of [-9,-6,-3,3,6,9]){
     rail(additional,pale,base+Math.sign(base)*2.65,14.4,z+.9,base+offset,6.30,z,.055);
    }
   }
  }
  for(const x of [-39,-16,16,39])box(additional,cutwater,x,1.35,0,2.30,6.65,11.1);
 }else{
  const arch=u=>1.15+3.45*Math.sqrt(Math.max(0,1-(u/16)**2));
  for(const x of [-32,0,32]){
   const vault=part(additional,archSolid(16,-3.6,3.6,arch,()=>5.45),deckstone,x,0,0);
   vault.castShadow=true;
   for(const z of [-3.65,3.65])part(additional,archSolid(16,z-.13,z+.13,u=>arch(u)-.1,u=>arch(u)+.32),capstone,x,0,0);
  }
  for(const x of [-48,-16,16,48])box(additional,ashlar,x,.85,0,1.90,4.14,8.5);
  for(const z of [-3.65,3.65])box(additional,ashlar,0,5.89,z,96,.86,.37);
 }

 // The downstream crossing is present in the same scene, including through the first arch.
 const downstream=new THREE.Group();
 downstream.name=london?'Tower Bridge':'Pont d’Iéna';
 downstream.position.z=275;
 channel.add(downstream);
 if(london){
  const blue=new THREE.MeshStandardMaterial({color:0x48778d,roughness:.64,metalness:.30});
  const towerMaps=await loader.loadAsync(new URL('media/thames/tower-bridge.webp',import.meta.url));
  towerMaps.colorSpace=THREE.SRGBColorSpace;
  const towerFace=new THREE.MeshStandardMaterial({map:towerMaps,roughness:.88});
  materials.push(blue,towerFace);shoreTextures.push(towerMaps);
  const towerRoof=new THREE.ConeGeometry(1,1,4,1,false,Math.PI/4);
  geometries.push(towerRoof);
  box(downstream,deckstone,0,7.20,0,bridgeWidth,1.65,13.6).castShadow=true;
  for(const x of [-24,24]){
   box(downstream,cutwater,x,1.05,0,12.1,4.8,17.4);
   box(downstream,towerFace,x,17,0,9.3,28,12.8);
   box(downstream,capstone,x,30.5,0,10.5,1.4,13.6);
   part(downstream,towerRoof,roof,x,34.8,0,7.2,8.2,9.7);
   for(const dx of [-3.6,3.6])for(const dz of [-5,5]){
    box(downstream,ashlar,x+dx,29,dz,1.65,8,1.65);
    part(downstream,towerRoof,roof,x+dx,34,dz,1.55,3.3,1.55);
   }
  }
  for(const z of [-5.95,5.95]){
   box(downstream,blue,0,23.8,z,48,2.1,1.35);
   box(downstream,blue,0,8.53,z,104,.14,.21);
   for(let x=-49;x<50;x+=2.1)box(downstream,blue,x,8.18,z,.12,.63,.17);
   for(const sign of [-1,1]){
    for(let i=0;i<8;i++){
     const a=i/8,b=(i+1)/8;
     const cableY=t=>7.9+14*(1-t)**2;
     rail(downstream,blue,sign*(24+28*a),cableY(a),z,sign*(24+28*b),cableY(b),z,.23);
     if(i>0)rail(downstream,blue,sign*(24+28*a),8.36,z,sign*(24+28*a),cableY(a),z,.13);
    }
   }
  }
 }else{
 for(const x of [-38.4,-19.2,0,19.2,38.4]){
  const curve=u=>1.35+4.22*Math.sqrt(Math.max(0,1-(u/9.6)**2));
  part(downstream,archSolid(9.6,-6.8,6.8,curve,()=>6.65),ashlar,x,0,0);
  for(const z of [-6.91,6.91])part(downstream,archSolid(9.6,z-.18,z+.18,u=>curve(u)-.19,u=>curve(u)+.32),capstone,x,0,0);
 }
 for(const x of [-48,-28.8,-9.6,9.6,28.8,48])box(downstream,cutwater,x,1.05,0,2.4,5.75,16.3);
 for(const z of [-7,7]){
  box(downstream,capstone,0,7.22,z,96,1.14,.47);
  for(const x of [-38,-19,0,19,38])streetlamp(downstream,x,6.65,z);
 }

 }

 // The earlier photographic banks are projected onto fixed shoreline surfaces.
 // These surfaces move with the quays, including in the reflection pass.
 function photographicBank(texture,side,from,length){
  const position=[],uv=[],indices=[],shoreAlong=[];
  const samples=56;
  for(let i=0;i<=samples;i++){
   const nearToFar=i/samples;
   const depth=(1/(1-.58*nearToFar)-1)/(1/.42-1);
   const z=from+depth*length;
   const rise=24/(1-.58*nearToFar);
   const u=side>0?nearToFar:1-nearToFar;
   for(let j=0;j<=1;j++){
    position.push(side*(quay-2.42),j?rise:-.34,z);
    uv.push(u,j);
    shoreAlong.push(depth);
   }
   if(i<samples){
    const a=2*i;
    indices.push(a,a+2,a+1,a+1,a+2,a+3);
   }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.setAttribute('shoreAlong',new THREE.Float32BufferAttribute(shoreAlong,1));
  geometries.push(geo);
  const material=new THREE.MeshBasicMaterial({
   map:texture,alphaTest:.035,side:THREE.DoubleSide,transparent:true,depthWrite:false,toneMapped:false
  });
  // Blend neighbouring pieces of the bank in world space at their overlapping ends.
  material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute float shoreAlong; varying float along;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nalong=shoreAlong;');
   shader.fragmentShader='varying float along;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    '#include <map_fragment>\ndiffuseColor.a*=smoothstep(0.,.135,along)*(1.-smoothstep(.88,1.,along));');
  };
  material.customProgramCacheKey=()=> 'bank-photo-edge';
  materials.push(material);
  part(channel,geo,material,0,0,0);
 }
 for(const [index,texture] of shoreTextures.slice(0,4).entries()){
  const second=index>=2;
  const from=second?124:london?-25:12;
  photographicBank(texture,index%2?-1:1,from,second?331:181-from);
 }

 // Build depth in front of and behind the bridge: walls, terraces, trees, and roof volumes.
 function tiledBlock(parent,finish,x,y,z,w,h,d){
  const geometry=new THREE.BoxGeometry(w,h,d);
  const vertex=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv');
  for(let i=0;i<vertex.count;i++){
   const bankFace=Math.abs(normal.getX(i))>.5;
   uv.setXY(i,(bankFace?vertex.getZ(i)+z:vertex.getX(i)+x)/4.3,(vertex.getY(i)+y)/2.8);
  }
  geometries.push(geometry);
  return part(parent,geometry,finish,x,y,z);
 }
 function house(parent,side,x,z,w,h,variant,baseY=4.2){
  const depth=12+(variant%3)*1.3,finish=houseFinishes[variant%houseFinishes.length];
  const y=baseY+h/2;
  box(parent,finish,x,y,z,depth,h,w);
  box(parent,capstone,x,baseY+h+.13,z,depth+.78,.38,w+.65);
  const top=part(parent,peg,roof,x,baseY+h+2.1,z,1,1,1);
  // Mansard profile, oriented along the quay.
  const mansard=new THREE.CylinderGeometry(1,1.43,1,4,1,false,Math.PI/4);
  geometries.push(mansard);
  top.geometry=mansard;
  top.scale.set(depth*.55,4.25,w*.55);
  for(const offset of [-.25,.25]){
   const stemZ=z+offset*w;
   box(parent,ashlar,x+side*2.35,baseY+h+4.4,stemZ,1.05,2.2,1.05);
   box(parent,dark,x+side*2.35,baseY+h+5.55,stemZ,1.25,.19,1.24);
  }
  for(const delta of [-h*.29,h*.31])box(parent,capstone,x-side*(depth/2+.055),y+delta,z,.16,.13,w+.28);
 }
 function cityTree(parent,x,y,z,size,angle){
  for(const facing of [angle,angle+Math.PI/2]){
   const tree=part(parent,plane,vegetation,x,y+size*.50,z,size*.88,size,1);
   tree.rotation.y=facing;
  }
 }
 function embankment(index){
  const segment=new THREE.Group();
  const background=new THREE.Group();segment.add(background);
  for(const side of [-1,1]){
   const x=side*quay;
   tiledBlock(segment,ashlar,x,1.16,0,4.4,4.76,sectionLength+.08);
   tiledBlock(segment,cutwater,x-side*2.07,.05,0,.56,1.64,sectionLength+.08);
   box(segment,capstone,x,3.60,0,4.7,.36,sectionLength+.08);
   box(segment,paving,x+side*7.9,3.43,0,14.4,.36,sectionLength+.08);
   box(segment,iron,x-side*1.93,4.51,0,.10,.085,sectionLength+.08);
   box(segment,iron,x-side*1.93,4.05,0,.07,.07,sectionLength+.08);
   for(let z=-46;z<48;z+=2.6)box(segment,iron,x-side*1.93,4.14,z,.083,.87,.084);
   for(const z of [-33,0,33])streetlamp(segment,x-side*.9,3.8,z);
   for(let n=0;n<4;n++){
    const z=-36+n*24;
    const variant=(17*index+n*11+(side<0?5:0))%19;
    if(variant%7!==0)house(background,side,x+side*(16+(variant%6)),z,19+variant%5,16+(variant%6)*1.6,variant);
    if(n%2!==index%2)cityTree(background,x+side*4.4,3.56,z+2,8.5+(variant%4),.15*n);
   }
  }
  group.add(segment);
  return {segment,background};
 }
 // Submit the stone, foliage, and railing in batches instead of hundreds of separate draw calls.
 function merge(parent){
  const buckets=new Map();
  parent.updateWorldMatrix(true,true);
  const base=parent.matrixWorld.clone().invert();
  for(const original of [...parent.children]){
   if(!original.isMesh)continue;
   const key=original.material.uuid+Number(original.castShadow);
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(original);
  }
  const matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),v=new THREE.Vector3();
  for(const meshes of buckets.values()){
   const vertices=[],normals=[],uvs=[];
   for(const mesh of meshes){
    const geometry=mesh.geometry;
    const source=geometry.attributes;
    matrix.multiplyMatrices(base,mesh.matrixWorld);
    normalMatrix.getNormalMatrix(matrix);
    for(let i=0;i<(geometry.index?.count??source.position.count);i++){
     const n=geometry.index?geometry.index.getX(i):i;
     v.fromBufferAttribute(source.position,n).applyMatrix4(matrix).toArray(vertices,vertices.length);
     v.fromBufferAttribute(source.normal,n).applyNormalMatrix(normalMatrix).toArray(normals,normals.length);
     uvs.push(source.uv.getX(n),source.uv.getY(n));
    }
    parent.remove(mesh);
   }
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
   geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
   geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
   geometries.push(geometry);
   const batch=new THREE.Mesh(geometry,meshes[0].material);
   batch.castShadow=meshes[0].castShadow;
   parent.add(batch);
  }
 }
 merge(deck);merge(downstream);merge(additional);
 const crossings=[[deck,bridgeDepth*.5],[additional,london?6.2:3.6],[downstream,6.8]];
 const sections=Array.from({length:8},(_,index)=>embankment(index+1));
 sections.forEach(({segment,background})=>{merge(segment);merge(background);});
 function update(distance){
  channel.position.z=-distance;
  const first=Math.floor((distance-120)/sectionLength);
  sections.forEach(({segment,background},index)=>{
   const tile=first+((index-first)%sections.length+sections.length)%sections.length;
   const center=tile*sectionLength;
   segment.position.z=center-distance;
   background.visible=center<48||center===192||center>421;
  });
  let axial=Infinity,halfDepth=0;
  for(const [bridge,depth] of crossings){
   const relative=bridge.position.z-distance;
   if(Math.abs(relative)<Math.abs(axial)){axial=relative;halfDepth=depth;}
  }
  return {axial,halfDepth};
 }
 update(0);
 return {group,sky,bridgeCenter,bridgeDepth,update,dispose(){
  group.removeFromParent();
  [stone,sky,concrete,foliage,...facades,...shoreTextures].forEach(t=>t.dispose());
  materials.forEach(m=>m.dispose());
  geometries.forEach(g=>g.dispose());
 }};
}

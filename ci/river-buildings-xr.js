import * as THREE from './vendor/three.module.js';

import {riverItineraries,positionAlong} from './river-itinerary.js';
import {riverfronts} from './riverfront.js';

const sectionLength=96,bridgeCenter=89,bridgeWidth=104,bridgeDepth=24;
const archSpan=bridgeWidth/2;
const quayLevel=3.78;
const archHeight=x=>2.30+5.25*Math.sqrt(Math.max(0,1-(x/archSpan)**2));

export async function makeBridgeRoute(location,{compact=false}={}) {
 const london=location==='thames';
 const itinerary=riverItineraries[location],quay=london?72:46;
 const loader=new THREE.TextureLoader();
 const images=['media/thames/embankment.webp',london?'media/paris-3d/ciel-du-tamigi.webp':'media/paris-3d/ciel-de-la-seine.webp','media/paris-3d/facade-1.webp',
  'media/paris-3d/facade-2.webp','media/paris-3d/facade-3.webp','media/paris-3d/plane-tree.webp',
  ...(london?['media/paris-3d/westminster-palace.webp','media/paris-3d/county-photographic.webp']:[])];
 const landmarksByRoute=riverfronts[location];
 const frontageKeys=[...new Set(landmarksByRoute.flatMap(block=>block.parts.map(part=>part.texture)))];
 const [bankTextures,bridgeTextures,landmark,facadeTextures,cityTextures,closeupTextures,frontageTextures]=await Promise.all([
  Promise.all(images.map(name=>loadTexture(name,true))),
  Promise.all(['ashlar','granite','paint','iron'].map(async name=>[
   name,await loadTexture(`media/paris-3d/bridge-${name}-color.webp`,true,true),
   await loadTexture(`media/paris-3d/bridge-${name}-surface.webp`,false,true),
  ])),
  loadTexture(london?'media/paris-3d/elizabeth-tower.webp':'media/paris-3d/tour-eiffel.webp',true),
  Promise.all((london?['westminster-span-0','westminster-span-1','westminster-span-2']:['alexandre-relief'])
   .map(name=>loadTexture(`media/paris-3d/${name}.webp`,true))),
  Promise.all(['south-bank','city-glass','warehouse-arches','warehouse-balconies','new-crane-wharf','rotherhithe-facade','rotherhithe-windows']
   .map(name=>loadTexture(`media/river-itinerary/${name}.webp`,true))),
  Promise.all((london?['waterloo','blackfriars']:['neuf','limestone']).map(name=>
   loadTexture(`media/river-closeup/${name}.webp`,true,true))),
  Promise.all(frontageKeys.map(key=>loadTexture(`media/riverfront/${key}.webp`,true))),
 ]);
 async function loadTexture(path,color, repeat=false){
  const texture=await loader.loadAsync(new URL(path,import.meta.url));
  if(color)texture.colorSpace=THREE.SRGBColorSpace;
  if(repeat)texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
 }
 const [stone,sky,...facades]=bankTextures;
 const shoreTextures=facades.splice(4);
 for(const photo of [...shoreTextures,...cityTextures,...facades])photo.anisotropy=8;
 landmark.anisotropy=8;
 const foliage=facades.pop();
 const surfaces=new Map(bridgeTextures.map(([name,color,detail])=>[name,{color,detail}]));
 stone.wrapS=stone.wrapT=sky.wrapS=THREE.RepeatWrapping;
 const group=new THREE.Group();
 group.name=london?'Tamigi navigabile in 3D':'Senna navigabile in 3D';
 group.visible=false;
 const channel=new THREE.Group(),deck=new THREE.Group();
 deck.name=london?'Westminster Bridge':'Pont Alexandre III';
 group.add(channel);
 channel.add(deck);
 deck.position.z=bridgeCenter;
 const houseFinishes=facades.map(map=>new THREE.MeshStandardMaterial({map,roughness:.89,envMapIntensity:.22}));
 // The alpha of each linear normal texture carries its registered roughness map.
 // Rock faces also pick up dampness and accumulated discoloration at the waterline.
 function bridgeFinish(surface,settings,{wetStone=false,photo=null}={}){
  const {color,detail}=surfaces.get(surface);
  const shaded=new THREE.MeshStandardMaterial({
   map:photo??color,normalMap:detail,normalScale:new THREE.Vector2(.56,.56),
   ...settings,
  });
  const shaderKey=Number(wetStone)+2*Number(Boolean(photo));
  shaded.customProgramCacheKey=()=>`bridge-photographic-${shaderKey}`;
  shaded.onBeforeCompile=shader=>{
   if(photo){
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
     '#include <uv_vertex>\nvNormalMapUv *= vec2(3.0,8.0);');
   }
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
    'float roughnessFactor = roughness * mix(.67,1.14,texture2D(normalMap,vNormalMapUv).a);');
   if(wetStone){
    shader.vertexShader='varying vec3 bridgePoint; varying float vaultFacing;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nbridgePoint=position;vaultFacing=normal.y;');
    shader.fragmentShader='varying vec3 bridgePoint; varying float vaultFacing;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float stoneStreak = sin(bridgePoint.x*1.72+sin(bridgePoint.z*2.15))*.48
                        +sin(bridgePoint.z*1.37+bridgePoint.x*.91)*.32;
     float moisture = 1.0-smoothstep(.22,1.36,bridgePoint.y+stoneStreak*.34);
     vec3 stoneMottle = mix(vec3(.81,.83,.80),vec3(1.09,1.07,1.02),.5+stoneStreak*.48);
     float vaultShade=mix(1.,.72,smoothstep(.18,.84,-vaultFacing));
     diffuseColor.rgb *= vaultShade * stoneMottle * mix(vec3(1.),vec3(.48,.53,.44),moisture*.78);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
     '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vaultShade * stoneMottle * (1.-.63*moisture);');
    shader.fragmentShader=shader.fragmentShader.replace('float roughnessFactor = roughness *',
     'float roughnessFactor = mix(roughness, .61, moisture*.59) *');
   }
  };
  if(!photo)shaded.userData.metreUV=surface==='paint'||surface==='iron'?[1.65,1.65]:[3.15,2.1];
  return shaded;
 }
 const dark=new THREE.MeshStandardMaterial({color:0x242e34,roughness:.77,metalness:.18});
 const iron=new THREE.MeshStandardMaterial({color:0x40525b,roughness:.67,metalness:.32,envMapIntensity:.55});
 const gilding=bridgeFinish('iron',{color:0xc39a46,roughness:.50,metalness:.48,envMapIntensity:.76});
 const ashlar=new THREE.MeshStandardMaterial({map:stone,bumpMap:stone,bumpScale:.105,color:0xfff0d7,emissive:0xddc9a9,emissiveMap:stone,emissiveIntensity:.70,roughness:.91});
 const cutwater=new THREE.MeshStandardMaterial({map:stone,bumpMap:stone,bumpScale:.13,color:0xc2b59b,emissive:0xc4b698,emissiveMap:stone,emissiveIntensity:.44,roughness:.95});
 const capstone=new THREE.MeshStandardMaterial({color:0xc5b6a0,emissive:0xb09e82,emissiveIntensity:.12,roughness:.83});
 const masonry=bridgeFinish('ashlar',{color:0xfff1d8,emissive:0xe5d6bd,emissiveMap:surfaces.get('ashlar').color,emissiveIntensity:.76,roughness:.89},{wetStone:true});
 const pierStone=bridgeFinish(london?'granite':'ashlar',{
  color:london?0xf3efe2:0xcfc0a4,emissive:0xc8beac,
  emissiveMap:surfaces.get(london?'granite':'ashlar').color,emissiveIntensity:.74,roughness:.91,
 },{wetStone:true});
 const coping=bridgeFinish('granite',{color:0xe5d6bd,emissive:0xc8bb9e,emissiveMap:surfaces.get('granite').color,emissiveIntensity:.56,roughness:.88});
 const archStone=bridgeFinish('ashlar',{color:0xfff7e6,emissive:0xeee0ca,emissiveMap:surfaces.get('ashlar').color,emissiveIntensity:.89,roughness:.90,side:THREE.DoubleSide},{wetStone:true});
 const paintedSteel=bridgeFinish('paint',{color:0xc8d4cd,emissive:0x839d98,emissiveMap:surfaces.get('paint').color,emissiveIntensity:.22,metalness:.23,roughness:.68,envMapIntensity:.53});
 const structuralIron=bridgeFinish('iron',{color:0x9ca8a7,emissive:0x82918d,emissiveMap:surfaces.get('iron').color,emissiveIntensity:.27,metalness:.54,roughness:.74,envMapIntensity:.55});
 const paving=new THREE.MeshStandardMaterial({color:0x76736c,roughness:.92});
 const roof=new THREE.MeshStandardMaterial({color:0x42464c,roughness:.84});
 const glass=new THREE.MeshStandardMaterial({color:0xe9d7ab,emissive:0xffae51,emissiveIntensity:.12,roughness:.48});
 const concrete=surfaceMap(closeupTextures[0],.86,.28);
 const quayMasonry=surfaceMap(closeupTextures[1],.91,.20);
 quayMasonry.color.setHex(london?0xcbc8bf:0xc9bbab);
 quayMasonry.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 quayPoint;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nquayPoint=position;');
  shader.fragmentShader='varying vec3 quayPoint;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float stoneVariation=.5+.22*sin(quayPoint.z*.71)+.17*sin(quayPoint.z*2.7+quayPoint.x*.20);
   float damp=1.-smoothstep(.03,1.22,quayPoint.y+stoneVariation*.45);
   vec3 tint=mix(vec3(.76,.80,.76),vec3(1.05,1.,.92),stoneVariation);
   diffuseColor.rgb*=tint*mix(vec3(1.),vec3(.39,.46,.39),damp*.65);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
   '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.-damp*.55;');
 };
 function surfaceMap(map,roughness,intensity){
  const material=new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:.033,roughness,
   emissiveMap:map,emissive:0xc2b7a3,emissiveIntensity:intensity});
  map.anisotropy=8;
  material.userData.metreUV=[4.3,2.8];
  return material;
 }
 const roundCornice=new THREE.CylinderGeometry(1,1,1,24);
 const warmVault=bridgeFinish('ashlar',{color:0xe8dbc4,emissive:0x9a8570,emissiveMap:surfaces.get('ashlar').color,emissiveIntensity:.23,side:THREE.DoubleSide,roughness:.99},{wetStone:true});
 const agedGreen=bridgeFinish('paint',{color:0x80977c,metalness:.27,roughness:.77});
 const offWhite=bridgeFinish('paint',{color:0xdfdbca,metalness:.18,roughness:.82});
 const vegetation=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.49,side:THREE.DoubleSide,roughness:1,envMapIntensity:.24});
 const materials=[concrete,quayMasonry,warmVault,agedGreen,offWhite,...houseFinishes,dark,iron,gilding,ashlar,cutwater,capstone,masonry,pierStone,coping,structuralIron,paving,roof,glass,vegetation,archStone,paintedSteel];
 const cube=new THREE.BoxGeometry(1,1,1),ball=new THREE.SphereGeometry(1,10,7),peg=new THREE.CylinderGeometry(1,1,1,10),plane=new THREE.PlaneGeometry(1,1);
 const geometries=[cube,ball,peg,plane,roundCornice];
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

 // The photographed iron follows the opening in the modeled structure.
 // Each stripe is rendered in world space and participates in the water reflection.
 function facingStrip(parent,finish,x,width,z,bottom,top){
  const pos=[],uv=[],tri=[];
  const columns=48;
  for(let i=0;i<=columns;i++){
   const u=i/columns, localX=(u-.5)*width;
   pos.push(x+localX,bottom(localX),z,x+localX,top(localX),z);
   const texU=z<0?1-u:u;
   uv.push(texU,0,texU,1);
   if(i<columns){const n=i*2;tri.push(n,n+2,n+1,n+1,n+2,n+3);}
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  geometries.push(geo);
  return part(parent,geo,finish,0,0,0);
 }
 const photoFaces=facadeTextures.map(map=>new THREE.MeshBasicMaterial({
  map,side:THREE.DoubleSide,toneMapped:false,alphaTest:london?0:.45,
 }));
 materials.push(...photoFaces);

 // Closed meshes for the deck and ribs; the ellipse below is an open navigable passage.
 function archSolid(span,zMin,zMax,bottom,top){
  const position=[],uv=[];
  function face(a,b,c,d,verticalAxis){
   for(const vertex of [a,b,c,a,c,d]){
    position.push(...vertex);
    uv.push(vertex[verticalAxis===0?2:0]/4.3,vertex[verticalAxis===2?2:1]/2.8);
   }
  }
  for(let i=0;i<64;i++){
   const x0=-span+2*span*i/64,x1=-span+2*span*(i+1)/64;
   const y0=bottom(x0),y1=bottom(x1),t0=top(x0),t1=top(x1);
   face([x0,y0,zMin],[x1,y1,zMin],[x1,y1,zMax],[x0,y0,zMax],2);
   face([x0,t0,zMax],[x1,t1,zMax],[x1,t1,zMin],[x0,t0,zMin],2);
   face([x1,y1,zMin],[x0,y0,zMin],[x0,t0,zMin],[x1,t1,zMin],1);
   face([x0,y0,zMax],[x1,y1,zMax],[x1,t1,zMax],[x0,t0,zMax],1);
  }
  for(const x of [-span,span]){
   const y=bottom(x),t=top(x);
   const corners=[[x,y,zMin],[x,y,zMax],[x,t,zMax],[x,t,zMin]];
   if(x>0)corners.reverse();
   face(...corners,0);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  geometries.push(geo);
  return geo;
 }

 // Cutwaters use the actual pointed profile on both faces and extend below the river.
 function stonePier(parent,x,base,top,width,depth,tip){
  const half=width/2,z=depth/2;
  const shape=new THREE.Shape();
  shape.moveTo(-half,-z+tip);shape.lineTo(0,-z);shape.lineTo(half,-z+tip);
  shape.lineTo(half,z-tip);shape.lineTo(0,z);shape.lineTo(-half,z-tip);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:top-base,bevelEnabled:false});
  geometry.rotateX(-Math.PI/2);
  const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv');
  for(let i=0;i<position.count;i++){
   const horizontal=Math.abs(normal.getX(i))>Math.abs(normal.getZ(i))?position.getZ(i):position.getX(i)+x;
   uv.setXY(i,horizontal/4.3,(position.getY(i)+base)/2.8);
  }
  geometries.push(geometry);
  part(parent,geometry,pierStone,x,base,0);
  part(parent,geometry,coping,x,top-.24,0,1.055,.25/(top-base),1.008);
 }
 function voussoirs(parent,x,span,rise,spring,faceZ){
  const direction=Math.sign(faceZ);
  const position=[],uv=[];
  const stones=24;
  for(let n=0;n<stones;n++){
   const a=Math.PI*(n+.035)/stones,b=Math.PI*(n+.965)/stones;
   const point=(angle,border)=>[
    x+(span+border)*Math.cos(angle),spring+(rise+border)*Math.sin(angle),
    faceZ+direction*(.04+border*.22),
   ];
   const corners=[point(a,.035),point(b,.035),point(b,.48),point(a,.48)];
   const start=.09+(n%3)*.255;
   const stoneUvs=[[start,.32],[start+.17,.32],[start+.17,.46],[start,.46]];
   const indices=direction>0?[3,2,1,3,1,0]:[0,1,2,0,2,3];
   for(const index of indices){
    position.push(...corners[index]);
    uv.push(...stoneUvs[index]);
   }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  // The face tiles are lit from both approaches, with gaps showing the stone behind.
  geometries.push(geo);
  return part(parent,geo,archStone,0,0,0);
 }

 if(!london){
  const paleFascia=bridgeFinish('paint',{color:0xf0eee3,roughness:.72,metalness:.20,
   emissive:0xcfcbc0,emissiveMap:surfaces.get('paint').color,emissiveIntensity:.39});
  materials.push(paleFascia);
  for(const x of [-49,49])tiledBlock(deck,masonry,x,2.38,0,6.1,7.96,bridgeDepth+.76);
  box(deck,paintedSteel,0,8.52,0,bridgeWidth,.26,bridgeDepth).castShadow=true;
  // Fifteen cast-steel ribs and transverse bracing are visible from the river.
  for(let n=-7;n<=7;n++){
   const z=n*1.65;
   part(deck,archSolid(archSpan,z-.085,z+.085,x=>archHeight(x)-.27,x=>archHeight(x)+.37),paintedSteel,0,0,0).castShadow=true;
   part(deck,archSolid(archSpan,z-.22,z+.22,x=>archHeight(x)-.35,x=>archHeight(x)-.25),structuralIron,0,0,0);
   for(let x=-46;x<=46;x+=4.2){
    rail(deck,paintedSteel,x,archHeight(x)+.26,z,x+1.6,8.40,z,.11);
   }
  }
  for(let x=-47;x<=47;x+=4.5){
   const y=archHeight(x)+.03;
   box(deck,paintedSteel,x,y,0,.19,.28,bridgeDepth+.05);
   box(deck,structuralIron,x,y-.16,0,.34,.075,bridgeDepth+.05);
  }
  for(const side of [-1,1]){
   const z=side*bridgeDepth/2;
   part(deck,archSolid(archSpan,z-.25,z+.25,x=>archHeight(x)-.34,x=>archHeight(x)+.38),paintedSteel,0,0,0);
   part(deck,archSolid(archSpan,z-.29,z+.29,x=>archHeight(x)-.24,x=>archHeight(x)-.15),structuralIron,0,0,0);
   box(deck,paleFascia,0,8.56,z,bridgeWidth,.24,.63);
   const fascia=archSolid(archSpan,z+side*.26-.09,z+side*.26+.09,
    x=>archHeight(x)-.27,()=>8.46);
   part(deck,fascia,paleFascia,0,0,0);
   box(deck,paleFascia,0,9.77,z,bridgeWidth,.11,.21);
   box(deck,paleFascia,0,8.94,z,bridgeWidth,.15,.23);
   for(let x=-50;x<=50;x+=.82){
    part(deck,peg,paleFascia,x,9.31,z,.088,.60,.088);
    part(deck,ball,paleFascia,x,9.30,z,.10,.245,.10);
   }
   for(let x=-47;x<=47;x+=1.05){
    const y=archHeight(x)+.14;
    part(deck,ball,structuralIron,x,y,z+side*.263,.045,.045,.027);
   }
   for(let x=-44;x<=44;x+=4.4){
    if(Math.abs(x)<6)continue;
    const y=archHeight(x)+.32,zFace=z+side*.39;
    rail(deck,paintedSteel,x-.32,y,zFace,x-.32,8.35,zFace,.13);
    part(deck,ball,gilding,x,y,zFace,.18,.16,.07);
    for(const direction of [-1,1]){
     rail(deck,gilding,x,y-.06,zFace,x+direction*.45,y-.12,zFace,.078);
     rail(deck,gilding,x+direction*.45,y-.12,zFace,x+direction*.87,y+.08,zFace,.078);
    }
   }
   facingStrip(deck,photoFaces[0],0,11.4,z+side*.49,()=>7.33,()=>10.87);
  }
 }
 function streetlamp(parent,x,y,z,ornate=false){
  part(parent,peg,dark,x,y+1.48,z,.076,2.95,.076);
  part(parent,peg,structuralIron,x,y+.16,z,.195,.32,.195);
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
  const green=bridgeFinish('paint',{color:0x79977d,emissive:0x58755e,emissiveMap:surfaces.get('paint').color,emissiveIntensity:.24,metalness:.24,roughness:.72,envMapIntensity:.47});
  materials.push(green);
  const halfSpan=bridgeWidth/14;
  deck.scale.z=2/3;
  for(let n=-3;n<=3;n++){
   const x=n*halfSpan*2;
   const curve=u=>1.15+4.72*Math.sqrt(Math.max(0,1-(u/halfSpan)**2));
   box(deck,green,x,6.65,0,halfSpan*2,.24,bridgeDepth).castShadow=true;
   // Curved members and cross-bracing sit below the road deck and behind the face.
   for(const z of [-10.8,-7.2,-3.6,0,3.6,7.2,10.8]){
    part(deck,archSolid(halfSpan,z-.19,z+.19,u=>curve(u)-.14,u=>curve(u)+.30),green,x,0,0).castShadow=true;
    for(const offset of [-5.4,-3.1,0,3.1,5.4]){
     const y=curve(offset)+.28;
     box(deck,green,x+offset,(y+6.53)/2,z,.135,Math.max(.05,6.53-y),.12);
    }
   }
   for(const offset of [-5,-2.5,0,2.5,5]){
    const y=curve(offset)+.21;
    box(deck,structuralIron,x+offset,y,0,.12,.17,bridgeDepth);
   }
   for(const sign of [-1,1]){
    const z=sign*12.21;
    facingStrip(deck,photoFaces[((n%3)+3)%3],x,halfSpan*2,z,u=>curve(u)-.13,()=>6.76);
    part(deck,archSolid(halfSpan,z-.13,z+.13,u=>curve(u)-.18,u=>curve(u)-.055),green,x,0,0);
   }
  }
  for(let n=-3.5;n<=3.5;n++){
   const x=n*halfSpan*2;
   stonePier(deck,x,-1.7,4.76,1.92,bridgeDepth+3.1,2.1);
   for(const z of [-12.14,12.14]){
    streetlamp(deck,x,7.63,z,true);
    tiledBlock(deck,masonry,x,5.4,z,1.47,1.8,.82);
   }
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
  tiledBlock(deck,masonry,x,8.24,z,4.2,16.9,4.25);
  for(const y of [2.4,4.1,14.95,15.75])box(deck,coping,x,y,z,4.43,.22,4.51);
  box(deck,coping,x,16.45,z,4.7,.58,4.6);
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
  const pale=bridgeFinish('paint',{color:0xf2eee6,metalness:.15,roughness:.66,envMapIntensity:.49});
  materials.push(pale);
  box(additional,structuralIron,0,6.57,0,bridgeWidth,.48,7.3).castShadow=true;
  for(const z of [-3.45,-1.15,1.15,3.45]){
   box(additional,structuralIron,0,6.18,z,bridgeWidth,1.26,.19);
   box(additional,structuralIron,0,5.57,z,bridgeWidth,.11,.44);
  }
  for(let x=-49;x<50;x+=2.05){
   box(additional,structuralIron,x,6.0,0,.105,.32,7.26);
   for(const z of [-3.57,3.57]){
    box(additional,structuralIron,x,6.3,z,.095,1.25,.13);
    part(additional,ball,structuralIron,x,5.75,z,.075,.075,.045);
   }
  }
  for(const z of [-5,5]){
   const outward=Math.sign(z);
   box(additional,pale,0,6.05,z,bridgeWidth,.42,2.4);
   for(let x=-50;x<50;x+=1.45)box(additional,pale,x,6.53,z+outward*1.09,.042,.85,.042);
   box(additional,pale,0,6.49,z,bridgeWidth,.08,.14);
   for(const base of [-38,-19,19,38]){
    rail(additional,pale,base,6.1,z,base+Math.sign(base)*2.65,14.4,z+outward*1.6,.24);
    for(const offset of [-9,-6,-3,3,6,9]){
     rail(additional,pale,base+Math.sign(base)*2.65,14.4,z+outward*1.6,base+offset,6.30,z+outward*1.07,.041);
    }
   }
  }
  for(const x of [-39,-16,16,39]){
   stonePier(additional,x,-1.7,4.6,2.38,11.8,1.8);
   box(additional,structuralIron,x,4.95,0,2.36,.74,7.45);
   for(const z of [-5,5])rail(additional,pale,x,4.49,z*.42,x,5.87,z+Math.sign(z)*.93,.19);
  }
 }else{
  for(const [x,span] of [[-33,15],[0,18],[33,15]]){
   const rise=x===0?3.62:3.26;
   const arch=u=>1.12+rise*Math.sqrt(Math.max(0,1-(u/span)**2));
   const vault=part(additional,archSolid(span,-3.6,3.6,arch,()=>5.45),masonry,x,0,0);
   vault.castShadow=true;
   for(const z of [-3.6,3.6])voussoirs(additional,x,span,rise,1.12,z);
  }
  for(const x of [-48,-18,18,48])stonePier(additional,x,-1.6,2.91,2.05,9.3,1.38);
  for(const z of [-3.65,3.65]){
   tiledBlock(additional,masonry,0,5.81,z,96,.79,.37);
   box(additional,coping,0,6.21,z,96,.17,.48);
  }
 }

 // The downstream crossing is present in the same scene, including through the first arch.
 const downstream=new THREE.Group();
 downstream.name=london?'Tower Bridge':'Pont d’Iéna';
 downstream.position.z=275;
 channel.add(downstream);
 if(london){
  const blue=bridgeFinish('paint',{color:0x6799b3,emissive:0x42627c,emissiveMap:surfaces.get('paint').color,emissiveIntensity:.19,roughness:.64,metalness:.27});
  const towerMaps=await loader.loadAsync(new URL('media/thames/tower-bridge.webp',import.meta.url));
  towerMaps.colorSpace=THREE.SRGBColorSpace;
  const towerFace=bridgeFinish('granite',{emissiveMap:towerMaps,emissive:0xbab5a5,emissiveIntensity:.50,roughness:.88},{photo:towerMaps});
  materials.push(blue,towerFace);shoreTextures.push(towerMaps);
  const towerRoof=new THREE.ConeGeometry(1,1,4,1,false,Math.PI/4);
  geometries.push(towerRoof);
  box(downstream,structuralIron,0,7.14,0,.12,.98,12.7);
  for(const side of [-1,1]){
   box(downstream,structuralIron,side*12.01,7.16,0,23.96,1.04,12.7).castShadow=true;
   box(downstream,structuralIron,side*38,7.16,0,28,1.04,12.7).castShadow=true;
   for(let x=side*1.6;Math.abs(x)<52;x+=side*1.6)box(downstream,blue,x,6.66,0,.11,.16,12.8);
  }
  for(const x of [-24,24]){
   stonePier(downstream,x,-1.5,3.53,12.1,18.9,2.25);
   box(downstream,towerFace,x,17,0,9.3,28,12.8);
   for(const y of [4.23,9.30,20.8,26.9,30.5])box(downstream,coping,x,y,0,10.0,y===30.5?1.40:.28,13.32);
   for(const dx of [-4.25,4.25]){
    for(const dz of [-5.68,5.68])tiledBlock(downstream,masonry,x+dx,16.1,dz,1.16,25.39,1.62);
   }
   part(downstream,towerRoof,roof,x,34.8,0,7.2,8.2,9.7);
   for(const dx of [-3.6,3.6])for(const dz of [-5,5]){
    box(downstream,masonry,x+dx,29,dz,1.65,8,1.65);
    part(downstream,towerRoof,roof,x+dx,34,dz,1.55,3.3,1.55);
   }
  }
  for(const z of [-5.95,5.95]){
   box(downstream,blue,0,22.64,z,48,.26,1.40);
   box(downstream,blue,0,24.70,z,48,.24,1.40);
   for(let x=-23;x<23;x+=2.35){
    rail(downstream,blue,x,22.7,z,x+2.35,24.66,z,.105);
    rail(downstream,blue,x,24.66,z,x+2.35,22.7,z,.105);
    box(downstream,blue,x,23.68,z,.14,2.12,.28);
   }
   box(downstream,blue,0,8.53,z,104,.14,.21);
   for(let x=-49;x<50;x+=2.1)box(downstream,blue,x,8.18,z,.12,.63,.17);
   for(const sign of [-1,1]){
    for(let i=0;i<14;i++){
     const a=i/14,b=(i+1)/14;
     const cableY=t=>8.7+14*(1-t)**2;
     rail(downstream,blue,sign*(24+28*a),cableY(a)+.21,z,sign*(24+28*b),cableY(b)+.21,z,.079);
     rail(downstream,blue,sign*(24+28*a),cableY(a),z,sign*(24+28*b),cableY(b),z,.23);
     if(i>0)rail(downstream,blue,sign*(24+28*a),8.36,z,sign*(24+28*a),cableY(a),z,.13);
    }
   }
  }
 }else{
  const spring=1.38,rise=4.14,span=9.6;
  for(const x of [-38.4,-19.2,0,19.2,38.4]){
   const curve=u=>spring+rise*Math.sqrt(Math.max(0,1-(u/span)**2));
   part(downstream,archSolid(span,-7.35,7.35,curve,()=>6.75),masonry,x,0,0).castShadow=true;
   for(const z of [-7.35,7.35])voussoirs(downstream,x,span,rise,spring,z);
  }
  for(const x of [-48,-28.8,-9.6,9.6,28.8,48]){
   stonePier(downstream,x,-1.65,4.24,2.46,18.55,2.1);
   for(const side of [-1,1]){
    const z=side*7.42;
    // Napoleon's eagle reliefs sit in the stone spandrels above the piers.
    part(downstream,ball,coping,x,5.48,z,.57,.60,.115);
    part(downstream,ball,pierStone,x,5.51,z+side*.13,.12,.33,.079);
    for(const direction of [-1,1]){
     const wing=part(downstream,ball,pierStone,x+direction*.20,5.60,z+side*.14,.25,.085,.064);
     wing.rotation.z=direction*.29;
    }
    part(downstream,ball,pierStone,x+.071,5.75,z+side*.16,.10,.079,.062);
   }
  }
  for(const z of [-7.48,7.48]){
   tiledBlock(downstream,masonry,0,7.11,z,96,.89,.52);
   box(downstream,coping,0,7.62,z,96,.18,.68);
   box(downstream,coping,0,6.72,z,96,.21,.56);
   for(const x of [-38,-19,0,19,38])streetlamp(downstream,x,7.58,z);
  }

 }

 const landmarks=[];
 const station=name=>itinerary.crossings.find(crossing=>crossing.name===name).distance;
 const register=(object,distance,lateral=0,turn=0)=>{
  channel.add(object);
  landmarks.push({object,distance,lateral,turn});
 };
 function landmarkTower(){
  const tower=new THREE.Group(),y0=quayLevel;
  tower.name=london?'Elizabeth Tower':'Tour Eiffel';
  if(london){
   const stoneFinish=bridgeFinish('ashlar',{color:0xc2a987,roughness:.82});
   materials.push(stoneFinish);
   box(tower,stoneFinish,0,y0+16,0,6.6,32,6.6);
   box(tower,stoneFinish,0,y0+34.4,0,6.9,5.6,6.9);
   for(const direction of [-1,1]){
    for(const z of [-3.24,3.24]){
     box(tower,stoneFinish,direction*3.23,y0+16.8,z,.42,33.6,.41);
     part(tower,peg,gilding,direction*3.35,y0+38.5,z,.15,3,.15);
    }
    const clockRadius=2.15,clockY=y0+34.27;
    const clock=part(tower,roundCornice,capstone,0,clockY,direction*3.51,clockRadius,.15,clockRadius);
    clock.rotation.x=Math.PI*.5;
    const clockSide=part(tower,roundCornice,capstone,direction*3.51,clockY,0,clockRadius,.15,clockRadius);
    clockSide.rotation.z=Math.PI*.5;
    for(let i=0;i<12;i++){
     const angle=i*Math.PI/6,dx=Math.sin(angle)*1.76,dy=Math.cos(angle)*1.76;
     box(tower,dark,dx,clockY+dy,direction*3.61,.12,.15,.033);
     box(tower,dark,direction*3.61,clockY+dy,dx,.033,.15,.12);
    }
    rail(tower,iron,-.26,clockY-.15,direction*3.64,1.10,clockY+.89,direction*3.64,.13);
    rail(tower,iron,direction*3.64,clockY-.15,-.26,direction*3.64,clockY+.89,1.10,.13);
   }
   for(const y of [5,13,22,29,31.9,37.2])box(tower,coping,0,y0+y,0,6.95,.28,6.95);
   const spire=new THREE.ConeGeometry(1,1,4,1,false,Math.PI/4);
   geometries.push(spire);part(tower,spire,roof,0,y0+40.2,0,5.1,7.3,5.1);
   part(tower,peg,gilding,0,y0+44.0,0,.15,2.4,.15);
   const facade=part(tower,plane,new THREE.MeshStandardMaterial({
    map:landmark,alphaTest:.55,roughness:.94,side:THREE.DoubleSide,
   }),-3.40,y0+21.4,0,42*landmark.image.width/landmark.image.height,42,1);
   facade.rotation.y=-Math.PI*.5;materials.push(facade.material);
  }else{
   const frames=[[0,21,4.0],[8,17.1,3.2],[15,13.2,2.8],[23,9.3,2.4],[32,6.45,2.15],
    [39,5.04,1.85],[49,3.63,1.48],[60,2.77,1.21],[72,2.08,.98],[83,1.48,.71],[94,1.1,.56],[103,.88,.62],[110,.34,.33]];
   const metal=bridgeFinish('iron',{color:0x8c7358,roughness:.81,metalness:.41,emissive:0x483a2d,emissiveIntensity:.125});
   materials.push(metal);
   const edges=[[-1,-1],[1,-1],[1,1],[-1,1]];
   for(const [sx,sz] of edges){
    box(tower,cutwater,sx*21,y0+.69,sz*21,5.8,1.42,5.8);
    for(let n=1;n<frames.length;n++){
     const [a,r,w]=frames[n-1],[b,q,v]=frames[n];
     const inner=n<5?.62:.31;
     for(const edge of [-1,1]){
      const x0=sx*r+edge*w*inner,z0=sz*r-edge*w*inner;
      const x1=sx*q+edge*v*inner,z1=sz*q-edge*v*inner;
      rail(tower,metal,x0,y0+a,z0,x1,y0+b,z1,Math.max(.18,w*.31));
      rail(tower,metal,sx*r+edge*w*inner,y0+a,sz*r-edge*w*inner,
       sx*q-edge*v*inner,y0+b,sz*q+edge*v*inner,Math.max(.075,w*.088));
     }
    }
   }
   for(let n=3;n<frames.length;n++){
    const [a,r,w]=frames[n-1],[b,q]=frames[n];
    for(let i=0;i<4;i++){
     const [sx,sz]=edges[i],[tx,tz]=edges[(i+1)%4];
     rail(tower,metal,sx*q,y0+b,sz*q,tx*q,y0+b,tz*q,w*.23);
     if(n>=4)rail(tower,metal,sx*r,y0+a,sz*r,tx*q,y0+b,tz*q,w*.11);
     if(!compact&&n>=4)rail(tower,metal,tx*r,y0+a,tz*r,sx*q,y0+b,sz*q,w*.11);
    }
   }
   for(const edge of [-1,1]){
    for(const axis of [0,1]){
     const point=u=>{
      const dx=u*14,h=18.4*Math.sqrt(Math.max(0,1-u*u));
      const span=edge*(17.0-6.7*Math.sqrt(Math.max(0,1-u*u)));
      return axis?[span,y0+h,dx]:[dx,y0+h,span];
     };
     for(let i=0;i<22;i++)rail(tower,metal,...point(-1+i/11),...point(-1+(i+1)/11),.40);
    }
   }
   for(const [y,w] of [[22,20],[39,12],[103,3.8]])box(tower,metal,0,y0+y,0,w,.91,w);
   part(tower,peg,iron,0,y0+111.7,0,.11,4.6,.11);
  }
  merge(tower);
  return tower;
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
 // The photographed wall is installed only on the river side. Side elevations
 // get their own masonry, window bays and horizontal floors.
 const returnGlass=new THREE.MeshStandardMaterial({color:0x53676e,metalness:.22,roughness:.36,envMapIntensity:.85});
 const returnShadow=new THREE.MeshStandardMaterial({color:0x3c4849,roughness:.91});
 materials.push(returnGlass,returnShadow);
 function volumetricBuilding(parent,{x,y,z,depth,height,width,front,sideWall,trim,side,modern=false}){
  const frontX=x-side*depth*.5;
  box(parent,sideWall,x+side*.055,y+height*.5,z,depth-.11,height,width);
  const face=part(parent,plane,front,frontX-side*.003,y+height*.5,z,width,height,1);
  face.rotation.y=-side*Math.PI/2;
  const floors=Math.max(2,Math.round(height/(modern?3.7:3.3)));
  const step=height/floors,bays=Math.max(2,Math.floor(depth/(compact?4.8:3.1)));
  for(const end of [-1,1]){
   const edge=z+end*width*.5;
   for(let floor=0;floor<floors;floor++){
    const base=y+floor*step,windowY=base+step*.52;
    if(floor>0&&(modern||floor%2===0))
     box(parent,trim,x,base,edge+end*.031,depth+.19,.11,.21);
    for(let i=0;i<bays;i++){
     if(!modern&&i===bays-1&&end===side)continue;
     const lateral=x+((i+.5)/bays-.5)*depth;
     const breadth=depth/bays*(modern?.74:.39);
     const openingHeight=step*(modern?.58:.57);
     box(parent,returnShadow,lateral,windowY,edge+end*.011,breadth+.22,openingHeight+.19,.08);
     box(parent,returnGlass,lateral,windowY,edge+end*.057,breadth,openingHeight,.055);
     if(!compact){
      box(parent,trim,lateral,windowY-openingHeight*.52,edge+end*.072,breadth+.29,.095,.25);
      if(!modern)box(parent,trim,lateral,windowY,edge+end*.089,.055,openingHeight,.049);
     }
    }
   }
   box(parent,trim,frontX+side*.12,y+height*.5,edge,.24,height,.21);
  }
  box(parent,trim,x,y+height, z,depth+.22,.16,width+.24);
 }
 function house(parent,side,x,z,w,h,variant,style){
  const baseY=quayLevel+.24;
  const depth=(style==='office'?19:12)+(variant%3)*1.3;
  const brickWharf=style==='dock',village=style==='limehouse';
  const industrial=style==='warehouse'||brickWharf,modern=style==='office'||style==='modernParis'||style==='canary';
  const localOffice=style==='modernParis'?(variant%3===0?'paris-red':'paris-pale'):style==='canary'?'canary-dock':null;
  const finish=village?frontageFinishes.get(variant%2===0?'limehouse-brick':'limehouse-stucco')
   :localOffice?frontageFinishes.get(localOffice):brickWharf?dockFinish:industrial?warehouseFinishes[variant%2]
   :modern?officeFinishes[variant%2]:houseFinishes[variant%houseFinishes.length];
  const y=baseY+h/2;
  tiledBlock(parent,cutwater,x,quayLevel+.09,z,depth+.34,.54,w+.24);
  volumetricBuilding(parent,{x,y:baseY,z,depth,height:h,width:w,front:finish,sideWall:modern?paving:industrial?brick:cutwater,trim:modern?iron:capstone,side,modern});
  box(parent,capstone,x,baseY+h+.13,z,depth+.78,.38,w+.65);
  if(modern){
   for(const zOffset of [-w*.33,w*.33])box(parent,roof,x-side*(depth*.5+.035),y,z+zOffset,.18,h,.18);
   box(parent,structuralIron,x,baseY+h+.42,z,depth*.96,.42,w*.96);
   if(variant%3===0)box(parent,finish,x+side*2,baseY+h+2.6,z,depth*.63,4.7,w*.68);
   return;
  }
  if(village){
   roofOfBuilding(parent,side,x,baseY+h,z,w,depth,variant%3===0?'mansard':'civic');
   if(variant%2===0)box(parent,iron,x-side*(depth*.5+.42),baseY+h*.48,z,.92,.19,w*.55);
   return;
  }
  if(industrial){
   if(brickWharf)box(parent,roof,x,baseY+h+.33,z,depth*.96,.49,w*.96);
   else part(parent,warehouseRoof,roof,x,baseY+h+1.15,z,depth*.55,2.4,w*.54);
   if(variant%4===0)box(parent,brick,x+side*2,baseY+h+3.45,z-w*.17,1.3,4.4,1.4);
   return;
  }
  const wall=x-side*(depth*.5+.04);
  const bays=Math.max(3,Math.floor(w/2.45));
  const floors=Math.floor(h/3.3);
  for(let floor=1;floor<floors;floor++){
   const y=baseY+floor*h/floors-.22;
   const wrap=variant%3===0&&floor===2;
   if(wrap)box(parent,capstone,wall-side*.40,y,z,.82,.16,w*.91);
   for(let i=0;i<bays;i++){
    const offset=(i+.5-bays/2)*w/bays;
    const extensions=wrap||floor===1&&(i+variant)%3===0;
    if(!extensions)continue;
    const end=wall-side*.79;
    if(!wrap)box(parent,capstone,wall-side*.34,y,z+offset,.78,.16,1.55);
    box(parent,iron,end,y+.67,z+offset,.053,.054,wrap?w/bays:1.43);
    for(const dx of [-.61,-.3,0,.3,.61])
     box(parent,iron,end,y+.40,z+offset+dx,.041,.59,.041);
   }
  }
  const roofHeight=style==='island'?2.4:variant%5===0?2.45:3.4+(variant%4)*.32;
  const top=part(parent,peg,roof,x,baseY+h+roofHeight*.5,z,1,1,1);
  // Mansard profile, oriented along the quay.
  const mansard=new THREE.CylinderGeometry(1,1.43,1,4,1,false,Math.PI/4);
  geometries.push(mansard);
  top.geometry=mansard;
  top.scale.set(depth*.55,roofHeight,w*.55);
  for(const offset of [-.25,.25]){
   const stemZ=z+offset*w;
   box(parent,ashlar,x+side*2.35,baseY+h+roofHeight+.20,stemZ,1.05,2.2,1.05);
   box(parent,dark,x+side*2.35,baseY+h+roofHeight+1.32,stemZ,1.25,.19,1.24);
  }
  for(const delta of [-h*.29,h*.31])box(parent,capstone,x-side*(depth/2+.055),y+delta,z,.16,.13,w+.28);
 }
 function cityTree(parent,x,y,z,size,angle){
  for(const facing of [angle,angle+Math.PI/2]){
   const tree=part(parent,plane,vegetation,x,y+size*.50,z,size*.88,size,1);
   tree.rotation.y=facing;
  }
 }
 const brick=bridgeFinish('ashlar',{color:0x9e7561,roughness:.94});
 const lawn=new THREE.MeshStandardMaterial({map:stone,color:0x737a56,roughness:.97});
 const glazed=cityTextures[1].clone();
 glazed.wrapT=THREE.RepeatWrapping;
 glazed.repeat.y=3;
 glazed.needsUpdate=true;
 const officeFinishes=[cityTextures[0],glazed].map(map=>new THREE.MeshStandardMaterial({
  map,roughness:.51,metalness:.13,emissive:0x9caab0,emissiveMap:map,emissiveIntensity:.28,
 }));
 const warehouseFinishes=cityTextures.slice(2,4).map(map=>new THREE.MeshStandardMaterial({
  map,roughness:.88,emissive:0xaf9e87,emissiveMap:map,emissiveIntensity:.27,
 }));
 const dockFinish=new THREE.MeshStandardMaterial({map:cityTextures[6],roughness:.87,emissive:0xc2aa97,emissiveMap:cityTextures[6],emissiveIntensity:.3});
 const secondBank=new THREE.MeshStandardMaterial({map:stone,roughness:.89,color:0xa69b85,bumpMap:stone,bumpScale:.042});
 const office=officeFinishes[1];
 const paleStone=bridgeFinish('ashlar',{color:0xc9bb9e,roughness:.92},{wetStone:true});
 materials.push(brick,lawn,paleStone,dockFinish,secondBank,...officeFinishes,...warehouseFinishes);

 // Districts describe the left and right banks independently, in the direction of travel.
 const districts=london?[
  [0,'Westminster','park','park'],[570,'Victoria Embankment','park','office'],
  [1080,'Temple e South Bank','park','office'],[2020,'City e Bankside','office','dock'],
  [2820,'London Bridge e Southwark','office','office'],[3860,'Tower e Shad Thames','park','dock'],
  [4310,'Wapping e Bermondsey','warehouse','park'],[5100,'Wapping e Rotherhithe','warehouse','dock'],
  [6060,'Shadwell e Rotherhithe','park','dock'],[6720,'Limehouse e Surrey Docks','limehouse','park'],
  [7500,'Isle of Dogs e Rotherhithe','canary','park'],
 ]:[
  [0,'Île de la Cité e Quartiere Latino','civic','island'],
  [station('Pont des Arts')-80,'Louvre e Institut de France','civic','civic'],
  [station('Pont Royal')-140,'Orsay e Tuileries','civic','park'],
  [station('Passerelle Léopold-Sédar-Senghor')+130,'Quai Anatole-France e Tuileries','park','park'],
  [station('Pont de la Concorde')-100,'Concorde e Assemblée nationale','civic','park'],
  [station('Pont Alexandre III')-80,'Invalides e Grand Palais','park','civic'],
  [station('Pont des Invalides')+240,'Quai d’Orsay e Cours la Reine','civic','park'],
  [station('Passerelle Debilly')-40,'Champ-de-Mars e Trocadéro','park','park'],
  [station('Pont de Bir-Hakeim')-80,'Grenelle e Passy','modernParis','civic'],
  [station('Pont Rouelle')-100,'Beaugrenelle e Maison de la Radio','modernParis','park'],
  [station('Pont Mirabeau')-100,'Javel e Auteuil','park','civic'],
  [station('Pont du Garigliano')-280,'Garigliano','modernParis','park'],
 ];
 function districtAt(distance){
  for(let i=districts.length-1;i>0;i--)if(districts[i][0]<=distance)return districts[i];
  return districts[0];
 }
 function random(index,side,slot){
  let bits=Math.imul(index+1,15823)^Math.imul(side+3,46349)^Math.imul(slot+3,9137);
  bits=Math.imul(bits^(bits>>>16),0x45d9f3b);
  bits=Math.imul(bits^(bits>>>16),0x45d9f3b);
  return ((bits^(bits>>>16))>>>0)/4294967296;
 }
 function hasLowerWalk(center,style){
  return !london&&(style==='park'||style==='island'||center>2700&&center<4400);
 }
 function embankment(index){
  const segment=new THREE.Group(),quays=new THREE.Group();
  const background=new THREE.Group(),houses=new THREE.Group();
  const center=index*sectionLength;
  const [,district,left,right]=districtAt(center);
  segment.name=district;
  segment.add(quays,background,houses);
  for(const side of [-1,1]){
   const x=side*quay,style=side>0?left:right;
   const tidal=london&&center>4240;
   const lowerWalk=hasLowerWalk(center,style);
   const wallX=x+side*(lowerWalk?5.4:0);
   const edge=x-side*2.15;
   tiledBlock(quays,quayMasonry,wallX,1.16,0,4.4,4.76,sectionLength+.008);
   if(lowerWalk){
    tiledBlock(quays,secondBank,x+side*1.35,.20,0,6.6,1.52,sectionLength+.008);
    box(quays,capstone,x+side*1.35,1.02,0,6.60,.14,sectionLength+.008);
   }else{
    tiledBlock(quays,pierStone,x-side*2.07,.05,0,.56,1.64,sectionLength+.008);
   }
   if(lowerWalk){
    for(const direction of [-1,1]){
     const adjacentStation=center+direction*sectionLength;
     const adjacentStyle=districtAt(adjacentStation)[side>0?2:3];
     if(!hasLowerWalk(adjacentStation,adjacentStyle)){
      const join=direction*(sectionLength*.5-.13);
      tiledBlock(quays,quayMasonry,x+side*2.70,2.25,join,5.4,2.52,.41);
      box(quays,capstone,x+side*2.70,3.54,join,5.6,.18,.52);
     }
    }
   }
   for(let n=-42;n<=42;n+=12){
    const seam=n+random(index,side,n+70)*1.5;
    if(tidal){
     for(const z of [seam,seam+3.4,seam+6.8]){
      box(quays,cutwater,edge-side*.24,.98,z,.48,3.53,.32);
      box(quays,dark,edge-side*.55,1.76,z,.15,.25,.24);
     }
    }else if((n+42)%24===0){
     box(quays,dark,edge-side*.068,.91,seam+3,.102,.41,.26);
     box(quays,coping,edge-side*.121,1.09,seam+3,.146,.11,.44);
    }
   }
   box(quays,capstone,wallX,3.60,0,4.7,.36,sectionLength+.008);
   box(quays,paving,wallX+side*7.9,quayLevel-.18,0,14.4,.36,sectionLength+.008);
   box(quays,style==='park'?lawn:paving,x+side*57,quayLevel-.29,0,103,.56,sectionLength+.008);
   const railX=wallX-side*1.93;
   box(quays,iron,railX,4.51,0,.10,.085,sectionLength+.008);
   box(quays,iron,railX,4.05,0,.07,.07,sectionLength+.008);
   for(let z=-46;z<48;z+=2.6)box(quays,iron,railX,4.14,z,.083,.87,.084);
   if(lowerWalk&&index%3===0){
    for(let step=0;step<12;step++){
     const rise=.22*(step+1);
     box(quays,secondBank,x+side*(.8+step*.48),1+rise*.5,-12,1.18,rise,3.7);
    }
   }
   for(const z of [-32,32])streetlamp(quays,x-side*.9,3.8,z);
   for(let n=0;n<4;n++){
    const r=random(index,side,n),detail=random(index,side,n+10);
    const z=-36+n*24+3*(r-.5);
    const planted=style==='park'||style==='island';
    const tall=style==='office'||style==='modernParis'||style==='canary';
    const building=style==='park'?n===1&&r>.88:style==='island'?n%3!==0:r>(london?.23:.17);
    const footprint=(style==='dock'?25:style==='warehouse'?21:style==='limehouse'?14:13)+detail*9;
    const height=tall?14+24*r:style==='dock'?10+7*r:style==='warehouse'?8+9*r:style==='limehouse'?8+6*r:11+11*r;
    const reserved=frontages.some(front=>front.side===side&&Math.abs(center+z-front.distance)<front.radius);
    const setback=style==='island'?29:style==='park'?53:style==='warehouse'?12:style==='dock'?13:18;
    if(building&&!reserved)house(houses,side,x+side*(setback+detail*(tall?27:13)),z,footprint,height,Math.floor(r*97),style);
    if(planted||r>(tidal?.82:.61))cityTree(background,wallX+side*(5+6*detail),quayLevel-.05,z+3,6+5*detail,Math.PI*r);
    if(planted&&r>.38)cityTree(background,wallX+side*(13+17*r),quayLevel-.05,z+8,8+5*r,Math.PI*detail);
    if(style==='park'&&n%2===0)cityTree(background,x+side*(25+16*r),quayLevel-.05,z,8+r*5,Math.PI*detail);
   }
  }
  return {segment,quays,background,houses};
 }

 // Navigation spans and profiles follow the construction of each crossing.
 const profiles={
  arch:[3,7,5.25,1.9,paleStone],masonry:[3,17,6.65,2.4,masonry],
  neuf:[5,16,6.85,2.5,masonry],fiveStone:[5,16,7.15,3.3,masonry],
  fiveIron:[5,20,6.75,2.7,paintedSteel],singleIron:[1,6.2,6.4,2.2,structuralIron],
  concreteArch:[3,16,6.80,3.25,paleStone],alma:[2,19,7.3,.45,paleStone],
  arts:[7,4.2,6.05,2.1,structuralIron],footiron:[3,3.5,6.05,1.8,structuralIron],
  railArch:[3,6.2,6.9,2.45,structuralIron],metro:[3,13,6.6,2.35,structuralIron],
  mirabeau:[3,16,6.6,1.9,paintedSteel],girder:[3,15,7.1,0,paleStone],
  waterloo:[5,22,7.7,.6,paleStone],rail:[5,12,6.6,0,structuralIron],
  millennium:[3,4,8.85,0,structuralIron],
 };
 const documentedSpans={
  'Pont du Carrousel':[36,42,36],
  'Pont de la Concorde':[25,28,31,28,25],
 };
 const stoneParapets=new Set(['Pont du Carrousel','Pont de la Concorde','Pont Royal','Pont Saint-Michel','Pont des Invalides']);
 const shortPiers=new Set(['Waterloo Bridge','London Bridge','Pont de l’Alma','Pont de Grenelle','Pont du Garigliano']);
 function boxGirder(bridge,{x,span,bottom,height,depth},count){
  box(bridge,concrete,x,height-.17,0,span,.34,depth).castShadow=true;
  const webWidth=(depth-1.6)/count;
  for(let i=0;i<count;i++){
   const z=(i+.5-count/2)*webWidth,half=span/2;
   const soffit=u=>bottom(u)-.66*(Math.abs(u)/half)**3;
   part(bridge,archSolid(half,z-webWidth*.42,z+webWidth*.42,soffit,()=>height-.22),concrete,x,0,0);
   for(const edge of [-1,1]){
    const split=z+edge*webWidth*.40;
    part(bridge,archSolid(half,split-.042,split+.042,u=>soffit(u)-.016,u=>soffit(u)+.094),
     coping,x,0,0);
   }
  }
 }
 const ironwork={
  fiveIron:{ribs:8,spacing:2.55,flange:.23,riseDetail:.29,crossBracing:true},
  singleIron:{ribs:4,spacing:2.20,flange:.16,riseDetail:.24,crossBracing:true},
  arts:{ribs:4,spacing:1.75,flange:.115,riseDetail:.18,crossBracing:true},
  footiron:{ribs:3,spacing:2.1,flange:.15,riseDetail:.23,crossBracing:false},
  railArch:{ribs:4,spacing:1.65,flange:.21,riseDetail:.29,crossBracing:true},
  metro:{ribs:6,spacing:2.6,flange:.19,riseDetail:.28,crossBracing:true},
  mirabeau:{ribs:6,spacing:2.7,flange:.20,riseDetail:.29,crossBracing:true},
 };
 function steelSpan(bridge,crossing,{x,span,bottom,height,depth}){
  const spec=ironwork[crossing.type],half=span/2;
  const isBlackfriars=crossing.name==='Blackfriars Bridge';
  const finish=isBlackfriars?offWhite:crossing.type==='mirabeau'||crossing.name==='Southwark Bridge'?agedGreen:structuralIron;
  const deckUnderside=height-.31;
  box(bridge,structuralIron,x,height-.17,0,span,.28,depth).castShadow=true;
  const ribZ=Array.from({length:spec.ribs},(_,i)=>(i/(spec.ribs-1)-.5)*(depth-.53));
  for(const z of ribZ){
   part(bridge,archSolid(half,z-.097,z+.097,bottom,u=>bottom(u)+spec.riseDetail),finish,x,0,0);
   part(bridge,archSolid(half,z-spec.flange,z+spec.flange,bottom,u=>bottom(u)+.045),finish,x,0,0);
   const count=Math.ceil(span/spec.spacing);
   for(let n=1;n<count;n++){
    const u=(n/count-.5)*span,v=((n+1)/count-.5)*span;
    const support=bottom(u)+spec.riseDetail;
    const separation=deckUnderside-support;
    if(separation>.06){
     box(bridge,finish,x+u,support+separation*.5,z,.115,separation,.135);
     rail(bridge,finish,x+u,support,z,x+v,deckUnderside,z,.074);
    }
    const atEdge=Math.abs(z)>depth*.42;
    if(atEdge){
     box(bridge,finish,x+u,support+.08,z,.27,.15,.25);
     for(const side of [-1,1])part(bridge,ball,coping,x+u+side*.07,support+.11,z+Math.sign(z)*.128,.021,.022,.023);
    }
   }
  }
  for(let n=1;n<Math.ceil(span/2.5);n++){
   const u=(n/Math.ceil(span/2.5)-.5)*span;
   box(bridge,finish,x+u,deckUnderside-.065,0,.13,.19,depth-.39);
   if(spec.crossBracing){
    const support=bottom(u)+spec.riseDetail;
    for(let i=1;i<ribZ.length;i++)
     rail(bridge,finish,x+u,support,ribZ[i-1],x+u,deckUnderside,ribZ[i],.079);
   }
  }
 }
 function concreteSpan(bridge,{x,span,bottom,height,depth}){
  const half=span/2;
  const ceiling=height-.43;
  box(bridge,concrete,x,height-.22,0,span,.44,depth).castShadow=true;
  for(const side of [-1,1]){
   const z=side*(depth/2-.63);
   part(bridge,archSolid(half,z-.53,z+.53,bottom,()=>ceiling),concrete,x,0,0);
   const lip=side*(depth/2+.065);
   part(bridge,archSolid(half,lip-.12,lip+.12,u=>bottom(u)+.13,u=>bottom(u)+.28),concrete,x,0,0);
  }
  const count=Math.ceil(span/1.53);
  for(let i=1;i<count;i++){
   const u=(i/count-.5)*span;
   box(bridge,concrete,x+u,ceiling-.12,0,.22,.24,depth-1.6);
  }
 }

 function masonrySpan(bridge,crossing,{x,span,bottom,height,depth,finish}){
  const half=span/2;
  const body=crossing.type==='neuf'?concrete:finish;
  part(bridge,archSolid(half,-depth*.5,depth*.5,bottom,()=>height),body,x,0,0).castShadow=true;
  if(crossing.type==='girder'||crossing.type==='rail'||crossing.type==='millennium'){
   for(const z of [-depth*.35,0,depth*.35])
    box(bridge,structuralIron,x,height-.68,z,span,.15,.18);
   return;
  }
  // The barrel vault uses its own material, with the mortar courses continued under the deck.
  const vault=archSolid(half,-depth*.485,depth*.485,u=>bottom(u)-.013,u=>bottom(u)+.017);
  part(bridge,vault,warmVault,x,0,0);
  if(crossing.type==='neuf'){
   for(const side of [-1,1]){
    const face=side*(depth*.5+.09);
    box(bridge,coping,x,height-.15,face,span,.27,.34);
    for(let i=0;i<Math.floor(span/1.52);i++){
     const along=x+(i/(Math.floor(span/1.52)-1)-.5)*(span-.91);
     const depthSide=face+side*.175;
     part(bridge,ball,concrete,along,height-.47,depthSide,.12,.17,.13);
     box(bridge,coping,along,height-.32,depthSide,.23,.087,.15);
    }
   }
  }
 }
 function buildCrossing(crossing){
  const bridge=new THREE.Group();
  bridge.name=crossing.name;
  const [count,baseDepth,height,rise,finish]=profiles[crossing.type];
  const depth=crossing.name==='Pont du Carrousel'?28:baseDepth;
  const documented=documentedSpans[crossing.name];
  const masonryRailing=stoneParapets.has(crossing.name);
  const width=(quay+6)*2;
  const widths=documented?documented.map(span=>width*span/documented.reduce((sum,n)=>sum+n,0))
   :crossing.type==='alma'?[width*.70,width*.30]:Array(count).fill(width/count);
  let edge=-width/2;
  for(const [i,span] of widths.entries()){
   const x=edge+span/2;
   edge+=span;
   const bottom=offset=>height-.73-rise*(1-Math.sqrt(Math.max(0,1-(offset/(span*.5))**2)));
   const geometry={x,span,bottom,height,depth,finish};
   if(ironwork[crossing.type])steelSpan(bridge,crossing,geometry);
   else if(crossing.type==='waterloo')concreteSpan(bridge,geometry);
   else if(crossing.type==='girder')boxGirder(bridge,geometry,crossing.name==='London Bridge'?4:2);
   else masonrySpan(bridge,crossing,geometry);
   if(rise>1&&(finish===masonry||finish===paleStone)){
    for(const z of [-depth*.5-.025,depth*.5+.025])
     voussoirs(bridge,x,span*.5-.05,Math.max(.09,rise),height-.73-rise,z);
   }
   if(i<widths.length-1){
    const pierWidth=london?3.2:2.4;
    if(shortPiers.has(crossing.name)){
     const longitudinal=crossing.name==='Waterloo Bridge'?depth-1.9:depth*.80;
     stonePier(bridge,edge,-1.7,height-.81,pierWidth*1.14,longitudinal,Math.min(3,longitudinal*.24));
     box(bridge,pierStone,edge,height-.77,0,pierWidth*1.24,.42,longitudinal*.92);
    }else{
     stonePier(bridge,edge,-1.7,height-.6,pierWidth,depth+2.6,1.25);
    }
    if(crossing.name==='Pont de la Concorde'){
     for(const side of [-1,1]){
      const z=side*(depth*.5+.38);
      part(bridge,roundCornice,paleStone,edge,4.14,z,.62,3.8,.58);
      box(bridge,coping,edge,6.12,z,1.67,.33,1.37);
     }
    }
    if(crossing.type==='neuf'){
     for(const side of [-1,1]){
      const z=side*(depth*.5-.19);
      part(bridge,roundCornice,concrete,edge,height-.77,z,1.30,1.89,1.17);
      part(bridge,roundCornice,coping,edge,height+.17,z,1.42,.25,1.26);
      part(bridge,roundCornice,coping,edge,height-.28,z,1.39,.14,1.23);
      part(bridge,roundCornice,concrete,edge,height+.53,z,1.27,.53,1.15);
     }
    }
    for(const side of [-1,1]){
     const z=side*(depth*.5+.52);
     box(bridge,cutwater,edge,3.34,z,pierWidth*.75,.12,.14);
    }
   }
  }
  for(const z of [-depth*.49,depth*.49]){
   box(bridge,coping,0,height+.05,z,(quay+6)*2,.20,.36);
   if(masonryRailing){
    box(bridge,coping,0,height+.88,z,width,.14,.42);
    for(let x=-quay;x<quay;x+=.88){
     part(bridge,peg,paleStone,x,height+.47,z,.092,.60,.092);
     box(bridge,coping,x,height+.22,z,.23,.11,.26);
    }
   }else{
    box(bridge,finish,0,height+.91,z,width,.087,.15);
    box(bridge,iron,0,height+.47,z,width,.052,.065);
    for(let x=-quay;x<quay;x+=1.46)box(bridge,finish,x,height+.45,z,.075,.76,.14);
   }
   if(depth>10&&crossing.type!=='rail')
    for(let x=-quay+8;x<quay;x+=15)streetlamp(bridge,x,height+.08,z);
  }
  if(crossing.type==='millennium'){
   for(const z of [-depth*.8,depth*.8]){
    const center=height-.72;
    for(let n=-12;n<12;n++){
     const x=n*quay/12,next=(n+1)*quay/12;
     const cable=u=>center+1.6*(1-Math.cos(u*Math.PI/(quay*.67)));
     rail(bridge,structuralIron,x,cable(x),z,next,cable(next),z,.12);
     if(n%2===0)rail(bridge,structuralIron,x,cable(x),z,x,height-.38,Math.sign(z)*depth*.42,.105);
    }
   }
  }
  if(crossing.type==='metro'){
   box(bridge,structuralIron,0,height+5.3,0,(quay+6)*2,.66,6);
   for(let x=-quay;x<=quay;x+=4.2)for(const z of [-2.7,2.7]){
    box(bridge,structuralIron,x,height+2.7,z,.24,5.09,.24);
    rail(bridge,structuralIron,x,height+3.75,z,x+1.1,height+5,z,.12);
   }
  }
  channel.add(bridge);
  merge(bridge);
  return [bridge,depth/2+.5];
 }

 const frontageFinishes=new Map(frontageKeys.map((key,i)=>{
  const map=frontageTextures[i];
  map.anisotropy=8;
  const metal=key.startsWith('canary-')||key==='paris-glass';
  const finish=new THREE.MeshStandardMaterial({map,emissiveMap:map,color:0xefeeea,emissive:0xd9d3c7,
   emissiveIntensity:.23,roughness:metal?.54:.86,metalness:metal?.17:0});
  materials.push(finish);
  return [key,finish];
 }));
 const barrelGeometry=new THREE.CylinderGeometry(1,1,1,24,1,false,0,Math.PI);
 const hipGeometry=new THREE.CylinderGeometry(.56,1,1,4,1,false,Math.PI/4);
 const apexGeometry=new THREE.CylinderGeometry(.028,1,1,4,1,false,Math.PI/4);
 const domeGeometry=new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2);
 geometries.push(barrelGeometry,hipGeometry,apexGeometry,domeGeometry);
 function roofOfBuilding(parent,side,x,y,z,width,depth,kind){
  if(!kind)return;
  if(kind==='dome'){
   part(parent,roundCornice,paleStone,x,y+1.6,z,7.8,3.3,7.8);
   part(parent,domeGeometry,roof,x,y+3.3,z,7.7,8.4,7.7);
   part(parent,peg,coping,x,y+12.4,z,.94,1.85,.94);
   for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    const sin=Math.sin(angle),cos=Math.cos(angle);
    const start=new THREE.Vector3(x+sin*7.7,y+3.4,z+cos*7.7);
    for(let n=1;n<=8;n++){
     const a1=n*Math.PI/16;
     const r=7.73*Math.cos(a1);
     const stop=new THREE.Vector3(x+sin*r,y+3.4+8.41*Math.sin(a1),z+cos*r);
     rail(parent,capstone,start.x,start.y,start.z,stop.x,stop.y,stop.z,.095);
     start.copy(stop);
    }
   }
  }else if(kind==='mansard'||kind==='splayed'||kind==='pyramid'){
   const rise=kind==='pyramid'?21:kind==='splayed'?5.8:4.2;
   const geometry=kind==='pyramid'?apexGeometry:hipGeometry;
   part(parent,geometry,roof,x,y+rise*.5,z,depth*.72,rise,width*.72);
   box(parent,coping,x,y-.02,z,depth+.46,.17,width+.52);
  }else if(kind==='train-shed'||kind==='festival'){
   const roofWidth=kind==='festival'?width*.60:width*.95;
   const arch=part(parent,barrelGeometry,kind==='festival'?paleStone:roof,x,y,z,kind==='festival'?4.4:5.7,roofWidth,depth*.48);
   arch.rotation.x=-Math.PI*.5;
   arch.rotateY(-Math.PI*.5);
   for(const edge of [-1,1])box(parent,coping,x-side*depth*.47,y+.19,z+edge*roofWidth*.496,depth*.91,.26,.26);
   if(kind==='festival')box(parent,paleStone,x,y-1.42,z,depth+.12,2.4,width);
  }else{
   box(parent,coping,x,y+.05,z,depth+.38,.35,width+.40);
   box(parent,kind==='crown'?office:roof,x,y+.65,z,depth*.68,1.08,width*.69);
  }
 }
 function riverfrontBuilding(model){
  const block=new THREE.Group();
  block.name=model.name;
  for(const entry of model.parts){
   const {at,width,height,depth,texture,offset=0,top}=entry;
   const x=model.side*(offset+depth*.5);
   const z=-model.side*at;
   const y=quayLevel+.17;
   const finish=frontageFinishes.get(texture);
   const modern=texture.startsWith('canary')||texture.startsWith('paris-')||texture==='festival-hall';
   volumetricBuilding(block,{x,y,z,depth,height,width,front:finish,sideWall:modern?paving:paleStone,trim:modern?iron:coping,side:model.side,modern});
   box(block,paleStone,x,y+.12,z,depth+.18,.24,width+.18);
   roofOfBuilding(block,model.side,x,y+height,z,width,depth,top);
   for(const edge of [-1,1]){
    const corner=x+edge*depth*.5;
    box(block,texture.includes('glass')?iron:capstone,corner,y+height*.5,z+width*.497,.10,height,.16);
   }
  }
  merge(block);
  const position=station(model.bridge)+model.along;
  register(block,position,model.side*(quay+model.setback));
  if(!model.keepFront)frontages.push({side:model.side,distance:position,radius:model.width*.52});
 }
 const frontages=[];
 const warehouseRoof=new THREE.CylinderGeometry(1,1.16,1,4,1,false,Math.PI/4);
 geometries.push(warehouseRoof);
 function frontage(name,distance,side,style,scale=1){
  const structure=new THREE.Group();
  structure.name=name;
  const base=quayLevel;
  if(style==='photo'||style==='wharf'||style==='containers'||style==='globe'){
   const map=style==='globe'?cityTextures[5]:style==='wharf'?cityTextures[4]:style==='containers'?cityTextures[0]:shoreTextures[side>0?0:1];
   const width=(style==='globe'?66:style==='wharf'?36:style==='containers'?48:side>0?107:74)*scale;
   const height=width*map.image.height/map.image.width;
   const photo=new THREE.MeshBasicMaterial({map,alphaTest:.60,alphaToCoverage:true,toneMapped:false,side:THREE.DoubleSide});
   materials.push(photo);
   box(structure,paleStone,0,base+1,0,12,2,width);
   const wallHeight=style==='photo'?height*.72:height*.93;
   const depth=style==='photo'?20:style==='globe'?22:17;
   const x=side*(depth*.5-6);
   // The solid roof and side returns sit behind the source photograph's silhouette.
   const trim=style==='containers'?iron:capstone;
   const wall=new THREE.MeshStandardMaterial({color:style==='containers'?0x99978f:0x9b8b73,roughness:.88});
   materials.push(wall);
   const recess=style==='photo'?1.45:.66;
   volumetricBuilding(structure,{x:x+side*recess,y:base+2,z:0,depth:depth-recess,height:wallHeight,
    width:width*.975,front:wall,sideWall:wall,trim,side,modern:style==='containers'});
   roofOfBuilding(structure,side,x+side*recess,base+2+wallHeight,0,width*.975,depth-recess,
    style==='containers'||style==='globe'?'civic':'mansard');
   const face=part(structure,plane,photo,-side*6.009,base+2+height*.5,0,width,height,1);
   face.rotation.y=-side*Math.PI/2;
   if(style==='globe'){
    for(const z of [-24,-8,8,24]){
     box(structure,office,2,base+height+3.1,z,4.6,3.8,5.2);
     box(structure,coping,2,base+height+5.1,z,4.7,.32,5.3);
    }
   }
  }else if(style==='wheel'){
   const radius=40;
   for(let n=0;n<36;n++){
    const a=2*Math.PI*n/36,b=2*Math.PI*(n+1)/36;
    const z=radius*Math.cos(a),y=base+radius+7+radius*Math.sin(a);
    rail(structure,coping,0,y,z,0,base+radius+7+radius*Math.sin(b),radius*Math.cos(b),.34);
    rail(structure,structuralIron,0,base+radius+7,0,0,y,z,.081);
    part(structure,ball,office,0,y,z,1.1,.78,1.46);
   }
   for(const z of [-9,9])rail(structure,coping,8,base,z,0,base+radius+7,0,1.04);
  }else if(style==='spire'){
   box(structure,office,0,base+2.5,0,14,5,14);
   const pyramid=new THREE.CylinderGeometry(.025,1,1,4,1,false,Math.PI/4);
   geometries.push(pyramid);
   part(structure,pyramid,office,0,base+40,0,12,71,12);
   for(let y=8;y<67;y+=3){
    const size=20*(1-y/76);
    box(structure,structuralIron,0,base+y,0,size,.105,size);
   }
  }else if(style==='radio'){
   part(structure,peg,paleStone,0,base+6,0,24,12,24);
   part(structure,peg,coping,0,base+12.1,0,24.3,.51,24.3);
   for(let n=0;n<36;n++){
    const angle=n*Math.PI/18;
    const window=box(structure,office,Math.sin(angle)*24,base+7.5,Math.cos(angle)*24,3.8,6,.16);
    window.rotation.y=angle;
   }
   box(structure,office,0,base+20,0,10,26,14);
  }else if(style==='cathedral'||style==='dome'){
   box(structure,paleStone,0,base+7.5,0,24,15,38);
   box(structure,coping,0,base+15,0,25,.75,39);
   if(style==='cathedral'){
    const nave=part(structure,peg,roof,0,base+17.6,4,1,1,1);
    const g=new THREE.CylinderGeometry(1,1,1,3,1,false,Math.PI/2);
    geometries.push(g);nave.geometry=g;nave.rotation.x=Math.PI/2;nave.scale.set(12,31,5);
    for(const z of [-15,-5]){
     tiledBlock(structure,paleStone,-side*6,base+10,z,9,20,7.6);
     box(structure,coping,-side*6,base+20,z,9.3,.52,8);
     box(structure,roof,-side*10.56,base+16.4,z,.15,3.4,1.9);
    }
   }else{
    part(structure,peg,paleStone,0,base+18,0,8.4,7,8.4);
    part(structure,ball,name.includes('Invalides')?gilding:roof,0,base+21,0,8.6,10,8.6);
    part(structure,peg,coping,0,base+32,0,.76,4,.76);
   }
  }else{
   const width=(style==='museum'?51:34)*scale;
   const height=style==='museum'?13:19;
   tiledBlock(structure,style==='warehouse'?brick:paleStone,0,base+height*.5,0,19,height,width);
   box(structure,coping,0,base+height,0,19.5,.65,width+.5);
   for(let z=-width*.44;z<width*.44;z+=3.1)
    for(let y=base+3;y<base+height-1;y+=3.5){
     box(structure,roof,-side*9.52,y,z,.10,1.85,1.2);
     box(structure,coping,-side*9.57,y-.93,z,.20,.12,1.36);
    }
   if(style==='museum'){
    const barrel=part(structure,ball,roof,0,base+height,0,9.1,5.5,width*.47);
    barrel.scale.z=width*.43;
    for(const z of [-width*.35,width*.35]){
     const clock=part(structure,peg,coping,-side*9.63,base+height-2,z,1.3,.18,1.3);
     clock.rotation.z=Math.PI/2;
    }
   }else for(const z of [-width*.42,width*.42]){
    tiledBlock(structure,paleStone,-side*6,base+height*.58,z,8,height*1.16,5.6);
    for(const offset of [-1.8,0,1.8])box(structure,coping,-side*6,base+height*1.17,z+offset,8.2,.7,.84);
   }
  }
  merge(structure);
  register(structure,distance,side*(quay+(style==='wheel'?21:19)));
  frontages.push({side,distance,radius:style==='photo'?65:32});
 }
 if(london){
  frontage('Palace of Westminster',station('Westminster Bridge')-78,1,'photo');
  frontage('County Hall',station('Westminster Bridge')+53,-1,'photo');
  frontage('London Eye',station('Westminster Bridge')+232,-1,'wheel');
  frontage('St Paul’s Cathedral',station('Millennium Bridge')+65,1,'dome');
  frontage('Tate Modern',station('Millennium Bridge')-51,-1,'warehouse');
  frontage('The Shard',station('London Bridge')+75,-1,'spire');
  frontage('Tower of London',station('Tower Bridge')-124,1,'fort');
  frontage('Sea Containers House',station('Blackfriars Bridge')-98,-1,'containers');
  frontage('New Crane Wharf',station('Tower Bridge')+1610,1,'wharf');
  frontage('Globe Wharf',6580,-1,'globe');
 }else{
  frontage('Notre-Dame',station('Pont au Double')-17,-1,'cathedral');
  frontage('Louvre',station('Pont du Carrousel')-33,-1,'fort',1.45);
  frontage('Dôme des Invalides',station('Pont des Invalides')+102,1,'dome');
  frontage('Grand Palais',station('Pont Alexandre III')+76,-1,'museum');
  frontage('Palais de Chaillot',station('Pont d’Iéna')-40,-1,'fort',1.5);
  frontage('Maison de la Radio',station('Pont de Grenelle')-190,-1,'radio');
 }
 register(landmarkTower(),london?station('Westminster Bridge')-34:station('Pont d’Iéna')+98,quay+(london?11:78));
 for(const landmark of landmarksByRoute)riverfrontBuilding(landmark);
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
  const matrix=new THREE.Matrix4(),normalMatrix=new THREE.Matrix3(),v=new THREE.Vector3(),normal=new THREE.Vector3();
  for(const meshes of buckets.values()){
   const vertices=[],normals=[],uvs=[];
   for(const mesh of meshes){
    const geometry=mesh.geometry;
    const source=geometry.attributes;
    matrix.multiplyMatrices(base,mesh.matrixWorld);
    normalMatrix.getNormalMatrix(matrix);
    const metreUV=geometry===cube?mesh.material.userData.metreUV:null;
    for(let i=0;i<(geometry.index?.count??source.position.count);i++){
     const n=geometry.index?geometry.index.getX(i):i;
     v.fromBufferAttribute(source.position,n).applyMatrix4(matrix).toArray(vertices,vertices.length);
     normal.fromBufferAttribute(source.normal,n).applyNormalMatrix(normalMatrix).toArray(normals,normals.length);
     if(metreUV){
      const nx=Math.abs(normal.x),ny=Math.abs(normal.y),nz=Math.abs(normal.z);
      const vertical=ny>=nx&&ny>=nz;
      const along=nx>nz&&!vertical?v.z:v.x;
      uvs.push(along/metreUV[0],(vertical?v.z:v.y)/metreUV[1]);
     }else{
      uvs.push(source.uv.getX(n),source.uv.getY(n));
     }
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
 const originals={
  deck:[deck,bridgeDepth*.5*deck.scale.z],
  additional:[additional,london?6.2:3.6],
  downstream:[downstream,6.8],
 };
 for(const [bridge] of Object.values(originals)){
  if(london)bridge.scale.x*=(quay+6)/52;
  merge(bridge);
 }
 const crossings=itinerary.crossings.map(crossing=>{
  const [object,halfDepth]=crossing.model?originals[crossing.model]:buildCrossing(crossing);
  return {...crossing,object,halfDepth};
 });
 const tiles=new Map();
 function createTile(index){
  const first=geometries.length;
  const tile=embankment(index),center=index*sectionLength;
  merge(tile.quays);merge(tile.background);merge(tile.houses);
  // Bend the continuous quay to the sampled centreline. Buildings keep straight walls.
  const frame=itinerary.sample(center),samples=new Map();
  for(const mesh of tile.quays.children){
   const {position,normal}=mesh.geometry.attributes;
   for(let i=0;i<position.count;i++){
    const along=position.getZ(i);
    if(!samples.has(along))samples.set(along,positionAlong(itinerary,frame,center+along));
    const {x,z,yaw}=samples.get(along);
    const cos=Math.cos(yaw),sin=Math.sin(yaw),side=position.getX(i);
    position.setXYZ(i,x+side*cos,position.getY(i),z-side*sin);
    const nx=normal.getX(i),nz=normal.getZ(i);
    normal.setXYZ(i,nx*cos+nz*sin,normal.getY(i),-nx*sin+nz*cos);
   }
   mesh.geometry.computeBoundingSphere();
  }
  group.add(tile.segment);
  return {segment:tile.segment,owned:geometries.splice(first)};
 }
 function releaseTile(tile){
  tile.segment.removeFromParent();
  for(const geometry of tile.owned)geometry.dispose();
 }
 let frame=itinerary.sample(0);
 function pointAt(station,lateral=0){return positionAlong(itinerary,frame,station,lateral);}
 function trafficLane(station){
  const crossing=crossings.find(bridge=>Math.abs(bridge.distance-station)<45);
  if(!crossing)return 20;
  const distance=Math.abs(crossing.distance-station);
  const local=crossing.model==='deck'?(london?14.85*(quay+6)/52:10)
   :crossing.model==='downstream'?(london?11*(quay+6)/52:16)
   :crossing.model==='additional'?(london?8*(quay+6)/52:7.3)
   :crossing.type==='arts'?4.2:crossing.type==='footiron'?5.8:7.6;
  return THREE.MathUtils.lerp(local,20,THREE.MathUtils.smoothstep(distance,crossing.halfDepth+8,45));
 }
 function place(object,distance,lateral=0,turn=0){
  const point=pointAt(distance,lateral);
  object.position.x=point.x;
  object.position.z=point.z;
  object.rotation.y=point.yaw+turn;
 }
 function update(distance){
  frame=itinerary.sample(distance);
  const first=Math.floor((distance-(compact?288:192))/sectionLength);
  const last=Math.ceil((distance+(compact?550:780))/sectionLength);
  for(const [index,tile] of tiles){
   if(index<first||index>last){releaseTile(tile);tiles.delete(index);}
  }
  for(let index=first;index<=last;index++){
   if(!tiles.has(index))tiles.set(index,createTile(index));
   place(tiles.get(index).segment,index*sectionLength);
  }
  let axial=Infinity,halfDepth=0,nearest=Infinity;
  for(const bridge of crossings){
   const relative=bridge.distance-distance;
   bridge.object.visible=relative>-(compact?270:165)&&relative<(compact?710:950);
   if(bridge.object.visible)place(bridge.object,bridge.distance);
   if(Math.abs(relative)<nearest){
    nearest=Math.abs(relative);axial=bridge.object.position.z;halfDepth=bridge.halfDepth;
   }
  }
  for(const {object,distance:station,lateral,turn} of landmarks){
   object.visible=station-distance>-(compact?300:180)&&station-distance<(compact?950:1380);
   if(object.visible){
    place(object,station,lateral,turn??0);
    if(turn===null)object.rotation.y=Math.atan2(-object.position.x,-object.position.z);
   }
  }
  return {axial:nearest>150?Infinity:axial,halfDepth};
 }
 update(0);
 return {group,sky,bridgeCenter,bridgeDepth,update,pointAt,trafficLane,length:itinerary.length,dispose(){
  group.removeFromParent();
  for(const tile of tiles.values())releaseTile(tile);
  tiles.clear();
  [stone,sky,foliage,...facadeTextures,...bridgeTextures.flatMap(([,color,detail])=>[color,detail]),landmark,...facades,...shoreTextures,...cityTextures,...closeupTextures,...frontageTextures,glazed].forEach(t=>t.dispose());
  materials.forEach(m=>m.dispose());
  geometries.forEach(g=>g.dispose());
 }};
}

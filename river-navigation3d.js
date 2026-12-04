import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import * as THREE from './vendor/three.module.js';
import * as Weathering from './weathering.js';
import {makeRelief} from './relief3d.js';
import {makeTowerBridge} from './tower-bridge3d.js';
import {makeCityTrees,hybridTree} from './city-trees3d.js';
import {makeOrsay,makeLouvre,makeNotreDame,makePalaisChaillot,makeLondonEye,makeTowerOfLondon,makeStPauls,makeShard,makeGrandPalais,makeInstitut,makeTateModern,makeBattersea,makeHotelDeVille,makeInstitutMondeArabe,makeAusterlitz,makeMinistereBercy,makeBercyArena,makeBnF,makeCanaryWharf,makeGreenwich,makeO2,makeThamesBarrier} from './riverside-monuments.js';
import {makePontDeSully,makePontDeBercy,makePasserelle,makeSouthwarkBridge,makeLondonBridge,makeGate} from './river-extras.js';
import {makeWalkers,makeQuayBirds} from './people3d.js';
import {makeElizabethTower,makeEiffelTower,addCastShadow} from './monuments3d.js';

// A compressed river section in metres. Advancing moves the entire world by -distance.
const quay=46,sectionLength=96,bridgeCenter=89,bridgeWidth=104,bridgeDepth=24;
const archSpan=bridgeWidth/2;
const quayLevel=3.78;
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
export async function makeBridgeRoute(location,{vr=false}={}) {
 let ahead=vr?1600:2300;
 const london=location==='thames';
 const shoreNames=banks[Number(london)].flat();
 const loader=new THREE.TextureLoader();
 const images=['media/thames/embankment.webp',london?'media/paris-3d/ciel-du-tamigi.webp':'media/paris-3d/ciel-de-la-seine.webp','media/paris-3d/facade-1.webp',
  'media/paris-3d/facade-2.webp','media/paris-3d/facade-3.webp','media/paris-3d/plane-tree.webp',...shoreNames.map(name=>`media/paris-3d/${name}.webp`)];
 const [bankTextures,bridgeTextures,landmark,facadeTextures]=await Promise.all([
  Promise.all(images.map(name=>loadTexture(name,true))),
  Promise.all(['ashlar','granite','paint','iron'].map(async name=>[
   name,await loadTexture(`media/paris-3d/bridge-${name}-color.webp`,true,true),
   await loadTexture(`media/paris-3d/bridge-${name}-surface.webp`,false,true),
  ])),
  null,
  Promise.all((london?['westminster-span-0','westminster-span-1','westminster-span-2']:['alexandre-relief'])
   .map(name=>loadTexture(`media/paris-3d/${name}.webp`,true))),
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
 const vegetation=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.49,side:THREE.DoubleSide,roughness:1,envMapIntensity:.24});
 // Weathered, varied surfaces instead of clean uniform finishes.
 houseFinishes.forEach(m=>Weathering.facade(m,{london}));Weathering.zincRoof(roof,{london});Weathering.foliage(vegetation);
 Weathering.stone(ashlar,{waterline:true,key:'ashlar'});Weathering.stone(cutwater,{waterline:true,key:'cutwater'});Weathering.stone(capstone,{streaks:.5,key:'cap'});
 Weathering.stone(masonry,{key:'masonry'});Weathering.stone(pierStone,{waterline:true,key:'pier'});Weathering.stone(archStone,{key:'arch'});Weathering.stone(coping,{streaks:.6,key:'coping'});
 const materials=[...houseFinishes,dark,iron,gilding,ashlar,cutwater,capstone,masonry,pierStone,coping,structuralIron,paving,roof,glass,vegetation,archStone,paintedSteel];
 const firstBridgeExtra=materials.length;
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
 // Paris: the gilded relief is lit as gilt bronze (metal reflecting the sky), not pasted on as a self-lit photo.
 const photoFaces=facadeTextures.map(map=>london?new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,toneMapped:false})
  :new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,alphaTest:.45,color:0xf2e6cf,metalness:.62,roughness:.34,envMapIntensity:1.35,
   emissive:0xffffff,emissiveMap:map,emissiveIntensity:.45}));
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
  const relief=makeRelief(facadeTextures[0].image);geometries.push(relief.geometry);materials.push(relief.material);shoreTextures.push(...relief.material.userData.textures);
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
   // The Nymphs of the Seine and the arms of Paris, as sculpted gilt-bronze relief.
   const sculpture=part(deck,relief.geometry,relief.material,0,7.33,z+side*.42);
   if(side<0)sculpture.rotation.y=Math.PI;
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
 let towerBridge=null;
 const downstream=new THREE.Group();
 downstream.name=london?'Tower Bridge':'Pont d’Iéna';
 downstream.position.z=275;
 channel.add(downstream);
 if(london){
  // Modelled Tower Bridge on its granite piers (towers, turrets, roofs, walkways, chains, bascules).
  for(const x of [-24,24])stonePier(downstream,x,-1.5,3.53,12.1,18.9,2.25);
  towerBridge=makeTowerBridge();
  downstream.add(towerBridge);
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

 const lastBridgeMaterial=materials.length;
 // The earlier photographic banks are projected onto fixed shoreline surfaces.
 // These surfaces move with the quays, including in the reflection pass.
 function photographicBank(texture,side,from,length){
  const position=[],uv=[],indices=[],shoreAlong=[];
  const samples=72;
  for(let i=0;i<=samples;i++){
   const nearToFar=i/samples;
   const depth=(1/(1-.58*nearToFar)-1)/(1/.42-1);
   const z=from+depth*length;
   const rise=24/(1-(london?.48:.58)*nearToFar);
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
   shader.vertexShader='attribute float shoreAlong; varying float along; varying vec3 bankWorld;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nalong=shoreAlong;bankWorld=(modelMatrix*vec4(position,1.)).xyz;');
   shader.fragmentShader='varying float along; varying vec3 bankWorld;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    `#include <map_fragment>
    // Keep fine silhouette coverage while the two stretches crossfade.
    diffuseColor.a=smoothstep(.15,.83,diffuseColor.a)*smoothstep(.10,.42,along)*(1.-smoothstep(.88,1.,along));
    // Close to the boat the projected photo is seen too obliquely and smears: let the modelled quay take over.
    diffuseColor.a*=smoothstep(80.,165.,abs(bankWorld.z-cameraPosition.z));
    float luma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(luma),${london?'.12':'.06'});
    `);
  };
  material.customProgramCacheKey=()=> london?'bank-photo-thames-near-fade':'bank-photo-seine-near-fade';
  materials.push(material);
  part(channel,geo,material,0,0,0);
 }
 for(const [index,texture] of shoreTextures.slice(0,4).entries()){
  const second=index>=2;
  const from=second?124:london?-25:12;
  photographicBank(texture,index%2?-1:1,from,second?331:181-from);
 }

 // Modelled monuments (real proportions), seen through their own aerial haze.
 const monumentCfg=(globalThis.__monumentCfg||{})[location]||{};
 const monument=london?makeElizabethTower({hazeColor:0xa9b0b1,hazeDistance:monumentCfg.haze??1400})
  :makeEiffelTower({hazeColor:0xb3c2d1,hazeDistance:monumentCfg.haze??1300});
 monument.position.set(monumentCfg.x??(london?62:150),quayLevel-(london?0:1),monumentCfg.z??(london?150:520));
 monument.scale.setScalar(monumentCfg.s??(london?.62:.62));
 monument.rotation.y=monumentCfg.ry??(london?0:.35);
 channel.add(monument);
 addCastShadow(monument,{toLight:london?new THREE.Vector3(22,30,19):new THREE.Vector3(26,19,13),opacity:london?.26:.5,quayLevel,wallX:quay-2.36});
 // Landmarks along the rest of the route, in river order; the sequence repeats on long sessions.
 // side: +1 left bank (screen left), -1 right bank. x: distance of the river front from the axis.
 // half: half length along the river (m, after scaling) of the stretch where the quay houses give way.
 const hz={hazeColor:london?0xa9b0b1:0xb3c2d1,hazeDistance:london?1400:1300};
 // Each landmark appears once, in the real order along the river (no repeats).
 // Route of about 6 km from START to FINISH. full: modelled at real size across the river (bridges, gates).
 const routeFinish=6000;
 const riverside=(london?[
  {make:makeGate.bind(null,'START'),side:0,z:34,half:0,full:true},
  {object:monument,side:1,z:monument.position.z,half:45},
  {make:makeBattersea,side:-1,x:110,z:380,half:0},
  {make:makeLondonEye,side:-1,x:75,z:640,half:0},
  {make:makeTateModern,side:-1,x:52,z:1000,half:66},
  {make:makeStPauls,side:1,x:62,z:1150,half:62},
  {make:makeSouthwarkBridge,side:0,z:1350,half:14,full:true,bridge:9},
  {make:makeShard,side:-1,x:250,z:1550,half:0},
  {make:makeLondonBridge,side:0,z:1750,half:20,full:true,bridge:16},
  {make:makeTowerOfLondon,side:1,x:52,z:1950,half:64},
  {make:makeCanaryWharf,side:1,x:90,z:3000,half:0},
  {make:makeGreenwich,side:-1,x:52,z:3900,half:80},
  {make:makeO2,side:-1,x:52,z:4900,half:115},
  {make:makeThamesBarrier,side:0,z:5800,half:16,full:true},
  {make:makeGate.bind(null,'FINISH'),side:0,z:routeFinish,half:0,full:true},
 ]:[
  {make:makeGate.bind(null,'START'),side:0,z:34,half:0,full:true},
  {make:makePalaisChaillot,side:-1,x:52,z:520,half:70},
  {object:monument,side:1,z:monument.position.z,half:50},
  {make:makeGrandPalais,side:-1,x:52,z:980,half:78},
  {make:makeOrsay,side:1,x:52,z:1400,half:56},
  {make:makeLouvre,side:-1,x:52,z:1900,half:96},
  {make:makeInstitut,side:1,x:52,z:2350,half:44},
  {make:makeNotreDame,side:1,x:52,z:2850,half:46},
  {make:makeHotelDeVille,side:-1,x:52,z:3150,half:52},
  {make:makePontDeSully,side:0,z:3450,half:14,full:true,bridge:10},
  {make:makeInstitutMondeArabe,side:1,x:52,z:3750,half:40},
  {make:makeAusterlitz,side:1,x:52,z:4250,half:40},
  {make:makeMinistereBercy,side:-1,x:52,z:4700,half:14},
  {make:makePontDeBercy,side:0,z:4950,half:19,full:true,bridge:15},
  {make:makeBercyArena,side:-1,x:52,z:5200,half:50},
  {make:makeBnF,side:1,x:52,z:5550,half:105},
  {make:makePasserelle,side:0,z:5800,half:7,full:true,bridge:3},
  {make:makeGate.bind(null,'FINISH'),side:0,z:routeFinish,half:0,full:true},
 ]).map(entry=>{
  if(entry.object)return entry;
  const object=entry.make(hz);
  if(entry.full)object.position.set(0,0,entry.z);
  else{
   object.scale.setScalar(.62);
   object.rotation.y=entry.side>0?0:Math.PI;
   object.position.set(entry.side*entry.x,quayLevel,entry.z);
  }
  channel.add(object);
  return {...entry,object};
 });
 const riversidePeriod=2700;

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
 function house(parent,side,x,z,w,h,variant){
  const before=parent.children.length;
  houseBody(parent,side,x,z,w,h,variant);
  // Every part carries its house's footprint, so a single house can step aside for a monument.
  for(const item of parent.children.slice(before)){item.userData.houseCenter=[x,z];item.userData.houseFlag=parent.userData.far?2:1;}
 }
 function houseBody(parent,side,x,z,w,h,variant){
  const baseY=quayLevel+.24;
  const depth=12+(variant%3)*1.3,finish=houseFinishes[variant%houseFinishes.length];
  const y=baseY+h/2;
  tiledBlock(parent,cutwater,x,quayLevel+.09,z,depth+.34,.54,w+.24);
  const tone=(variant*.6180339+Math.abs(z)*.0137+(side<0?.31:0))%1;
  box(parent,finish,x,y,z,depth,h,w).userData.variant=tone;
  box(parent,capstone,x,baseY+h+.13,z,depth+.78,.38,w+.65);
  const top=part(parent,peg,roof,x,baseY+h+2.1,z,1,1,1);
  // Mansard profile, oriented along the quay.
  const mansard=new THREE.CylinderGeometry(1,1.43,1,4,1,false,Math.PI/4);
  geometries.push(mansard);
  top.geometry=mansard;
  top.scale.set(depth*.55,4.25,w*.55);top.userData.variant=tone;
  for(const offset of [-.25,.25]){
   const stemZ=z+offset*w;
   box(parent,ashlar,x+side*2.35,baseY+h+4.4,stemZ,1.05,2.2,1.05);
   box(parent,dark,x+side*2.35,baseY+h+5.55,stemZ,1.25,.19,1.24);
  }
  for(const delta of [-h*.29,h*.31])box(parent,capstone,x-side*(depth/2+.055),y+delta,z,.16,.13,w+.28);
 }
 // Hybrid plane trees: the photograph of a real plane tree on a camera-facing panel when seen
 // level (it reads as a photo and never shows card polygons), the volumetric 3D model when seen
 // from above or close by. The two are cross-dithered in the shaders (city-trees3d.js).
 const treeKit=makeCityTrees();
 hybridTree(vegetation,'photo');hybridTree(treeKit.leaf,'model');hybridTree(treeKit.bark,'model');
 function cityTree(parent,x,y,z,size,angle){
  const variant=((Math.sin(x*12.9898+z*78.233)*43758.5453)%1+1)%1;
  const center=new THREE.Vector3(x,y+size*.5,z);
  const t=treeKit.templates[Math.floor(variant*4)%4],w=size*(1.0+.12*variant);
  for(const [geometry,finish] of [[t.wood,treeKit.bark],[t.leaves,treeKit.leaf]]){
   const tree=part(parent,geometry,finish,x,y,z,w,size*1.05,w);
   tree.rotation.y=angle;tree.userData.variant=variant;tree.userData.center=center;
  }
  const photo=part(parent,plane,vegetation,x,y+size*.5,z,size*(.84+.1*variant),size,1);
  photo.rotation.y=angle;photo.userData.variant=variant;photo.userData.center=center;
 }
 function embankment(index){
  const segment=new THREE.Group();
  const background=new THREE.Group();
  const houses=new THREE.Group(),housesL=new THREE.Group(),housesR=new THREE.Group();
  houses.add(housesL,housesR);
  segment.add(background,houses);
  for(const side of [-1,1]){
   const x=side*quay;
   tiledBlock(segment,ashlar,x,1.16,0,4.4,4.76,sectionLength+.08);
   tiledBlock(segment,cutwater,x-side*2.07,.05,0,.56,1.64,sectionLength+.08);
   box(segment,capstone,x,3.60,0,4.7,.36,sectionLength+.08);
   // The river walk meets the capstone and continues under the whole building footprint.
   box(segment,paving,x+side*7.9,quayLevel-.18,0,14.4,.36,sectionLength+.08);
   box(segment,paving,x+side*27,quayLevel-.30,0,25,.60,sectionLength+.08);
   box(segment,iron,x-side*1.93,4.51,0,.10,.085,sectionLength+.08);
   box(segment,iron,x-side*1.93,4.05,0,.07,.07,sectionLength+.08);
   for(let z=-46;z<48;z+=2.6)box(segment,iron,x-side*1.93,4.14,z,.083,.87,.084);
   for(const z of [-33,0,33])streetlamp(segment,x-side*.9,3.8,z);
   for(let n=0;n<4;n++){
    const z=-36+n*24;
    const variant=(17*index+n*11+(side<0?5:0))%19;
    if(variant%7!==0)house(side>0?housesL:housesR,side,x+side*(16+(variant%6)),z,19+variant%5,16+(variant%6)*1.6,variant);
   }
   // Plane trees in a regular row along the quay, as on the real embankments.
   for(let z=-42;z<46;z+=11){
    const r=((Math.sin(index*91.7+z*12.3+side*5.1)*43758.5453)%1+1)%1;
    if(r<.08)continue;
    cityTree(background,x+side*(4.6+r*1.2),quayLevel-.05,z+(r-.5)*2.2,9.5+r*4.5,r*Math.PI);
   }
  }
  group.add(segment);
  return {segment,background,houses,housesL,housesR};
 }
 // Submit the stone, foliage, and railing in batches instead of hundreds of separate draw calls.
 function merge(parent,info=[0,0]){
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
   const vertices=[],normals=[],uvs=[],variants=[],bridgeInfo=[],colors=[],centers=[],houseKeys=[];const needsCenter=meshes[0].material.userData.needsCenter,housed=meshes.some(m=>m.userData.houseFlag);
   for(const mesh of meshes){
    const geometry=mesh.geometry;
    const source=geometry.attributes;
    matrix.multiplyMatrices(base,mesh.matrixWorld);
    normalMatrix.getNormalMatrix(matrix);
    const center=needsCenter?(mesh.userData.center?mesh.userData.center.clone().applyMatrix4(mesh.parent.matrixWorld).applyMatrix4(base):new THREE.Vector3().setFromMatrixPosition(matrix)):null;
    const metreUV=geometry===cube?mesh.material.userData.metreUV:null;
    for(let i=0;i<(geometry.index?.count??source.position.count);i++){
     const n=geometry.index?geometry.index.getX(i):i;
     v.fromBufferAttribute(source.position,n).applyMatrix4(matrix).toArray(vertices,vertices.length);variants.push(mesh.userData.variant??0);bridgeInfo.push(info[0],info[1]);if(source.color)colors.push(source.color.getX(n),source.color.getY(n),source.color.getZ(n));else colors.push(1,1,1);if(center)center.toArray(centers,centers.length);if(housed){const hc=mesh.userData.houseCenter;houseKeys.push(hc?hc[0]:0,hc?hc[1]:0,mesh.userData.houseFlag??0,0);}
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
   geometry.setAttribute('variant',new THREE.Float32BufferAttribute(variants,1));
   geometry.setAttribute('bridgeInfo',new THREE.Float32BufferAttribute(bridgeInfo,2));
   if(needsCenter)geometry.setAttribute('objCenter',new THREE.Float32BufferAttribute(centers,3));
   if(housed)geometry.setAttribute('houseKey',new THREE.Float32BufferAttribute(houseKeys,4));
   if(meshes[0].material.vertexColors)geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
   geometries.push(geometry);
   const batch=new THREE.Mesh(geometry,meshes[0].material);
   batch.castShadow=meshes[0].castShadow;
   if(housed&&!meshes[0].material.alphaTest)batch.customDepthMaterial=houseDepth;
   parent.add(batch);
  }
 }
 // Everything built from here up to the merge belongs to a crossing: shade what lies under the decks.
 for(const m of new Set([masonry,pierStone,coping,archStone,paintedSteel,structuralIron,gilding,dark,iron,...materials.slice(firstBridgeExtra,lastBridgeMaterial)]))
  if(m.isMeshStandardMaterial)Weathering.underBridge(m);
 merge(deck,[bridgeDepth/2,london?6.8:8.7]);merge(downstream,[london?6.45:7.4,london?7.7:6.9]);merge(additional,[london?3.7:3.62,london?6.8:5.6]);
 const crossings=[[deck,bridgeDepth*.5*deck.scale.z],[additional,london?6.2:3.6],[downstream,6.8]];
 for(const r of riverside)if(r.bridge)crossings.push([r.object,r.bridge]);
 // Per-house hiding (vertex shader): next to a visible monument on the same bank, and, for the far
 // rows, wherever the detailed embankments already stand.
 const worldPoint=new THREE.Vector3();
 const houseBlock={value:Array.from({length:12},()=>new THREE.Vector4())},houseNear={value:-1e9};
 const houseHideCode=`
  if(houseKey.z>.5){
   vec3 hc=(modelMatrix*vec4(houseKey.x,0.,houseKey.y,1.)).xyz;
   bool hideHouse=houseKey.z>1.5&&hc.z<houseNear;
   if(houseKey.z<2.5)for(int i=0;i<12;i++){vec4 b=houseBlock[i];if(b.w>.5&&hc.x*b.x>0.&&abs(hc.z-b.y)<b.z)hideHouse=true;}
   if(hideHouse)gl_Position=vec4(0.,0.,-2.,1.);
  }`;
 function houseHide(material){
  const prev=material.onBeforeCompile,prevKey=material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile=function(shader,renderer){
   prev?.call(this,shader,renderer);
   shader.uniforms.houseBlock=houseBlock;shader.uniforms.houseNear=houseNear;
   shader.vertexShader='attribute vec4 houseKey;\nuniform vec4 houseBlock[12];\nuniform float houseNear;\n'+shader.vertexShader.replace('#include <logdepthbuf_vertex>','#include <logdepthbuf_vertex>'+houseHideCode);
  };
  material.customProgramCacheKey=()=>(prevKey?prevKey():'')+'|houseHide';
  material.needsUpdate=true;
 }
 const houseDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
 const sections=Array.from({length:vr?6:8},(_,index)=>embankment(index+1));
 sections.forEach(({segment,background,housesL,housesR})=>{merge(segment);merge(background);merge(housesL);merge(housesR);});
 // Far rows: houses and plane trees from where the detailed embankments end up to the horizon,
 // so the monuments seen 2 km ahead stand in a continuous city rather than in an empty plain.
 const farLength=sectionLength*4;
 function farTile(index){
  const tile=new THREE.Group(),rows=new THREE.Group(),trees=new THREE.Group();
  rows.userData.far=true;tile.add(rows,trees);
  for(const side of [-1,1]){
   const x=side*quay;
   box(rows,paving,x+side*20,quayLevel-.33,0,40,.6,farLength+.1);
   // Quay wall in 24 m pieces (flag 3: hidden where the detailed embankment stands, never for monuments).
   for(let n=0;n<16;n++){
    const z=-farLength/2+12+n*24,before=rows.children.length;
    tiledBlock(rows,ashlar,x,1.16,z,4.4,4.76,24.02);
    box(rows,capstone,x,3.60,z,4.7,.36,24.02);
    for(const item of rows.children.slice(before)){item.userData.houseCenter=[x,z];item.userData.houseFlag=3;}
   }
   for(let n=0;n<16;n++){
    const z=-farLength/2+12+n*24;
    const variant=(17*(index*4+(n>>2))+(n&3)*11+(side<0?5:0))%19;
    if(variant%7!==0)house(rows,side,x+side*(16+(variant%6)),z,19+variant%5,16+(variant%6)*1.6,variant);
   }
   for(let z=-farLength/2+5;z<farLength/2;z+=11){
    const r=((Math.sin(index*57.3+z*12.3+side*5.1)*43758.5453)%1+1)%1;
    if(r<.08)continue;
    const size=9.5+r*4.5,tx=x+side*(4.6+r*1.2),tz=z+(r-.5)*2.2;
    const photo=part(trees,plane,vegetation,tx,quayLevel-.05+size*.5,tz,size*(.84+.1*r),size,1);
    photo.rotation.y=r*Math.PI;photo.userData.variant=r;photo.userData.center=new THREE.Vector3(tx,quayLevel-.05+size*.5,tz);
    photo.userData.houseCenter=[tx,tz];photo.userData.houseFlag=3;
   }
  }
  merge(rows);merge(trees);
  group.add(tile);
  return tile;
 }
 const farTiles=Array.from({length:6},(_,index)=>farTile(index));
 // VR: the repeating quay sections are baked into one mesh per material holding two full cycles;
 // a draw range shows the current window, so the river costs a handful of draws instead of ~100.
 function ringMerge(slots,length,pick){
  const n=slots.length,buckets=new Map(),inv=new THREE.Matrix4(),rel=new THREE.Matrix4(),v=new THREE.Vector3();
  slots.forEach((slot,i)=>{slot.position.set(0,0,0);slot.updateMatrixWorld(true);inv.copy(slot.matrixWorld).invert();
   for(const mesh of pick(slot)){if(!mesh.isMesh||Array.isArray(mesh.material))continue;const key=mesh.material.uuid+'|'+Object.keys(mesh.geometry.attributes).sort().join(',')+'|'+!!mesh.geometry.index;
    if(!buckets.has(key))buckets.set(key,{material:mesh.material,first:mesh,per:Array.from({length:n},()=>[])});buckets.get(key).per[i].push({mesh,m:rel.multiplyMatrices(inv,mesh.matrixWorld).clone()});}});
  const ring=new THREE.Group(),parts=[];
  for(const b of buckets.values()){const geos=[],offsets=[0];let total=0;
   for(let j=0;j<2*n;j++){for(const {mesh,m} of b.per[j%n]){const g=mesh.geometry.clone();const shift=new THREE.Matrix4().makeTranslation(0,0,j*length).multiply(m);g.applyMatrix4(shift);
     const hk=g.attributes.houseKey;if(hk)for(let q=0;q<hk.count;q++){v.set(hk.getX(q),0,hk.getY(q)).applyMatrix4(shift);hk.setX(q,v.x);hk.setY(q,v.z)}
     const oc=g.attributes.objCenter;if(oc)for(let q=0;q<oc.count;q++){v.fromBufferAttribute(oc,q).applyMatrix4(shift);oc.setXYZ(q,v.x,v.y,v.z)}
     geos.push(g);total+=g.index?g.index.count:g.attributes.position.count}offsets.push(total)}
   if(!geos.length)continue;const merged=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());if(!merged)continue;
   const mesh=new THREE.Mesh(merged,b.material);mesh.frustumCulled=false;mesh.castShadow=b.first.castShadow;mesh.receiveShadow=b.first.receiveShadow;mesh.renderOrder=b.first.renderOrder;mesh.userData={...b.first.userData};ring.add(mesh);parts.push({mesh,offsets});
   for(const list of b.per)for(const {mesh:o} of list)o.removeFromParent();}
  group.add(ring);
  return {update(first,distance,offset=0){const k=((first%n)+n)%n;ring.position.z=(first-k)*length+offset-distance;for(const {mesh,offsets} of parts)mesh.geometry.setDrawRange(offsets[k],offsets[k+n]-offsets[k]);}};
 }
 const nearRing=vr?ringMerge(sections.map(x=>x.segment),sectionLength,seg=>{const list=[];seg.traverse(o=>{if(o.isMesh){for(let q=o.parent;q&&q!==seg;q=q.parent)if(sections.some(x=>x.houses===q))return;list.push(o)}});return list}):null;
 const farRing=vr?ringMerge(farTiles,farLength,tile=>{const list=[];tile.traverse(o=>{if(o.isMesh)list.push(o)});return list}):null;
 // Life on the quays: walkers and birds in the route frame (camera near z = 0).
 const walkers=makeWalkers({count:vr?70:180,xOut:56,quayLevel,seed:london?23:7});
 const quayBirds=makeQuayBirds({quayLevel,seed:london?31:13});
 group.add(walkers.group,quayBirds.group);
 // Quay walk occupied by a monument front or a bridge abutment (sideSign, z relative to the boat).
 const walkBlocked=(sideSign,z)=>{
  for(const r of riverside){
   if(!r.half||!r.object.visible)continue;
   if(r.side!==0&&r.side!==sideSign)continue;
   if(Math.abs(z-(r.object.position.z-channelZ))<r.half+2)return true;
  }
  return false;
 };
 let channelZ=0;
 function update(distance,aspect,time=0){
  channel.position.z=-distance;channelZ=distance;
  for(const r of riverside){
   const k=r.cycle?Math.max(0,Math.ceil((distance-260-r.z)/riversidePeriod)):0;
   const z=r.z+k*riversidePeriod;
   r.object.position.z=z;
   r.object.visible=z-distance>(r.object===monument?-1500:-400)&&z-distance<(r.object===monument?2300:ahead);
  }
  // Monuments on a bank push aside only the houses that would stand inside them (world space).
  let slot=0;
  for(const r of riverside){
   if(!r.half||!r.object.visible)continue;
   const p=r.object.getWorldPosition(worldPoint);
   for(const sign of r.side===0?[-1,1]:[Math.sign(p.x)])if(slot<12)houseBlock.value[slot++].set(sign,p.z,r.half+12,1);
  }
  for(;slot<12;slot++)houseBlock.value[slot].w=0;
  walkers.update(distance,time,walkBlocked);quayBirds.update(distance,time,walkBlocked);
  const first=Math.floor((distance-120)/sectionLength);
  sections.forEach(({segment,background,houses,housesL,housesR},index)=>{
   const tile=first+((index-first)%sections.length+sections.length)%sections.length;
   const center=tile*sectionLength;
   segment.position.z=center-distance;
   houses.visible=center<48||center>421;
   housesL.visible=housesR.visible=true;
   background.visible=true;
  });
  nearRing?.update(first,distance);
  const nearEnd=(first+sections.length)*sectionLength-sectionLength/2;
  houseNear.value=group.localToWorld(worldPoint.set(0,0,nearEnd-distance)).z;
  const farFirst=Math.floor(nearEnd/farLength);
  farTiles.forEach((tile,index)=>{
   const f=farFirst+((index-farFirst)%farTiles.length+farTiles.length)%farTiles.length;
   tile.position.z=f*farLength+farLength/2-distance;
  });
  farRing?.update(farFirst,distance,farLength/2);
  let axial=Infinity,halfDepth=0;
  for(const [bridge,depth] of crossings){
   const relative=bridge.position.z-distance;
   if(Math.abs(relative)<Math.abs(axial)){axial=relative;halfDepth=depth;}
  }
  return {axial,halfDepth};
 }
 for(const m of new Set([...houseFinishes,cutwater,capstone,roof,ashlar,dark,vegetation,houseDepth]))houseHide(m);
 update(0);
 return {group,sky,bridgeCenter,bridgeDepth,update,setDetail(level){walkers.group.visible=level>=2;quayBirds.group.visible=level>=1;ahead=level>=3?2300:level>=2?1600:1100;},dispose(){
  group.removeFromParent();riverside.forEach(r=>r.object.userData.dispose?.());walkers.dispose();quayBirds.dispose();towerBridge?.userData.dispose?.();treeKit.dispose();
  [stone,sky,foliage,...facadeTextures,...bridgeTextures.flatMap(([,color,detail])=>[color,detail]),...facades,...shoreTextures].forEach(t=>t.dispose());
  materials.forEach(m=>m.dispose());
  geometries.forEach(g=>g.dispose());
 }};
}

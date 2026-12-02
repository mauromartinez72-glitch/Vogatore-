import * as THREE from './vendor/three.module.js';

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
export async function makeBridgeRoute(location) {
 const london=location==='thames';
 const shoreNames=banks[Number(london)].flat();
 const loader=new THREE.TextureLoader();
 const images=['media/thames/embankment.webp',london?'media/paris-3d/ciel-du-tamigi.webp':'media/paris-3d/ciel-de-la-seine.webp','media/paris-3d/facade-1.webp',
  'media/paris-3d/facade-2.webp','media/paris-3d/facade-3.webp','media/paris-3d/plane-tree.webp',...shoreNames.map((name,i)=>london&&i<2?`media/paris-3d/${i===0?'westminster-palace':'county-photographic'}.webp`:`media/paris-3d/${name}.webp`)];
 const [bankTextures,bridgeTextures,landmark,facadeTextures]=await Promise.all([
  Promise.all(images.map(name=>loadTexture(name,true))),
  Promise.all(['ashlar','granite','paint','iron'].map(async name=>[
   name,await loadTexture(`media/paris-3d/bridge-${name}-color.webp`,true,true),
   await loadTexture(`media/paris-3d/bridge-${name}-surface.webp`,false,true),
  ])),
  loadTexture(london?'media/paris-3d/elizabeth-tower.webp':'media/paris-3d/tour-eiffel.webp',true),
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
 for(const photo of shoreTextures)photo.anisotropy=12;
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
 const vegetation=new THREE.MeshStandardMaterial({map:foliage,alphaTest:.49,side:THREE.DoubleSide,roughness:1,envMapIntensity:.24});
 const materials=[...houseFinishes,dark,iron,gilding,ashlar,cutwater,capstone,masonry,pierStone,coping,structuralIron,paving,roof,glass,vegetation,archStone,paintedSteel];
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

 // The earlier photographic banks are projected onto fixed shoreline surfaces.
 // These surfaces move with the quays, including in the reflection pass.
 function photographicBank(texture,side,from,length,rectified=false){
  const position=[],uv=[],indices=[],shoreAlong=[];
  const samples=72;
  for(let i=0;i<=samples;i++){
   const nearToFar=i/samples;
   const factor=.69;
   const depth=rectified?nearToFar:(1/(1-factor*nearToFar)-1)/(1/(1-factor)-1);
   const z=from+depth*length;
   const rise=rectified?34:24/(1-(london?.48:.58)*nearToFar);
   const u=side>0?nearToFar:1-nearToFar;
   for(let j=0;j<=1;j++){
    position.push(side*(quay+2.55),j?rise:2.55,z);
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
    `diffuseColor *= texture2D(map,vMapUv,-.40);
    // Keep fine silhouette coverage while the two stretches crossfade.
    diffuseColor.a=smoothstep(.15,.83,diffuseColor.a)*smoothstep(0.,.135,along)*(1.-smoothstep(.88,1.,along));
    float luma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(luma),${london?'.12':'.06'});
    `);
  };
  material.customProgramCacheKey=()=> london?'bank-photo-thames':'bank-photo-seine';
  materials.push(material);
  part(channel,geo,material,0,0,0);
 }
 for(const [index,texture] of shoreTextures.slice(0,4).entries()){
  const second=index>=2;
  const from=second?124:london?-25:12;
  photographicBank(texture,index%2?-1:1,from,second?331:181-from,london&&index<2);
 }

 // The photo cutouts stay upright and hold their proportions as the boat draws abreast.
 const height=london?29:33;
 const landmarkFinish=new THREE.MeshBasicMaterial({map:landmark,color:london?0xdccfbf:0xf2efeb,alphaTest:.53,alphaToCoverage:true,toneMapped:false});
 materials.push(landmarkFinish);
 const tower=part(channel,plane,landmarkFinish,london?49.5:53,quayLevel+height/2,
  london?141:241,height*landmark.image.width/landmark.image.height,height,1);
 tower.name=london?'Elizabeth Tower':'Tour Eiffel';
 tower.lookAt(0,tower.position.y,london?39:135);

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
  const baseY=quayLevel+.24;
  const depth=12+(variant%3)*1.3,finish=houseFinishes[variant%houseFinishes.length];
  const y=baseY+h/2;
  tiledBlock(parent,cutwater,x,quayLevel+.09,z,depth+.34,.54,w+.24);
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
  const background=new THREE.Group();
  const houses=new THREE.Group();
  segment.add(background,houses);
  for(const side of [-1,1]){
   const x=side*quay;
   tiledBlock(segment,masonry,x,1.16,0,4.4,4.76,sectionLength+.08);
   tiledBlock(segment,pierStone,x-side*2.07,.05,0,.56,1.64,sectionLength+.08);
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
    if(variant%7!==0)house(houses,side,x+side*(16+(variant%6)),z,19+variant%5,16+(variant%6)*1.6,variant);
    if(n%2!==index%2)cityTree(background,x+side*4.4,quayLevel-.05,z+2,8.5+(variant%4),.15*n);
   }
  }
  group.add(segment);
  return {segment,background,houses};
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
 merge(deck);merge(downstream);merge(additional);
 const crossings=[[deck,bridgeDepth*.5*deck.scale.z],[additional,london?6.2:3.6],[downstream,6.8]];
 const sections=Array.from({length:8},(_,index)=>embankment(index+1));
 sections.forEach(({segment,background,houses})=>{merge(segment);merge(background);merge(houses);});
 function update(distance){
  channel.position.z=-distance;
  const first=Math.floor((distance-120)/sectionLength);
  sections.forEach(({segment,background,houses},index)=>{
   const tile=first+((index-first)%sections.length+sections.length)%sections.length;
   const center=tile*sectionLength;
   segment.position.z=center-distance;
   houses.visible=center<48||center>421;
   background.visible=houses.visible||center===192;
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
  [stone,sky,foliage,...facadeTextures,...bridgeTextures.flatMap(([,color,detail])=>[color,detail]),landmark,...facades,...shoreTextures].forEach(t=>t.dispose());
  materials.forEach(m=>m.dispose());
  geometries.forEach(g=>g.dispose());
 }};
}

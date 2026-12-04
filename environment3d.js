import * as THREE from './vendor/three.module.js';
const {length,shore,wrap}=globalThis.VogataWorld;
const fract=x=>x-Math.floor(x),random=n=>fract(Math.sin(n*127.1+311.7)*43758.5453);
const bands=[0,.65,1.5,3,6,10,16,24,36,52,75,105,145,200,270,360,450,570];
export function terrain(x,z,side=1){const d=Math.max(0,x-shore(z,side));return -.16+Math.min(d,9)*.078+Math.min(19,Math.max(0,d-9)*.060)*(0.72+.22*Math.sin(z*Math.PI*4/length)+.06*Math.sin(z*Math.PI*12/length))}
function ground(side){const v=[],uv=[],bank=[],indices=[],nx=bands.length-1,nz=160;
 for(let j=0;j<=nz;j++){const z=j/nz*length;for(let i=0;i<=nx;i++){const d=bands[i],x=shore(z,side)+d,y=terrain(x,z,side);v.push(x,y,z);uv.push(x/32,z/32);bank.push(d);if(i<nx&&j<nz){const a=j*(nx+1)+i,b=a+nx+1;indices.push(a,b,a+1,a+1,b,b+1)}}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('bankDistance',new THREE.Float32BufferAttribute(bank,1));g.setIndex(indices);g.computeVertexNormals();return g;
}
export function terrainMaterial(a){
 const material=new THREE.MeshStandardMaterial({map:a.grass,normalMap:a.grassNormal,normalScale:new THREE.Vector2(.42,.42),roughnessMap:a.grassRough,roughness:.95,color:0x172a1b,side:THREE.DoubleSide,envMapIntensity:.25});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{shoreMap:{value:a.shore},shoreNormal:{value:a.shoreNormal},shoreRough:{value:a.shoreRough}});
  shader.vertexShader='attribute float bankDistance;varying float vBank;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBank=bankDistance;');
  shader.fragmentShader='uniform sampler2D shoreMap;uniform sampler2D shoreNormal;uniform sampler2D shoreRough;varying float vBank;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`float bankMix=1.0-smoothstep(0.08,.72,vBank);diffuseColor*=mix(texture2D(map,vMapUv),texture2D(shoreMap,vMapUv)*vec4(.16,.22,.16,1.),bankMix);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz','mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(shoreNormal,vNormalMapUv).xyz,bankMix)'));
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',THREE.ShaderChunk.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )','mix(texture2D(roughnessMap,vRoughnessMapUv),texture2D(shoreRough,vRoughnessMapUv),bankMix)'));
 };material.customProgramCacheKey=()=> 'photographic-shore-v1';return material;
}
export function impostorMaterial(atlas){const material=new THREE.MeshBasicMaterial({map:atlas,alphaTest:.48,side:THREE.DoubleSide,depthWrite:true,toneMapped:false,alphaToCoverage:true});
 material.onBeforeCompile=shader=>{shader.vertexShader='attribute vec2 atlasOffset;varying vec2 vAtlasOffset;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAtlasOffset=atlasOffset;');shader.fragmentShader='varying vec2 vAtlasOffset;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('texture2D( map, vMapUv )','texture2D( map, vMapUv * 0.5 + vAtlasOffset )');shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float rootShade=mix(.54,1.,smoothstep(.015,.24,vMapUv.y));
 float alphaEdgeShade=mix(.65,1.,smoothstep(.48,.95,diffuseColor.a));
 diffuseColor.rgb*=rootShade*alphaEdgeShade;`)};material.customProgramCacheKey=()=> 'photo-tree-atlas-P-edge';return material;
}
export function makeEnvironment(a,{vr=false}={}){
 if(!a?.trees?.length||!a?.rocks?.length)throw Error('Modelli fotografici non disponibili');
 const group=new THREE.Group();group.name='Paesaggio con risorse fotografiche';const sections=[],groundGeo=[ground(-1),ground(1)],groundMat=terrainMaterial(a);
 const dummy=new THREE.Object3D(),records=[];
 for(let tile=0;tile<3;tile++){
  const section=new THREE.Group();section.name='Riva '+tile;group.add(section);sections.push(section);
  for(const side of [-1,1]){const land=new THREE.Mesh(groundGeo[side<0?0:1],groundMat);land.scale.x=side;land.receiveShadow=true;section.add(land)}
  for(const [side,z] of [[-1,110],[1,430],[-1,980],[1,1370]]){const x=side*(shore(z,side)-6.2),mat=new THREE.MeshStandardMaterial({map:a.wood,color:0x9f7956,roughness:.9});
   const deck=new THREE.Mesh(new THREE.BoxGeometry(13,.22,2.2),mat);deck.position.set(x,.6,z);deck.receiveShadow=true;section.add(deck);
   for(const offset of [-5,0,5])for(const dz of [-.8,.8]){const post=new THREE.Mesh(new THREE.CylinderGeometry(.12,.15,1.7,6),mat);post.position.set(x+offset,.15,z+dz);section.add(post)}
  }
 }
 // Actual scanned/photographed branches and leaves nearby. Baked views of the SAME tree farther away.
 const treeCount=4800,nearLimit=6,nearRange=140,treeMeshes=a.trees.map(p=>{const m=new THREE.InstancedMesh(p.geometry,p.material,nearLimit);m.frustumCulled=false;group.add(m);return m});
 const cardsGeo=new THREE.PlaneGeometry(1,1);cardsGeo.translate(0,.45454545,0);const offsets=new THREE.InstancedBufferAttribute(new Float32Array(treeCount*2),2);cardsGeo.setAttribute('atlasOffset',offsets);const cards=new THREE.InstancedMesh(cardsGeo,impostorMaterial(a.atlas),treeCount);cards.frustumCulled=false;group.add(cards);
 for(let i=0;i<treeCount;i++){const side=i%2?-1:1,z=random(i*3+1)*length,d=.7+random(i*3+2)**2.6*170,x=side*(shore(z,side)+d),y=terrain(Math.abs(x),z,side),height=8+random(i*3+3)**1.3*24;records.push({x,y,z,height,yaw:random(i+18)*Math.PI*2,width:.62+random(i+8)*.52,index:i})}
 const rockCount=150,rockInstances=a.rocks.map(p=>{const m=new THREE.InstancedMesh(p.geometry,p.material,Math.ceil(rockCount/a.rocks.length));m.frustumCulled=false;group.add(m);return m});
 const rocks=Array.from({length:rockCount},(_,i)=>{const z=random(i*11+9)*length,side=i%2?-1:1,x=side*(shore(z,side)-.5+random(i*11+10)*3),size=.55+random(i*11+11)*1.6;return {x,y:terrain(Math.abs(x),z,side)-size*.09,z,size,yaw:random(i)*6,variant:i%a.rocks.length}});
 for(const r of records){const c=new THREE.Color().setRGB(.68+random(r.index+77)*.27,.76+random(r.index+81)*.22,.68+random(r.index+92)*.28);cards.setColorAt(r.index,c);}cards.instanceColor.needsUpdate=true;
 let lodTick=-1,nearIds=new Set();
 const wind={value:0};for(const m of treeMeshes){const mat=m.material;if(!/lea|foli/i.test(mat.name))continue;mat.onBeforeCompile=shader=>{shader.uniforms.photoWind=wind;shader.vertexShader='uniform float photoWind;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\ntransformed.x+=sin(photoWind*.85+position.y*5.0)*0.002*smoothstep(.25,1.0,position.y);`)};mat.customProgramCacheKey=()=> 'photo-leaf-wind-v1'}
 function update(distance,time=0){const offset=wrap(distance);sections.forEach((s,i)=>s.position.z=(i-1)*length-offset);wind.value=time;
  // Positions, billboard orientation and LOD are evaluated in metres, with no random per-frame spawn.
  const visible=records.map(r=>({...r,relative:wrap(r.z-distance+length/2)-length/2}));
  if(time-lodTick>.15||lodTick<0){lodTick=time;nearIds=new Set(visible.filter(r=>(vr||r.relative>0)&&(r.x*r.x+r.relative*r.relative)<nearRange*nearRange).sort((a,b)=>(a.x*a.x+a.relative*a.relative)-(b.x*b.x+b.relative*b.relative)).slice(0,nearLimit).map(r=>r.index))}
  let nearIndex=0;for(const r of visible){const near=nearIds.has(r.index);if(near){dummy.position.set(r.x,r.y,r.relative);dummy.rotation.set(0,r.yaw,0);dummy.scale.set(r.height*r.width,r.height,r.height*r.width);dummy.updateMatrix();for(const m of treeMeshes)m.setMatrixAt(nearIndex,dummy.matrix);nearIndex++}
   dummy.position.set(r.x,r.y,r.relative);const facing=Math.atan2(-r.x,-r.relative);dummy.rotation.set(0,facing,0);dummy.scale.set(near?0:r.height*r.width*1.1,r.height*1.1,1);dummy.updateMatrix();cards.setMatrixAt(r.index,dummy.matrix);
   const view=((Math.round((facing-r.yaw)/(Math.PI/2))%4)+4)%4;offsets.setXY(r.index,(view%2)*.5,(1-Math.floor(view/2))*.5);
  }
  for(const m of treeMeshes){m.count=nearIndex;m.instanceMatrix.needsUpdate=true}cards.instanceMatrix.needsUpdate=true;offsets.needsUpdate=true;
  const perVariant=new Array(a.rocks.length).fill(0);for(const r of rocks){dummy.position.set(r.x,r.y,wrap(r.z-distance+length/2)-length/2);dummy.rotation.set(0,r.yaw,0);dummy.scale.setScalar(r.size);dummy.updateMatrix();rockInstances[r.variant].setMatrixAt(perVariant[r.variant]++,dummy.matrix)}for(let i=0;i<rockInstances.length;i++){rockInstances[i].count=perVariant[i];rockInstances[i].instanceMatrix.needsUpdate=true}
 }
 update(0);return {group,update,sections,treeMeshes,cards};
}

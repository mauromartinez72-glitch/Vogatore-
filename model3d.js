import * as THREE from './vendor/three.module.js';
import {HULL,half,rim,oar,shaft,pivot,bladeCamber} from './lake-model.js';
import {makeSportMaterials} from './sport-materials.js';
import {makeSlidingSeat} from './sliding-seat.js';
const media=new URL('./media/',import.meta.url),Y=new THREE.Vector3(0,1,0);
function mesh(geo,mat,group){const m=new THREE.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;group.add(m);return m}
function box(size,pos,mat,group){
 const [w,h,l]=size,b=Math.min(.008,h*.19,w*.12,l*.12),shape=new THREE.Shape();
 shape.moveTo(-w/2+b,-l/2+b);shape.lineTo(w/2-b,-l/2+b);shape.lineTo(w/2-b,l/2-b);shape.lineTo(-w/2+b,l/2-b);shape.closePath();
 const g=new THREE.ExtrudeGeometry(shape,{depth:h-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:3,steps:1,curveSegments:1});g.rotateX(-Math.PI/2);g.translate(0,-h/2+b,0);
 // Grain runs along the long axis of each actual timber, not the world axes.
 const p=g.attributes.position,uv=g.attributes.uv;for(let k=0;k<p.count;k++){const x=p.getX(k),y=p.getY(k),z=p.getZ(k);const u=w>l?z/.42:x/.42,v=w>l?x/1.4:z/1.4;uv.setXY(k,u+.5,v+.5+y*.04)}
 g.computeVertexNormals();const m=mesh(g,mat,group);m.position.set(...pos);return m}

function grainTube(g,repeatLength,repeatAcross){const uv=g.attributes.uv;for(let i=0;i<uv.count;i++){const u=uv.getX(i),v=uv.getY(i);uv.setXY(i,v*repeatAcross,u*repeatLength);}return g;}
function geo(v,i,u){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(i);if(u)g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.computeVertexNormals();return g}
function surface(z0,z1,nz,na,fn){const v=[],u=[],i=[];for(let k=0;k<=nz;k++)for(let j=0;j<=na;j++){let z=z0+(z1-z0)*k/nz,a=j/na;v.push(...fn(z,a));u.push(a,z);if(k<nz&&j<na){let n=k*(na+1)+j;i.push(n,n+na+1,n+1,n+1,n+na+1,n+na+2)}}return geo(v,i,u)}
// Dense cap surfaces carry the cup through the interior, not just around the outline.
function makeBladeGeometry(shape){
 const outline=shape.getPoints(48),nx=48,ny=12,L=shaft.bladeLength,v=[],uv=[],normal=[],indices=[];
 function width(x){let w=0;for(let k=0;k<outline.length;k++){const a=outline[k],b=outline[(k+1)%outline.length];if(Math.abs(b.x-a.x)<1e-8)continue;if(x>=Math.min(a.x,b.x)-1e-8&&x<=Math.max(a.x,b.x)+1e-8){const t=(x-a.x)/(b.x-a.x);w=Math.max(w,Math.abs(a.y+(b.y-a.y)*t));}}return w;}
 function vertex(x,y,z,n){v.push(x,y,z);uv.push(y/.33+.5,x/1.4+.25);const m=Math.hypot(...n)||1;normal.push(...n.map(a=>a/m));}
 for(const face of [1,-1]){const offset=v.length/3;
  for(let i=0;i<=nx;i++){const x=L*i/nx,w=width(x),t=x/L;for(let j=0;j<=ny;j++){const y=w*(2*j/ny-1),cx=Math.PI/L*Math.cos(Math.PI*t)*(.009+.013*(y/.106)**2),cy=Math.sin(Math.PI*t)*.026*y/(.106*.106);vertex(x,y,face*.006+bladeCamber(x,y),[-cx*face,-cy*face,face]);if(i<nx&&j<ny){const k=offset+i*(ny+1)+j;const a=[k,k+ny+1,k+1,k+1,k+ny+1,k+ny+2];if(face<0){for(let q=0;q<a.length;q+=3)[a[q+1],a[q+2]]=[a[q+2],a[q+1]];}indices.push(...a);}}}
 }
 for(const side of [-1,1]){const offset=v.length/3;for(let i=0;i<=nx;i++){const x=L*i/nx,w=width(x),e=.0005,derivative=(width(Math.min(L,x+e))-width(Math.max(0,x-e)))/(Math.min(L,x+e)-Math.max(0,x-e));for(const face of [-1,1])vertex(x,side*w,face*.006+bladeCamber(x,side*w),[-side*derivative,side,0]);if(i<nx){const k=offset+i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}}}
 const offset=v.length/3,w=width(0);for(let j=0;j<=ny;j++){const y=w*(2*j/ny-1);vertex(0,y,-.006,[-1,0,0]);vertex(0,y,.006,[-1,0,0]);if(j<ny){const k=offset+j*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));g.setIndex(indices);
 // Contact samples come from vertices of both real cap surfaces, within the outline.
 g.userData.waterSamples=[];for(const face of [0,1])for(const fraction of [.25,.5,.75,.96])for(const across of [1,6,11]){
  const index=face*(nx+1)*(ny+1)+Math.round(nx*fraction)*(ny+1)+across;
  g.userData.waterSamples.push(new THREE.Vector3().fromBufferAttribute(g.attributes.position,index));
 }
 return g;
}

export async function makeBoat({textures=null}={}){
 const loader=textures?null:new THREE.TextureLoader();
 const loaded=textures||await Promise.all(['boat-larch-v5.jpg','wood-color.jpg'].map(n=>loader.loadAsync(new URL(n,media).href)));
 const color=loaded[0], woodColor=loaded[1]||loaded[0], normal=loaded[2]||null, rough=loaded[3]||null;
 for(const t of [color,woodColor,normal,rough])if(t){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;}
 color.colorSpace=THREE.SRGBColorSpace;woodColor.colorSpace=THREE.SRGBColorSpace;
 const wood=new THREE.MeshPhysicalMaterial({map:color,roughness:.33,clearcoat:.58,clearcoatRoughness:.22,color:0xf0f3f6,side:THREE.DoubleSide});
 if(normal)wood.normalMap=normal,wood.normalScale=new THREE.Vector2(.25,.25);else{wood.bumpMap=color;wood.bumpScale=.45;}if(rough)wood.roughnessMap=rough;
 const railMat=wood.clone();railMat.color.setHex(0x0f4f9c);railMat.roughness=.24;railMat.clearcoat=.74;
 const ribMat=wood.clone();ribMat.map=woodColor;if(!normal)ribMat.bumpMap=woodColor;ribMat.color.setHex(0xe3e7eb);ribMat.roughness=.36;
 const oarMat=new THREE.MeshPhysicalMaterial({color:0x20272d,roughness:.20,clearcoat:.76,clearcoatRoughness:.16,metalness:.03});
 const metal=new THREE.MeshPhysicalMaterial({color:0xa8b4bf,metalness:.88,roughness:.24});const group=new THREE.Group();group.name='Barca sportiva composita 4.5 x 1.4 m';
 const L=HULL.length;const outline=(z,a)=>[Math.cos(Math.PI*a)*half(z),rim(z)-HULL.depth*Math.sin(Math.PI*a),z];
 // Local contact occlusion at the shell/rib joints; stable under the boat motion.
 function hullContact(mat){mat.onBeforeCompile=sh=>{
  sh.vertexShader='varying vec3 vHullLocal;\n'+sh.vertexShader;
  sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHullLocal=position;');
  sh.fragmentShader='varying vec3 vHullLocal;\n'+sh.fragmentShader;
  sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float ribDist=abs(fract((vHullLocal.z-.38)/.235+.5)-.5)*.235;
   float ribAO=exp(-ribDist*ribDist/.00042)*step(.35,vHullLocal.z)*(1.-step(4.26,vHullLocal.z));
   float floorAO=1.-smoothstep(-.28,-.12,vHullLocal.y);
   float strake=abs(fract(acos(clamp(vHullLocal.x/max(.01,.70*pow(max(0.,sin(3.14159265*clamp(vHullLocal.z/4.5,0.,1.))),.56)),-1.,1.))/3.14159265*16.+.5)-.5);
   float seam=1.-smoothstep(.015,.055,strake);
   diffuseColor.rgb*=1.-.22*ribAO-.23*floorAO-.09*seam;`);
 };mat.customProgramCacheKey=()=> 'hull-rib-contact-v1';}
 // Thin longitudinal strakes with subtle independent tone and grain, rather than one orange surface.
 mesh(surface(0,L,120,64,(z,a)=>{const p=outline(z,a);p[0]*=1.018;p[1]-=.018;return p}),wood,group);
 for(let j=0;j<16;j++){const mat=wood.clone();const v=0.96+.04*(.5+.5*Math.sin(j*7.93));mat.color.multiplyScalar(v);const g=surface(0,L,100,4,(z,t)=>(()=>{const p=outline(z,(j+t)/16);p[0]*=.992;p[1]+=.008;return p})());const uv=g.attributes.uv;for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*.37+j*.173,uv.getY(k)*.85);mesh(g,mat,group);}

 // Separate longitudinal planks, curved ribs, continuous rounded rails.
 for(const side of [-1,1]){const pts=[];for(let i=0;i<=96;i++){let z=i/96*L;pts.push(new THREE.Vector3(side*half(z),rim(z),z))}mesh(grainTube(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),112,.035,16,false),3.2,.48),railMat,group)}
 for(let z=.38;z<4.25;z+=.235){const pts=[];for(let j=0;j<=28;j++){const a=Math.PI*j/28;pts.push(new THREE.Vector3(Math.cos(a)*Math.max(0,half(z)-.021),rim(z)-.665*Math.sin(a),z))}mesh(grainTube(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),32,.017,10,false),1.1,.26),ribMat,group)}
 // Recessed fasteners along the upper ribs, following the existing shell.
 const fastenerMat=new THREE.MeshStandardMaterial({color:0x514332,metalness:.7,roughness:.53});
 const fastener=new THREE.InstancedMesh(new THREE.SphereGeometry(.0055,8,5),fastenerMat,17*6);const d=new THREE.Object3D();let fi=0;
 for(let z=.38;z<4.25;z+=.235){for(const a of [.15,.29,.42,.58,.71,.85]){const ang=Math.PI*a;d.position.set(Math.cos(ang)*Math.max(0,half(z)-.021),rim(z)-.665*Math.sin(ang)+.014,z);d.scale.set(1,.7,1);d.updateMatrix();fastener.setMatrixAt(fi++,d.matrix)}}fastener.count=fi;fastener.instanceMatrix.needsUpdate=true;group.add(fastener);
 for(let n=-4;n<=4;n++){const x=n*.105,w=.103,z0=.40+Math.abs(n)*.22,z1=4.08-Math.abs(n)*.22;const mat=wood.clone();mat.color.setHex(0x323d48);const plank=box([w,.034,z1-z0],[x,-.205,(z0+z1)/2],mat,group);const puv=plank.geometry.attributes.uv;for(let u=0;u<puv.count;u++)puv.setXY(u,puv.getX(u)+n*.137,puv.getY(u)+n*.271)}
 // Flat thwarts with correct width at their own stations; small triangular foredeck.
 for(const z of [1.28,3.30]){const w=half(z)-.025;box([2*w,.048,.30],[0,rim(z)-.080,z],wood,group);for(const s of [-1,1])box([.065,.12,.22],[s*(w-.045),rim(z)-.165,z],ribMat,group)}
 mesh(surface(3.45,L,40,16,(z,a)=>[(2*a-1)*half(z),rim(z)-.035+.035*Math.sin(Math.PI*a),z]),wood,group);
 const blue=new THREE.MeshPhysicalMaterial({color:0x0757b9,roughness:.24,clearcoat:.8,side:THREE.DoubleSide});
 mesh(surface(3.45,L,40,4,(z,a)=>[(2*a-1)*half(z)*.18,rim(z)+.002,z]),blue,group);
 const seatMat=new THREE.MeshStandardMaterial({color:0x1c252e,roughness:.72});
 box([.42,.055,.32],[0,.10,1.75],seatMat,group);
 for(const x of [-.16,.16])box([.028,.025,1.0],[x,.065,2.05],metal,group);

 // Structural timber: longitudinal risers and tapered thwart knees, not floating benches.
 for(const side of [-1,1]){
  const pts=[];for(let i=0;i<=72;i++){const z=.48+i/72*3.55,a=side<0?.76:.24;const q=outline(z,a);q[0]*=.963;q[1]+=.024;pts.push(new THREE.Vector3(...q));}
  mesh(grainTube(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),80,.012,8,false),3,.24),railMat,group);
  for(const z of [1.28,3.30]){
   const w=half(z)-.045,y=rim(z)-.112;
   const knee=new THREE.Shape();knee.moveTo(0,0);knee.lineTo(-side*.23,0);knee.quadraticCurveTo(-side*.15,-.035,-side*.10,-.22);knee.closePath();
   const kg=new THREE.ExtrudeGeometry(knee,{depth:.028,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:2});
   const bracket=mesh(kg,ribMat,group);bracket.position.set(side*w,y,z-.014);
   // Small countersunk bronze screw heads on the upper face of each thwart.
   for(const dz of [-.095,.095]){const screw=mesh(new THREE.CylinderGeometry(.004,.004,.0015,10),fastenerMat,group);screw.position.set(side*(w-.065),rim(z)-.055,z+dz);}
  }
 }
 const gripMat=new THREE.MeshPhysicalMaterial({color:0x171a1d,roughness:.86,clearcoat:.08,metalness:0});
 const bladeMat=new THREE.MeshPhysicalMaterial({color:0xf4f7fa,roughness:.24,clearcoat:.82,clearcoatRoughness:.12,metalness:.02});
 const standard=group.children.slice();
 const sport=new THREE.Group();
 group.add(sport);
 sport.visible=false;
 const ivory=new THREE.MeshPhysicalMaterial({
  color:0xd9d3c3,roughness:.27,clearcoat:.70,clearcoatRoughness:.2,side:THREE.DoubleSide
 });
 const varnished=wood.clone();varnished.color.setHex(0xaa8a77);
 varnished.roughness=.38;varnished.clearcoat=.57;varnished.clearcoatRoughness=.28;
 mesh(surface(0,L,120,56,(z,a)=>outline(z,a)),ivory,sport);
 mesh(surface(.25,L,115,22,(z,a)=>{
  const x=(2*a-1)*half(z);
  const waist=1-.29*Math.exp(-Math.pow((z-1.42)/.73,2));
  return [x*waist,rim(z)-.018+.042*Math.sin(Math.PI*a),z];
 }),varnished,sport);
 for(const side of [-1,1]){
  const pts=[];
  for(let i=0;i<=80;i++){const z=i/80*L;pts.push(new THREE.Vector3(side*half(z),rim(z)+.014,z));}
  mesh(grainTube(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),90,.019,10,false),2.6,.62),varnished,sport);
  const hub=new THREE.Vector3(...pivot(side));
  for(const z of [hub.z-.66,hub.z+.29]){
   const anchor=new THREE.Vector3(side*half(z)*.66,rim(z)+.01,z);
   const v=hub.clone().sub(anchor);
   const strut=mesh(new THREE.CylinderGeometry(.021,.017,v.length(),14),metal,sport);
   strut.position.copy(anchor).addScaledVector(v,.5);
   strut.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
  }
 }
 for(const x of [-.137,.137])box([.025,.018,1.08],[x,.454,1.52],metal,sport);
 const mouldedSeat=new THREE.MeshPhysicalMaterial({color:0x15191c,roughness:.52,clearcoat:.33});
 const seatOutline=new THREE.Shape();
 seatOutline.moveTo(-.145,-.143);
 seatOutline.lineTo(.145,-.143);seatOutline.quadraticCurveTo(.193,-.143,.193,-.103);
 seatOutline.lineTo(.186,.093);seatOutline.quadraticCurveTo(.184,.143,.134,.143);
 seatOutline.lineTo(-.134,.143);seatOutline.quadraticCurveTo(-.184,.143,-.186,.093);
 seatOutline.lineTo(-.193,-.103);seatOutline.quadraticCurveTo(-.193,-.143,-.145,-.143);
 const cushion=new THREE.ExtrudeGeometry(seatOutline,{
  depth:.042,bevelEnabled:true,bevelThickness:.014,bevelSize:.014,bevelSegments:3,curveSegments:10
 });
 cushion.rotateX(-Math.PI/2);
 cushion.dispose();
 // Real sliding seat: sculpted pan on an aluminium carriage with nylon wheels on the rails.
 sport.add(makeSlidingSeat({seatMat:mouldedSeat,metalMat:metal,railX:.137,railTop:.463,z:1.37,railZ:[.98,2.06]}));
 box([.19,.027,.29],[0,.475,2.52],mouldedSeat,sport);
 const oars=[];
 for(const side of [-1,1]){const q=new THREE.Vector3(...pivot(side));const base=mesh(new THREE.CylinderGeometry(.027,.034,.085,12),metal,group);base.position.set(q.x,q.y-.05,q.z);const lock=mesh(new THREE.TorusGeometry(.054,.010,8,24,Math.PI*1.7),metal,group);lock.position.copy(q);lock.rotation.y=Math.PI/2;lock.rotation.z=.24*side;
 const len=shaft.bladeRoot+shaft.inboard;const loom=mesh(new THREE.CylinderGeometry(.019,.026,len,16),oarMat,group);const handle=mesh(new THREE.CylinderGeometry(.026,.027,.16,16),gripMat,group);const collar=mesh(new THREE.CylinderGeometry(.032,.032,.09,16),metal,group);
 // Closed, flattened blade with thickness and rounded end; X is its long axis.
 const shape=new THREE.Shape();shape.moveTo(0,-.034);shape.bezierCurveTo(.12,-.05,.20,-.104,.38,-.106);shape.quadraticCurveTo(.49,-.105,.49,0);shape.quadraticCurveTo(.49,.105,.38,.106);shape.bezierCurveTo(.20,.104,.12,.05,0,.034);shape.closePath();const g=makeBladeGeometry(shape);const blade=mesh(g,bladeMat.clone(),group);oars.push({side,q,loom,handle,collar,blade,samplePoints:g.userData.waterSamples,wetness:0});}

 // Each timber retains its photographic albedo. Subtle pore/varnish variation is
 // evaluated in local UVs, with world-space dampness at the actual waterline.
 const timberMats=new Set();group.traverse(m=>{if(m.isMesh&&m.material?.map)timberMats.add(m.material)});
 for(const mat of timberMats){const before=mat.onBeforeCompile;
  mat.onBeforeCompile=function(shader,...args){before.call(this,shader,...args);
   shader.vertexShader='varying vec3 timberWorld;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntimberWorld=(modelMatrix*vec4(position,1.)).xyz;');
   shader.fragmentShader='varying vec3 timberWorld;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float longGrain=sin(vMapUv.y*17.0+sin(vMapUv.x*14.0)*.35);
    float endVariation=.96+.04*longGrain;
    float dampTimber=1.-smoothstep(-.018,.10,timberWorld.y);
    diffuseColor.rgb*=endVariation*(1.-.13*dampTimber);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float timberGrain=dot(texture2D(map,vMapUv).rgb,vec3(.2126,.7152,.0722));roughnessFactor=clamp(roughnessFactor+.025*(.5-timberGrain)-.13*dampTimber,.25,.92);`);
  };const key=mat.customProgramCacheKey.bind(mat);const previousKey=key();mat.customProgramCacheKey=()=>previousKey+'-timber-varnish-N';
 }
 // Sport scull: dedicated physically based materials (mahogany veneer deck,
 // gelcoat hull, haircell polymer seat, brushed aluminium riggers).
 if(color.image&&typeof document!=='undefined'){try{
  const sm=makeSportMaterials(color.image);
  sport.traverse(n=>{if(!n.isMesh)return;
   if(n.material===ivory)n.material=sm.hull;
   else if(n.material===varnished)n.material=n.geometry.type==='TubeGeometry'?sm.gunwale:sm.deck;
   else if(n.material===metal)n.material=sm.alu;
   else if(n.material===mouldedSeat)n.material=sm.seat;});
 }catch(e){console.warn('Materiali barca sportiva:',e);}}
 const X=new THREE.Vector3(),V=new THREE.Vector3(),Z=new THREE.Vector3(),matrix=new THREE.Matrix4();
 return {group,oars,setSport(active){for(const part of standard)part.visible=!active;sport.visible=active;},update(p,dt=1/60){const centers=[];for(const o of oars){const d=oar(o.side,p);o.wetness=Math.max(Math.max(0,Math.min(1,-d.center[1]*8)),o.wetness*Math.exp(-Math.max(0,dt)*.35));o.blade.material.clearcoat=.46+.38*o.wetness;o.blade.material.clearcoatRoughness=.20-.10*o.wetness;o.blade.material.roughness=.24-.08*o.wetness;o.blade.material.color.setHex(0xf4f7fa).multiplyScalar(1-.05*o.wetness);X.set(...d.axis);o.loom.position.copy(o.q).addScaledVector(X,(shaft.bladeRoot-shaft.inboard)/2);o.loom.quaternion.setFromUnitVectors(Y,X);o.handle.position.copy(o.q).addScaledVector(X,-shaft.inboard+.075);o.handle.quaternion.copy(o.loom.quaternion);o.collar.position.copy(o.q);o.collar.quaternion.copy(o.loom.quaternion);V.set(0,1,0).addScaledVector(X,-X.y).normalize();Z.crossVectors(X,V).normalize();V.multiplyScalar(Math.cos(p.feather)).addScaledVector(Z,Math.sin(p.feather));Z.crossVectors(X,V).normalize();matrix.makeBasis(X,V,Z);o.blade.quaternion.setFromRotationMatrix(matrix);o.blade.position.set(...d.tip);centers.push(new THREE.Vector3(...d.center));}return centers;}};
}

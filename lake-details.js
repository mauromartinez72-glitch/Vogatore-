import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
const {length,shore,wrap}=globalThis.VogataWorld,route=()=>0,heading=()=>0,Y=new THREE.Vector3(0,1,0);
function part(g,m,parent,p=[0,0,0]){const n=new THREE.Mesh(g,m);n.position.set(...p);n.castShadow=n.receiveShadow=true;parent.add(n);return n}
function pole(a,b,r,mat,parent,r2=r){const v=new THREE.Vector3(...a),d=new THREE.Vector3(...b).sub(v),n=part(new THREE.CylinderGeometry(r2,r,d.length(),12),mat,parent);n.position.copy(v.addScaledVector(d,.5));n.quaternion.setFromUnitVectors(Y,d.normalize());return n}
function compact(group){group.updateMatrixWorld(true);const buckets=new Map();group.traverse(m=>{if(!m.isMesh)return;const g=m.geometry.clone().applyMatrix4(m.matrixWorld);if(!buckets.has(m.material))buckets.set(m.material,[]);buckets.get(m.material).push(g)});group.clear();for(const [mat,list] of buckets){const g=mergeGeometries(list,false);if(g)part(g,mat,group);for(const x of list)x.dispose()}return group}
export function makeLakeDetails({wood,bark},terrain,{vr=false}={}){
 const group=new THREE.Group();group.name='Riferimenti reali sulle rive e sul lago';const records=[];
 const timber=new THREE.MeshStandardMaterial({map:wood,color:0xc8b89b,roughness:.78,side:THREE.DoubleSide}),dark=timber.clone();dark.color.set(0x56453c);
 const barkMat=new THREE.MeshStandardMaterial({map:bark,bumpMap:bark,bumpScale:.013,color:0xa9a18f,roughness:.98});
 const metal=new THREE.MeshStandardMaterial({color:0x77796f,metalness:.8,roughness:.46}),rubber=new THREE.MeshStandardMaterial({color:0x262c29,roughness:.88});
 const white=new THREE.MeshPhysicalMaterial({color:0xcfcab5,roughness:.48,clearcoat:.22}),red=new THREE.MeshStandardMaterial({color:0xeb4728,roughness:.36}),ropeMat=new THREE.MeshStandardMaterial({color:0x827359,roughness:1});
 function log(size=3.2){const g=new THREE.Group();pole([-size/2,0,0],[size/2,.10,0],.18,barkMat,g,.13);for(let i=0;i<3;i++){const x=-size*.30+i*size*.27;pole([x,.04,0],[x+.35,.24+i*.05,(i%2?1:-1)*(.42+i*.13)],.065,barkMat,g,.018)}
  for(const side of [-1,1]){const cap=part(new THREE.CircleGeometry(side<0?.18:.13,16),timber,g,[side*size/2,side<0?0:.10,0]);cap.rotation.y=side*Math.PI/2}
  return compact(g);
 }
 function buoy(){const g=new THREE.Group();const points=[[.0,-.15],[.18,-.10],[.23,.02],[.22,.20],[.14,.36],[.09,.42],[0,.42]].map(p=>new THREE.Vector2(...p));part(new THREE.LatheGeometry(points,24),red,g);
  part(new THREE.CylinderGeometry(.217,.227,.065,24),white,g,[0,.15,0]);const eye=part(new THREE.TorusGeometry(.047,.008,7,16),metal,g,[0,.445,0]);eye.rotation.y=.3;return compact(g);
 }
 function dinghy(){const g=new THREE.Group(),v=[],uv=[],ix=[],n=34,m=14,L=4.0;for(let i=0;i<=n;i++){const z=i/n*L,w=.69*Math.pow(Math.max(0,Math.sin(Math.PI*(z+.60)/(L+.60))),.48);for(let j=0;j<=m;j++){const a=j/m*Math.PI;v.push(Math.cos(a)*w,.32-Math.sin(a)*.60,z-L/2);uv.push(j/m,z/1.3);if(i<n&&j<m){const k=i*(m+1)+j;ix.push(k,k+m+1,k+1,k+1,k+m+1,k+m+2)}}}
  const hull=new THREE.BufferGeometry();hull.setAttribute('position',new THREE.Float32BufferAttribute(v,3));hull.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));hull.setIndex(ix);hull.computeVertexNormals();part(hull,timber,g);
  for(const side of [-1,1]){const pts=[];for(let i=0;i<=34;i++){const z=i/34*L,w=.69*Math.pow(Math.max(0,Math.sin(Math.PI*(z+.60)/(L+.60))),.48);pts.push(new THREE.Vector3(side*w,.34,z-L/2))}part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),36,.030,7,false),dark,g)}
  for(let z=-1.6;z<1.7;z+=.33){const w=Math.max(.02,.69*Math.pow(Math.max(0,Math.sin(Math.PI*(z+2+.60)/(4+.60))),.48)-.018),pts=[];
   for(let j=0;j<=16;j++){const a=j/16*Math.PI;pts.push(new THREE.Vector3(Math.cos(a)*w,.30-Math.sin(a)*.55,z));}
   part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),18,.013,6,false),dark,g);
  }
  for(const z of [-.8,.65])part(new THREE.BoxGeometry(1.08,.06,.28),timber,g,[0,.20,z]);part(new THREE.BoxGeometry(.72,.035,2.4),dark,g,[0,.06,-.2]);
  const linerV=[],linerUV=[],linerI=[];for(let i=0;i<=24;i++){const z=i/24*L,w=Math.max(.005,.69*Math.pow(Math.max(0,Math.sin(Math.PI*(z+.60)/(L+.60))),.48)-.035);linerV.push(-w,.035,z-L/2,w,.035,z-L/2);linerUV.push(0,z/1.3,1,z/1.3);if(i<24){const k=i*2;linerI.push(k,k+2,k+1,k+1,k+2,k+3)}}const liner=new THREE.BufferGeometry();liner.setAttribute('position',new THREE.Float32BufferAttribute(linerV,3));liner.setAttribute('uv',new THREE.Float32BufferAttribute(linerUV,2));liner.setIndex(linerI);liner.computeVertexNormals();part(liner,dark,g);
  const sw=.69*Math.pow(Math.sin(Math.PI*.60/(L+.60)),.48),sv=[0,.32,-L/2],su=[.5,1],si=[];for(let j=0;j<=16;j++){const t=j/16*Math.PI;sv.push(Math.cos(t)*sw,.32-Math.sin(t)*.6,-L/2);su.push(.5+Math.cos(t)*.5,1-Math.sin(t));if(j<16)si.push(0,j+1,j+2)}const stern=new THREE.BufferGeometry();stern.setAttribute('position',new THREE.Float32BufferAttribute(sv,3));stern.setAttribute('uv',new THREE.Float32BufferAttribute(su,2));stern.setIndex(si);stern.computeVertexNormals();part(stern,timber,g);pole([-sw,.34,-L/2],[sw,.34,-L/2],.027,dark,g);
  // Coiled mooring line, fender and an anchored buoy beside the bow.
  const coil=part(new THREE.TorusGeometry(.14,.012,6,24),ropeMat,g,[0,.25,.65]);coil.rotation.x=-Math.PI/2;
  part(new THREE.SphereGeometry(.11,10,7),rubber,g,[.73,.07,-.5]);
  const tether=new THREE.CatmullRomCurve3([new THREE.Vector3(0,.34,1.9),new THREE.Vector3(.6,.15,2.7),new THREE.Vector3(1.2,.12,3.4)]);part(new THREE.TubeGeometry(tether,20,.009,5,false),ropeMat,g);
  const b=buoy();b.position.set(1.2,0,3.4);g.add(b);return compact(g);
 }
 function jetty(side){const g=new THREE.Group();for(let i=0;i<80;i++){const geo=new THREE.BoxGeometry(.23,.13,2.6),uv=geo.attributes.uv;for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)+i*.173,uv.getY(j)+i*.317);part(geo,timber,g,[side*(i*.24-9.48),.43,0])}for(const z of [-.95,.95])part(new THREE.BoxGeometry(19.4,.23,.14),dark,g,[0,.25,z]);
  for(const x of [-9,-6,-3,0,3,6,9])for(const z of [-1.1,1.1])pole([x,-.75,z],[x,.68,z],.10,dark,g,.085);
  for(const x of [-8,8]){part(new THREE.CylinderGeometry(.05,.055,.15,12),metal,g,[x,.58,0]);pole([x-.14,.65,0],[x+.14,.65,0],.025,metal,g)}return compact(g);
 }
 function pontoon(){const g=new THREE.Group();for(let i=0;i<22;i++){const geo=new THREE.BoxGeometry(.19,.075,2.0),uv=geo.attributes.uv;for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)+i*.193,uv.getY(j)+i*.071);part(geo,timber,g,[(i-10.5)*.20,.25,0]);}
  for(const z of [-.7,.7]){part(new THREE.BoxGeometry(4.25,.22,.26),dark,g,[0,.09,z]);for(const x of [-1.55,1.55])part(new THREE.BoxGeometry(.7,.35,.60),rubber,g,[x,-.14,z]);}
  for(const x of [-1.85,1.85]){part(new THREE.CylinderGeometry(.035,.045,.10,12),metal,g,[x,.34,0]);pole([x-.12,.40,0],[x+.12,.40,0],.018,metal,g);}
  for(const z of [-.92,.92]){const rope=new THREE.CatmullRomCurve3([new THREE.Vector3(-1.85,.30,z),new THREE.Vector3(-2.4,-.03,z-.3),new THREE.Vector3(-2.5,-.9,z-.65)]);part(new THREE.TubeGeometry(rope,12,.011,5,false),ropeMat,g);}
  return compact(g);
 }
 function add(type,x,z,y=0,yaw=0){const n=type==='log'?log():type==='buoy'?buoy():type==='boat'?dinghy():type==='pontoon'?pontoon():jetty(x<0?-1:1);n.name=type;group.add(n);records.push({type,node:n,x:x+route(z),z,y,yaw,float:type==='buoy'||type==='boat'||type==='pontoon'||type==='log'&&Math.abs(x)<30});return n}
 add('buoy',7.5,17);add('log',-7.8,19,.01,-.4);add('boat',-17,38,0,.42);add('buoy',11,78);add('boat',23,146,0,-.35);
 add('pontoon',-15,29,0,.12);add('boat',-11.8,29.6,0,.18);
 for(let i=0;i<11;i++){const z=90+i*137,side=i%2?-1:1,x=side*(shore(z,side)+2.0);add('log',x,z,terrain(Math.abs(x),z,side)*.65+.14,i*.73)}
 for(const [side,z] of [[-1,300],[1,430],[-1,980],[1,1370]]){const x=side*(shore(z,side)-8);add('jetty',x,z,0);add('boat',x-side*5,z+4,0,Math.PI*.15)}
 for(let i=0;i<7;i++)add('buoy',(i%2?-1:1)*(9+i*1.2),240+i*176);
 const buoyPrototype=buoy();for(let i=0;i<160;i++){const z=12+i*20;for(const side of [-1,1]){const node=buoyPrototype.clone();if(!vr)group.add(node);records.push({type:"buoy",node,x:side*(6.5+(i%4)*.45),z:z+(side>0?1.5:0),y:0,yaw:0,float:true});}}
 // VR: all course buoys in one instanced draw per part instead of hundreds of meshes.
 const buoyParts=[];if(vr){buoyPrototype.updateMatrixWorld(true);buoyPrototype.traverse(n=>{if(!n.isMesh)return;const m=new THREE.InstancedMesh(n.geometry,n.material,320);m.count=0;m.frustumCulled=false;m.castShadow=n.castShadow;m.receiveShadow=n.receiveShadow;m.name='buoy';group.add(m);buoyParts.push({mesh:m,local:n.matrixWorld.clone()})});}
 const buoyMatrix=new THREE.Matrix4();
 function gate(label,color){const g=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color,roughness:.55});for(const x of [-5,5]){part(new THREE.CylinderGeometry(.22,.3,3.1,16),mat,g,[x,1.55,0]);part(new THREE.CylinderGeometry(.7,.7,.38,20),white,g,[x,.12,0]);}let tex=null;if(typeof document!=="undefined"){const canvas=document.createElement("canvas");canvas.width=512;canvas.height=96;const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,512,96);ctx.fillStyle="#142b35";ctx.font="bold 65px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(label,256,48);tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;}part(new THREE.PlaneGeometry(10.4,1.7),new THREE.MeshBasicMaterial({map:tex,color:0xffffff,side:THREE.DoubleSide}),g,[0,3.2,0]);g.rotation.y=Math.PI;group.add(g);return g;}
 const startGate=gate("START",0x135ab0),finishGate=gate("FINISH",0xd63b2e);let courseOrigin=null;
 function update(distance,time=0,running=false,course=null,speed=0){if(!course?.active)courseOrigin=null;else if(courseOrigin===null)courseOrigin=distance;startGate.position.z=course?.active?12-(distance-courseOrigin):12;startGate.visible=!!course?.selected&&startGate.position.z>-12;finishGate.visible=!!course?.active&&course.remaining<120;finishGate.position.z=course?.done?0:Math.max(0,(course?.remaining||0)*Math.max(.5,speed));group.position.x=-route(distance);group.rotation.y=-heading(distance);for(const r of records){const z=wrap(r.z-distance+length/2)-length/2;r.node.visible=Math.abs(z)<(vr&&r.type!=='jetty'&&r.type!=='pontoon'&&r.type!=='buoy'?170:420);if(vr&&r.type==='buoy'&&!r.node.visible)continue;r.node.position.set(r.x,r.y+(r.float?Math.sin(time*1.05+r.z)*.018:0),z);r.node.rotation.set(r.float?Math.sin(time*.71+r.z)*.008:0,r.yaw+(r.type==='boat'?Math.sin(time*.35+r.z)*.012:0),r.float?Math.sin(time*.6+r.z)*.009:0)}
  if(buoyParts.length){let k=0;for(const r of records){if(r.type!=='buoy'||!r.node.visible)continue;r.node.updateMatrix();for(const b of buoyParts)b.mesh.setMatrixAt(k,buoyMatrix.multiplyMatrices(r.node.matrix,b.local));k++}for(const b of buoyParts){b.mesh.count=k;b.mesh.instanceMatrix.needsUpdate=true}}}
 update(0);return {group,records,update,dispose(){const materials=new Set();group.traverse(n=>{if(n.isMesh){n.geometry.dispose();materials.add(n.material)}});for(const m of materials)m.dispose();group.clear()}};
}

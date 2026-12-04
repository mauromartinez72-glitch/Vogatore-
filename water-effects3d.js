import * as THREE from './vendor/three.module.js';
// Short-lived water sheets follow the real lower edge of the blade.
// This is an alpha-textured membrane and an attenuated underwater overlay, not a fluid solver.
export function makeWaterEffects(scene,boat,{filmTexture}={}){
 const sheets=[],ghosts=[],states=boat.oars.map(()=>({wet:false,age:10,mode:'none',anchors:[],previous:null,speed:0}));
 const tmp=new THREE.Vector3(),anchorTmp=new THREE.Vector3(),tipTmp=new THREE.Vector3(),pointTmp=new THREE.Vector3();
 for(const o of boat.oars){
  const mat=new THREE.MeshBasicMaterial({map:filmTexture,color:0xc5d8d6,transparent:true,opacity:0,alphaTest:.012,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  mat.onBeforeCompile=s=>{s.vertexShader='varying vec3 filmEye;varying vec3 filmNormal;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfilmEye=-(modelViewMatrix*vec4(position,1.)).xyz;filmNormal=normalize(normalMatrix*normal);');s.fragmentShader='varying vec3 filmEye;varying vec3 filmNormal;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float rim=pow(1.-abs(dot(normalize(filmNormal),normalize(filmEye))),2.);
   diffuseColor.a*=.50+.50*rim;`);};mat.customProgramCacheKey=()=> 'blade-water-membrane-Q';
  const sheet=new THREE.Mesh(new THREE.PlaneGeometry(1,1,30,8),mat);sheet.name='Velo aderente al bordo della pala';sheet.visible=false;sheet.frustumCulled=false;sheet.renderOrder=3;scene.add(sheet);sheets.push(sheet);
  const ghostMat=new THREE.ShaderMaterial({uniforms:{wood:{value:o.blade.material.map},woodTint:{value:o.blade.material.color.clone()},clock:{value:0}},transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,
   vertexShader:`varying vec3 submergedWorld;varying vec2 woodUV;void main(){woodUV=uv;vec4 w=modelMatrix*vec4(position,1.);submergedWorld=w.xyz;w.y/=1.333;gl_Position=projectionMatrix*viewMatrix*w;}`,
   fragmentShader:`uniform sampler2D wood;uniform vec3 woodTint;uniform float clock;varying vec3 submergedWorld;varying vec2 woodUV;void main(){
    if(submergedWorld.y>=0. || cameraPosition.y<0.)discard;
    float depth=-submergedWorld.y;float facing=clamp(normalize(cameraPosition-submergedWorld).y,.02,1.);
    vec2 wobble=vec2(sin(submergedWorld.z*13.+clock*3.),cos(submergedWorld.x*11.-clock*2.))*.002*depth;
    vec3 grain=texture2D(wood,woodUV+wobble).rgb*woodTint;
    vec3 tint=mix(grain*.80,vec3(.007,.105,.101),.38);
    float alpha=.60*exp(-depth*5.0)*sqrt(facing);
    gl_FragColor=vec4(tint,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  const ghost=new THREE.Mesh(o.blade.geometry,ghostMat);ghost.name='Pala immersa, visibilità attenuata';ghost.matrixAutoUpdate=false;ghost.frustumCulled=false;ghost.renderOrder=1;scene.add(ghost);ghosts.push(ghost);
 }
 function lowerEdge(o){const edge=[];for(let station=0;station<4;station++){const low=new THREE.Vector3(0,Infinity,0);for(const face of [0,1])for(let across=0;across<3;across++){tmp.copy(o.samplePoints[face*12+station*3+across]).applyMatrix4(o.blade.matrixWorld);if(tmp.y<low.y)low.copy(tmp);}edge.push(low);}return edge;}
 function update({dt,time,advance,blades,active}){
  dt=Math.max(.0001,dt||0);
  boat.oars.forEach((o,i)=>{
   const s=states[i],b=blades[i],film=sheets[i],edge=lowerEdge(o),ghost=ghosts[i];
   ghost.matrix.copy(o.blade.matrixWorld);ghost.matrixWorldNeedsUpdate=true;ghost.material.uniforms.clock.value=time;ghost.material.uniforms.woodTint.value.copy(o.blade.material.color);
   if(!active){s.wet=false;s.mode='none';s.age=10;s.previous={x:b.cx,z:b.cz};film.visible=false;return;}
   for(const a of s.anchors)a.z-=advance;
   const wet=s.wet?b.wet>.02:b.wet>=.12;
   if(s.previous)s.speed=Math.min(3,Math.hypot((b.cx-s.previous.x)/dt,(b.cz-s.previous.z+advance)/dt));
   if(active&&wet!==s.wet){s.mode=wet?'entry':'exit';s.age=0;s.anchors=edge.map(p=>new THREE.Vector3(p.x,.004,p.z));}
   s.age+=dt;s.previous={x:b.cx,z:b.cz};s.wet=active&&wet;
   const life=s.mode==='entry'?.22:.34;film.visible=active&&s.age<life&&s.anchors.length===4;
   if(!film.visible)return;
   const uTime=Math.min(1,s.age/life),envelope=Math.sin(Math.PI*uTime),positions=film.geometry.attributes.position,uv=film.geometry.attributes.uv;
   for(let k=0;k<positions.count;k++){
    const u=uv.getX(k),f=uv.getY(k),index=Math.min(2,Math.floor(u*3)),blend=Math.min(1,u*3-index);
    const anchor=anchorTmp.lerpVectors(s.anchors[index],s.anchors[index+1],blend),tip=tipTmp.lerpVectors(edge[index],edge[index+1],blend);
    if(s.mode==='entry'){tip.y=.004+Math.min(.14,.035+s.speed*.035)*envelope;tip.x=anchor.x;tip.z=anchor.z-.035*envelope;}
    else tip.y=Math.max(.004,tip.y);
    const p=pointTmp.lerpVectors(anchor,tip,f),curl=Math.sin(f*Math.PI)*.035*envelope;
    p.z-=curl;p.y+=Math.sin(u*17.+time*28.)*.006*Math.sin(f*Math.PI)*envelope;
    positions.setXYZ(k,p.x,Math.max(.003,p.y),p.z);
   }
   positions.needsUpdate=true;film.geometry.computeVertexNormals();film.material.opacity=(s.mode==='entry'?.26:.42)*envelope;
  });
 }
 return {sheets,ghosts,states,update,dispose(){for(const m of sheets){scene.remove(m);m.geometry.dispose();m.material.dispose();}for(const m of ghosts){scene.remove(m);m.material.dispose();}}};
}

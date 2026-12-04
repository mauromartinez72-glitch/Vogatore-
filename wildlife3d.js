import * as THREE from './vendor/three.module.js';
import {eagleFrames} from './wildlife-layout.js';
const route=()=>0;
export function makeWildlife({trout,eagle},scene,{surfaceHeight=()=>0,impact=()=>{},seed=1731,preview=false}={}){
 let rng=seed>>>0;const random=()=>{rng=(1664525*rng+1013904223)>>>0;return rng/4294967296};
 const fishMat=new THREE.MeshBasicMaterial({map:trout,alphaTest:.30,alphaToCoverage:true,side:THREE.DoubleSide,color:0xe5f0ed,toneMapped:false});const fishClock={value:0};
 fishMat.onBeforeCompile=shader=>{shader.uniforms.fishClock=fishClock;shader.vertexShader='uniform float fishClock;varying vec3 animalWorld;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\ntransformed.y+=sin(fishClock*24.+uv.x*6.)*.075*pow(uv.x,3.);animalWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);shader.fragmentShader='varying vec3 animalWorld;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>','#include <alphatest_fragment>\nif(animalWorld.y<0.)discard;')};fishMat.customProgramCacheKey=()=> 'leaping-trout-v7';
 const fish=new THREE.Mesh(new THREE.PlaneGeometry(1,1,12,3),fishMat);fish.name='Trota occasionale';fish.visible=false;scene.add(fish);
 const eagleTex=eagle.clone();eagleTex.needsUpdate=true;const eagleMat=new THREE.MeshBasicMaterial({map:eagleTex,alphaTest:.30,alphaToCoverage:true,side:THREE.DoubleSide,color:0xe6e6e2,toneMapped:false,fog:false});
 const bird=new THREE.Mesh(new THREE.PlaneGeometry(1,1),eagleMat);bird.name='Aquila in volo';bird.visible=false;scene.add(bird);
 const state={nextFish:preview?1.20:35+random()*30,nextEagle:preview?0:45+random()*55,fish:null,eagle:null,jumps:0,flights:0};
 function update(time,distance,camera){const cameraRight=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
  if(!state.fish&&time>=state.nextFish){const side=random()<.5?-1:1,height=.45+random()*.35,duration=Math.sqrt(8*height/9.81);state.fish={start:time,duration,height,x:route(distance)+side*(2.7+random()*.6),z:distance+5.5+random()*1.5,direction:random()<.5?-1:1,size:.33+random()*.09};state.jumps++;impact(new THREE.Vector3(state.fish.x-route(distance),0,state.fish.z-distance),new THREE.Vector3(0,2,0),.20)}
  if(state.fish){const f=state.fish,u=(time-f.start)/f.duration;
   if(u>=1){impact(new THREE.Vector3(f.x-route(distance)+f.direction*.6,0,f.z-distance+.35),new THREE.Vector3(0,-3,0),.36);state.fish=null;state.nextFish=time+50+random()*65;fish.visible=false}
   else{const x=f.x-route(distance)+f.direction*.6*u,z=f.z-distance+.35*u,y=surfaceHeight(x,z,time)+4*f.height*u*(1-u);fish.position.set(x,y,z);fish.quaternion.copy(camera.quaternion);const vertical=4*f.height*(1-2*u)/f.duration,angle=Math.atan2(vertical,.8),screenSign=Math.sign(f.direction*cameraRight.x)||1;fish.rotateZ(screenSign*angle);fish.scale.set(-screenSign*f.size,f.size/3,1);fish.visible=true;fishClock.value=time}
  }
  if(!state.eagle&&time>=state.nextEagle){const depth=preview?120:150+random()*70;state.eagle={start:preview?time-1.8:time,duration:preview?10:20+random()*8,direction:random()<.5?-1:1,x:route(distance),z:distance+depth,span:depth*1.55,height:preview?49:62+random()*14};state.flights++}
  if(state.eagle){const e=state.eagle,u=(time-e.start)/e.duration;
   if(u>=1){state.eagle=null;state.nextEagle=time+100+random()*120;bird.visible=false}
   else{bird.position.set(e.x-route(distance)+e.direction*(-e.span+2*e.span*u),e.height+5*Math.sin(u*Math.PI),e.z-distance+8*Math.sin(u*Math.PI*2));bird.quaternion.copy(camera.quaternion);bird.rotateZ(Math.sin(u*Math.PI*2)*.10);const framePhase=(time-e.start)%5;let frame=0;if(framePhase<1.3){const cycle=[0,1,2,1,0];frame=cycle[Math.floor(framePhase/1.3*cycle.length)]}const layout=eagleFrames[frame];eagleTex.offset.set(layout.uv[0],layout.uv[1]);eagleTex.repeat.set(layout.uv[2],layout.uv[3]);bird.scale.set(-(Math.sign(e.direction*cameraRight.x)||1)*2.2,2.2/layout.aspect,1);bird.visible=true}
  }
  return {fishVisible:fish.visible,eagleVisible:bird.visible};
 }
 return {fish,bird,state,update,dispose(){scene.remove(fish,bird);fish.geometry.dispose();bird.geometry.dispose();fishMat.dispose();eagleMat.dispose();eagleTex.dispose()}};
}

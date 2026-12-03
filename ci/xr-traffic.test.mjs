import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from '../../dist/app/vendor/GLTFLoader.js';
import * as THREE from '../../dist/app/vendor/three.module.js';
import {makeRiverLife} from '../../dist/app/river-life.js';
import {makeBridgeRoute} from '../../dist/app/river-navigation3d.js';
import {configureWaterShader} from '../../dist/app/water-shader.js';
import {Water} from '../../dist/app/vendor/Water.js';

test('La versione stereoscopica evita il passaggio a specchio senza perdere cielo e scie',()=>{
 const water=new Water(new THREE.PlaneGeometry(10,10),{reflection:false});
 const standard=configureWaterShader(water.material.fragmentShader);
 const stereo=configureWaterShader(water.material.fragmentShader,{stereo:true,compact:true});
 assert.match(standard,/texture2D\(mirrorSampler,safeUV\)/);
 assert.doesNotMatch(stereo,/reflectionValidity|texture2D\(mirrorSampler/);
 assert.match(stereo,/texture2D\(waterCity,cityUV\)/);
 assert.match(stereo,/trafficWakes\[j\]/);
 const camera=new THREE.PerspectiveCamera();
 camera.position.set(1,2,3);camera.updateMatrixWorld();
 water.onBeforeRender(null,null,camera);
 assert.deepEqual(water.material.uniforms.eye.value.toArray(),[1,2,3]);
});

test('Gli scafi sono batched e gli emettitori seguono le unità in entrambe le tratte',async()=>{
 const load=THREE.TextureLoader.prototype.loadAsync;
 const loadGLB=GLTFLoader.prototype.loadAsync;
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async (url,options)=>url instanceof URL&&url.protocol==='file:'
  ?new Response(await readFile(url),{headers:{'Content-Type':'application/json'}}):originalFetch(url,options);
 GLTFLoader.prototype.loadAsync=async function(url){
  const buffer=await readFile(new URL(url));
  return this.parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'');
 };
 THREE.TextureLoader.prototype.loadAsync=async()=>new THREE.Texture({width:256,height:128});
 try{
  for(const name of ['seine','thames']){
   const scene=new THREE.Scene(),route=await makeBridgeRoute(name,{compact:true}),traffic=await makeRiverLife(scene,{compact:true});
   traffic.setLocation(name);
   route.update(45);
   const survey=route.group.getObjectByName('Edifici georeferenziati '+name);
   assert.ok(survey.userData.surveyFootprints>=2000);
   assert.ok(survey.children.length>0);
   assert.ok(route.length>=6000);
   const wakes=Array.from({length:5},()=>new THREE.Vector4());
   traffic.update(.02,45,new THREE.PerspectiveCamera(),wakes,route);
   const boats=traffic.group.children.filter(child=>child.isGroup&&child.visible);
   assert.equal(boats.length,2);
   for(const [i,boat] of boats.entries()){
    const motor=traffic.engines[i];
    assert.ok(boat.children.every(child=>child.geometry.attributes.position.count>0));
    assert.ok(boat.children.length<25);
    assert.ok(motor.visible);
    assert.ok(motor.position.distanceTo(boat.position)>3);
    const tower=route.group.getObjectByName(name==='seine'?'Tour Eiffel':'Elizabeth Tower');
    assert.ok(tower.isGroup&&tower.children.length>0&&tower.userData.architectureAsset);
    const dimensions=new THREE.Box3().setFromObject(tower).getSize(new THREE.Vector3());
    assert.ok(Math.abs(dimensions.y-(name==='seine'?330:96))<1);
   }
   traffic.setLocation('lake');
   assert.ok(traffic.engines.every(motor=>!motor.visible));
   traffic.dispose();route.dispose();
  }
 }finally{
  THREE.TextureLoader.prototype.loadAsync=load;
  GLTFLoader.prototype.loadAsync=loadGLB;
  globalThis.fetch=originalFetch;
 }
});

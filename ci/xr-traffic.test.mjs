import assert from 'node:assert/strict';
import test from 'node:test';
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
 THREE.TextureLoader.prototype.loadAsync=async()=>new THREE.Texture({width:256,height:128});
 try{
  for(const name of ['seine','thames']){
   const scene=new THREE.Scene(),route=await makeBridgeRoute(name,{compact:true}),traffic=await makeRiverLife(scene,{compact:true});
   traffic.setLocation(name);
   route.update(45);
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
    assert.ok(tower.isGroup&&tower.children.length>1);
   }
   traffic.setLocation('lake');
   assert.ok(traffic.engines.every(motor=>!motor.visible));
   traffic.dispose();route.dispose();
  }
 }finally{THREE.TextureLoader.prototype.loadAsync=load;}
});

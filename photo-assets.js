import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
const root=new URL('./media/',import.meta.url);
export function treeParts(scene){
 scene.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(scene),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 const height=Math.max(.01,size.y),parts=[];
 scene.traverse(n=>{if(!n.isMesh)return;const geometry=n.geometry.clone().applyMatrix4(n.matrixWorld);geometry.translate(-center.x,-bounds.min.y,-center.z);geometry.scale(1/height,1/height,1/height);const material=n.material.clone();material.transparent=false;material.depthWrite=true;if(material.map&&(/lea|foli/i.test(n.name+' '+material.name)||material.alphaMap)){material.alphaTest=.42;material.side=THREE.DoubleSide;material.alphaToCoverage=true}material.envMapIntensity=.45;parts.push({geometry,material,name:n.name})});
 return parts;
}
export function rockParts(scene){
 scene.updateMatrixWorld(true);const parts=[];scene.traverse(n=>{if(!n.isMesh)return;const geometry=n.geometry.clone().applyMatrix4(n.matrixWorld);geometry.computeBoundingBox();const b=geometry.boundingBox,s=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3()),scale=1/Math.max(s.x,s.z,.01);geometry.translate(-c.x,-b.min.y,-c.z);geometry.scale(scale,scale,scale);const material=n.material.clone();material.envMapIntensity=.35;material.roughness=Math.max(.8,material.roughness);material.color.multiplyScalar(.68);parts.push({geometry,material,name:n.name})});return parts;
}
export async function loadPhotoAssets(){
 const loader=new GLTFLoader(),tl=new THREE.TextureLoader();
 const [tree,rock,atlas,grass,grassNormal,grassRough,shore,shoreNormal,shoreRough,sky,wood,bark,trout,eagle]=await Promise.all([
  loader.loadAsync(new URL('tree.glb',root).href),loader.loadAsync(new URL('rocks.glb',root).href),tl.loadAsync(new URL('conifer-atlas.webp',root).href),
  ...['forest-floor.jpg','grass-normal.jpg','grass-rough.jpg','shore-diff.jpg','shore-nor_gl.jpg','shore-rough.jpg','sky.jpg','wood-color.jpg','bark-v7.jpg','trout-v7.png','eagle-atlas-v7.png'].map(n=>tl.loadAsync(new URL(n,root).href))
 ]);
 for(const t of [grass,grassNormal,grassRough,shore,shoreNormal,shoreRough,wood,bark]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4}
 for(const t of [atlas,grass,shore,sky,wood,bark,trout,eagle])t.colorSpace=THREE.SRGBColorSpace;
 atlas.flipY=true; // Four tiles are addressed explicitly by the instanced atlas shader.
 return {trees:treeParts(tree.scene),rocks:rockParts(rock.scene),atlas,grass,grassNormal,grassRough,shore,shoreNormal,shoreRough,sky,wood,bark,trout,eagle};
}

import * as THREE from './vendor/three.module.js';

// Use the same photographed sky in the background, the environment map and
// the water. Read the brightest texel in the upper hemisphere for the sun.
export function readDaylight(texture){
 const {width,height,data}=texture.image;
 const rgb=i=>texture.type===THREE.HalfFloatType?THREE.DataUtils.fromHalfFloat(data[i]):data[i];
 let brightest=0,px=0,py=height*.24;
 for(let y=0;y<height*.47;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  const energy=rgb(i)*.2126+rgb(i+1)*.7152+rgb(i+2)*.0722;
  if(energy>brightest){brightest=energy;px=x;py=y;}
 }
 const az=2*Math.PI*((px+.5)/width-.5),el=Math.PI*(.5-(py+.5)/height);
 const sun=new THREE.Vector3(Math.cos(az)*Math.cos(el),Math.sin(el),Math.sin(az)*Math.cos(el));
 const samples=[];
 for(let y=Math.floor(height*.15);y<height*.40;y+=8)for(let x=0;x<width;x+=16){
  const i=(y*width+x)*4;
  samples.push(.2126*rgb(i)+.7152*rgb(i+1)+.0722*rgb(i+2));
 }
 samples.sort((a,b)=>a-b);
 const exposure=.46/Math.max(.0001,samples[Math.floor(samples.length*.55)]);
 return {sun,exposure};
}

export const daylightGLSL=`
vec3 photographedDaylight(vec3 direction,sampler2D map,float exposure,float yaw){
 float cy=cos(yaw),sy=sin(yaw);
 vec3 d=vec3(cy*direction.x+sy*direction.z,direction.y,-sy*direction.x+cy*direction.z);
 vec2 uv=vec2(atan(d.z,d.x)/6.283185307+.5,.50+asin(clamp(d.y,0.,1.))/3.141592654);
 vec3 skyRadiance=texture2D(map,uv).rgb*exposure;
 vec3 skyColor=skyRadiance/(vec3(.69)+skyRadiance);
 vec3 horizon=vec3(.49,.65,.77);
 return mix(horizon,skyColor,smoothstep(-.01,.135,d.y));
}`;

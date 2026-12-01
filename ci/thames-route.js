import * as THREE from './vendor/three.module.js';

// Approximate simulated distances. Each view is reframed as the boat advances.
const route=[
 {name:'Westminster',file:'westminster',start:0,end:340},
 {name:'South Bank',file:'south-bank',start:340,end:1470},
 {name:'Tower Bridge',file:'tower-bridge',start:1470,end:2900},
];
const crossfade=18;

export function thamesView(distance) {
 const d=Math.max(0,Number(distance)||0);
 const index=route.findIndex(({end})=>d<end);
 const current=index<0?route.length-1:index;
 const next=Math.min(current+1,route.length-1);
 const leg=route[current];
 // A slow approach preserves the horizon between the two views.
 const progress=THREE.MathUtils.clamp((d-leg.start)/(leg.end-leg.start),0,1);
 const blend=current===next?0:THREE.MathUtils.smoothstep(d,leg.end-crossfade,leg.end);
 return {current,next,blend,zoom:1+.27*progress,name:blend<.5?leg.name:route[next].name};
}

export async function makeThamesRoute() {
 const loader=new THREE.TextureLoader();
 const textures=await Promise.all(route.map(async ({file})=>{
  const texture=await loader.loadAsync(new URL('media/thames-route/'+file+'.webp',import.meta.url));
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
 }));
 const uniforms={
  city:{value:textures[0]},
  following:{value:textures[0]},
  zoom:{value:1},
  blend:{value:0}
 };
 const geometry=new THREE.PlaneGeometry(1,1);
 const material=new THREE.ShaderMaterial({
  uniforms,
  side:THREE.DoubleSide,
  toneMapped:false,
  vertexShader:`
   #include <common>
   #include <logdepthbuf_pars_vertex>
   varying vec2 uvCity;
   void main(){
    uvCity=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
   }
  `,
  fragmentShader:`
   #include <logdepthbuf_pars_fragment>
   varying vec2 uvCity;
   uniform sampler2D city,following;
   uniform float zoom,blend;
   void main(){
    #include <logdepthbuf_fragment>
    vec2 p=uvCity;
    vec2 approaching=vec2((p.x-.5)/zoom+.5,p.y/zoom);
    vec4 colour=mix(texture2D(city,approaching),texture2D(following,p),blend);
    if(colour.a<.5)discard;
    gl_FragColor=vec4(colour.rgb,1.);
    #include <colorspace_fragment>
   }
  `
 });
 const plane=new THREE.Mesh(geometry,material);
 plane.name='Percorso panoramico del Tamigi';
 plane.rotation.y=Math.PI;
 plane.visible=false;
 plane.scale.set(137*(1672/457),137,1);
 plane.position.set(0,137*.5-2.8,215);
 return {
  plane,
  update(distance,aspect){
   const view=thamesView(distance);
   const fit=Math.max(1,aspect/1.82);
   // On very wide screens use a modest horizontal stretch to keep the shore filling the view.
   plane.scale.x=137*(1672/457)*fit;
   uniforms.city.value=textures[view.current];
   uniforms.following.value=textures[view.next];
   uniforms.zoom.value=view.zoom;
   uniforms.blend.value=view.blend;
   return view;
  },
  dispose(){
   geometry.dispose();
   material.dispose();
   for(const texture of textures)texture.dispose();
  }
 };
}

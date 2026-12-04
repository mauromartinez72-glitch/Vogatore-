import * as THREE from './vendor/three.module.js';

// Approximate simulated distances. Each view is reframed as the boat advances.
export const riverProfiles={
 thames:{label:'Tamigi · Londra',meshName:'Percorso panoramico del Tamigi',folder:'thames-route',legs:[
 {name:'Westminster',file:'westminster',start:0,end:170},
 {name:'South Bank',file:'south-bank',start:170,end:390},
 {name:'Tower Bridge',file:'tower-bridge',start:390,end:650},
]},
 seine:{label:'Senna · Parigi',meshName:'Percorso panoramico della Senna',folder:'seine-route',legs:[
  {name:'Notre-Dame',file:'notre-dame',start:0,end:170,focus:.15},
  {name:'Pont Alexandre III',file:'alexandre-iii',start:170,end:390},
  {name:'Tour Eiffel',file:'tour-eiffel',start:390,end:650,focus:-.17},
 ]}
};
const crossfade=18;

export function riverView(route,distance) {
 const d=Math.max(0,Number(distance)||0)%route.at(-1).end;
 const index=route.findIndex(({end})=>d<end);
 const current=index<0?route.length-1:index;
 const next=(current+1)%route.length;
 const leg=route[current];
 // A slow approach preserves the horizon between the two views.
 const progress=THREE.MathUtils.clamp((d-leg.start)/(leg.end-leg.start),0,1);
 const blend=THREE.MathUtils.smoothstep(d,leg.end-crossfade,leg.end);
 return {current,next,blend,zoom:1+.46*progress*(2-progress),name:blend<.5?leg.name:route[next].name};
}

// Small buoys near the boat provide visible parallax at real training speeds.
function makeRiverMarkers(){
 const positions=[
  [-9,36,0xa8553e],[13,70,0x557253],[-14,112,0xa8553e],[10,154,0x557253]
 ];
 const group=new THREE.Group();
 group.name='Boe sul percorso fluviale';group.visible=false;
 const body=new THREE.SphereGeometry(1,16,10);
 const top=new THREE.CylinderGeometry(.047,.075,.22,10);
 const markers=positions.map(([x,z,colour])=>{
  const buoy=new THREE.Group();
  const paint=new THREE.MeshStandardMaterial({color:colour,roughness:.71,metalness:.08});
  const base=new THREE.Mesh(body,paint);base.scale.set(.29,.30,.29);base.position.y=.12;
  const cap=new THREE.Mesh(top,paint);cap.position.y=.48;
  buoy.add(base,cap);group.add(buoy);
  return {x,z,buoy,paint};
 });
 const length=176, behind=16;
 return {
  group,
  update(distance,time){
   for(const {x,z,buoy} of markers){
    const along=((z-distance+behind)%length+length)%length-behind;
    buoy.position.set(x,.04*Math.sin(time*1.6+z),along);
    buoy.rotation.z=.09*Math.sin(time*1.25+z);
   }
  },
  dispose(){
   for(const {paint} of markers)paint.dispose();
   body.dispose();top.dispose();
  }
 };
}

export async function makeRiverRoute({legs,folder,meshName}) {
 const loader=new THREE.TextureLoader();
 const textures=await Promise.all(legs.map(async ({file})=>{
  const texture=await loader.loadAsync(new URL(`media/${folder}/${file}.webp`,import.meta.url));
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
 }));
 const uniforms={
  city:{value:textures[0]},
  following:{value:textures[0]},
  zoom:{value:1},
  blend:{value:0},
  offset:{value:0},
  nextOffset:{value:0}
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
   uniform float zoom,blend,offset,nextOffset;
   void main(){
    #include <logdepthbuf_fragment>
    vec2 p=uvCity;
    float bankDepth=1.+(zoom-1.)*(.72+.65*abs(p.x-.5)+.32*(1.-p.y));
    vec2 approaching=vec2((p.x-.5)/bankDepth+.5+offset,p.y/zoom);
    vec4 colour=mix(texture2D(city,approaching),texture2D(following,p+vec2(nextOffset,0.)),blend);
    if(colour.a<.5)discard;
    gl_FragColor=vec4(colour.rgb,1.);
    #include <colorspace_fragment>
   }
  `
 });
 const plane=new THREE.Mesh(geometry,material);
 plane.name=meshName;
 plane.rotation.y=Math.PI;
 plane.visible=false;
 plane.scale.set(137*(1672/457),137,1);
 plane.position.set(0,137*.5-2.8,215);
 const markers=makeRiverMarkers();
 return {
  plane,markers,
  update(distance,aspect,time=0){
   markers.update(distance,time);
   const view=riverView(legs,distance);
   const fit=Math.max(1,aspect/1.82);
   // On very wide screens use a modest horizontal stretch to keep the shore filling the view.
   plane.scale.x=137*(1672/457)*fit;
   uniforms.city.value=textures[view.current];
   uniforms.following.value=textures[view.next];
   uniforms.zoom.value=view.zoom;
   uniforms.blend.value=view.blend;
   const tight=1-THREE.MathUtils.smoothstep(aspect,1,1.58);
   uniforms.offset.value=tight*(legs[view.current].focus??0);
   uniforms.nextOffset.value=tight*(legs[view.next].focus??0);
   return view;
  },
  dispose(){
   markers.dispose();
   geometry.dispose();
   material.dispose();
   for(const texture of textures)texture.dispose();
  }
 };
}

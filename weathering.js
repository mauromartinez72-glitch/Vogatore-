// Weathering for city surfaces: what makes real stone, render and zinc read as
// photographed rather than freshly modelled.
//  - stone(): rain streaks, blotchy soiling, form shading of self-lit stone,
//    algae/wet band at the waterline;
//  - facade(): per-building limestone tint, street-level grime, streaks under
//    sills and cornices, soot at the top;
//  - zincRoof(): standing-seam zinc/slate with per-building patina;
//  - foliage(): per-tree hue/brightness and canopy self-shadowing.
// Patterns use object-space coordinates of the merged batches, so they stay
// glued to the surfaces while the river world scrolls past.
const NOISE = `
float wHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float wNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(wHash(i),wHash(i+vec2(1,0)),f.x),mix(wHash(i+vec2(0,1)),wHash(i+vec2(1,1)),f.x),f.y);}
float wFbm(vec2 p){return .5*wNoise(p)+.3*wNoise(p*2.03+7.1)+.2*wNoise(p*4.11+3.7);}
`;

// Daylight carried by the emissive "photo lighting" also falls into the sun shadow (city-shadows.js).
function emissiveShadow(material, floor = .45) { material.defines = Object.assign(material.defines || {}, { SHADOW_EMISSIVE: floor.toFixed(3) }); }
function chain(material, key, patch) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous?.call(this, shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => (previousKey ? previousKey() : '') + '|' + key;
  material.needsUpdate = true;
  return material;
}
function withLocal(shader, extraVaryings = '', extraAssign = '') {
  shader.vertexShader = `varying vec3 wLocal;${extraVaryings}\n` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nwLocal=position;${extraAssign}`);
  shader.fragmentShader = `varying vec3 wLocal;${extraVaryings}\n${NOISE}\nfloat weatherK=1.;\n` + shader.fragmentShader;
}

export function stone(material, { waterline = false, streaks = 1, key = 'stone' } = {}) {
  emissiveShadow(material);
  return chain(material, `weather-${key}-${waterline}-${streaks}`, shader => {
    withLocal(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float along=wLocal.x+wLocal.z;
        // Long vertical rain streaks and broad soiling blotches.
        float streak=smoothstep(.52,.92,wNoise(vec2(along*1.7,wLocal.y*.11)))*smoothstep(.2,.8,wNoise(vec2(along*.35,wLocal.y*.05+3.)));
        float blotch=wFbm(vec2(along*.22,wLocal.y*.35));
        float speck=wNoise(vec2(along*9.,wLocal.y*9.));
        // Stone-to-stone tone differences (blocks quarried from different beds) and large
        // soiling patches that break the repetition of the photographic texture.
        float bed=wNoise(vec2(along*.85+wLocal.y*.13,wLocal.y*1.7));
        float soilPatch=wFbm(vec2(along*.06,wLocal.y*.09)+7.3);
        // Dark run-off below every horizontal ledge (cornices, imposts, deck edges), every ~2.5-6 m.
        float ledge=fract(wLocal.y/4.3+wNoise(vec2(along*.11,3.))*.35);
        float runoff=smoothstep(.35,1.,ledge)*smoothstep(.45,.9,wNoise(vec2(along*2.3,floor(wLocal.y/4.3))));
        weatherK=(1.-.42*${streaks.toFixed(2)}*streak)*(.80+.34*blotch)*(.95+.08*speck)*(.90+.16*bed)*(.84+.24*soilPatch)*(1.-.22*${streaks.toFixed(2)}*runoff);
        vec3 grime=mix(vec3(.93,.92,.90),vec3(1.03,1.0,.95),soilPatch);
        ${waterline ? `
        // Wet band and green-brown algae a little above the river surface.
        float edge=.75+.45*wFbm(vec2(along*.6,1.));
        float algae=1.-smoothstep(edge-.35,edge+.1,wLocal.y);
        float wet=1.-smoothstep(edge,edge+.9,wLocal.y);
        // Flood-tide mark: a pale lime-scale line with a darker tidal zone below it.
        float tide=smoothstep(.5,.0,abs(wLocal.y-(edge+1.35+.25*wNoise(vec2(along*.3,5.)))));
        grime=mix(grime,vec3(.48,.52,.38),algae*.9);
        weatherK*=(1.-.32*wet)*(1.-.12*(1.-smoothstep(edge+1.2,edge+1.5,wLocal.y)))*(1.+.10*tide);` : ''}
        diffuseColor.rgb*=weatherK*grime;
        weatherK*=dot(grime,vec3(.333));
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        // Self-lit stone still needs form: tops catch the sky, undersides and soffits fall into shade.
        vec3 upView=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        float facing=dot(normal,upView);
        float form=.86+.14*max(0.,facing)-.30*max(0.,-facing);
        totalEmissiveRadiance*=weatherK*form;
      }`);
  });
}

export function facade(material, { london = false } = {}) {
  emissiveShadow(material);
  return chain(material, `weather-facade-${london}`, shader => {
    withLocal(shader, 'varying float wVariant;', 'wVariant=variant;');
    shader.vertexShader = 'attribute float variant;\n' + shader.vertexShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float v=wVariant;
        // Each building has its own stone and cleaning history.
        vec3 warm=vec3(1.05,1.0,.92),cool=vec3(.94,.96,1.0),ochre=vec3(1.08,.99,.84),soot=vec3(.86,.85,.83);
        vec3 tint=mix(mix(warm,cool,smoothstep(.2,.45,v)),mix(ochre,soot,smoothstep(.7,.95,v)),step(.5,v));
        ${london ? 'tint*=mix(vec3(1.),vec3(1.02,.93,.86),step(.6,fract(v*3.7)));' : ''}
        float bright=.84+.22*fract(v*7.31);
        float along=wLocal.x+wLocal.z;
        float h=vMapUv.y;
        // Streaks below sills and cornices, heavier toward the top where soot gathers.
        float streak=smoothstep(.55,.95,wNoise(vec2(along*2.3,wLocal.y*.18+v*9.)))*(.35+.65*h);
        float street=1.-smoothstep(.0,.13,h);
        float top=smoothstep(.86,1.,h);
        float blotch=wFbm(vec2(along*.3+v*20.,wLocal.y*.4));
        diffuseColor.rgb*=tint*bright*(1.-.16*streak)*(1.-.22*street)*(1.-.12*top)*(.92+.14*blotch);
      }`);
  });
}

export function zincRoof(material, { london = false } = {}) {
  material.color.setHex(0xffffff);
  return chain(material, `weather-zinc-${london}`, shader => {
    withLocal(shader, 'varying float wVariant;', 'wVariant=variant;');
    shader.vertexShader = 'attribute float variant;\n' + shader.vertexShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float v=wVariant;
        float along=abs(wLocal.x)>0.?wLocal.x+wLocal.z:wLocal.z;
        float seam=smoothstep(.86,.95,fract(along/.48))*(1.-smoothstep(.95,1.,fract(along/.48)));
        float strip=wHash(vec2(floor(along/.48),v*31.));
        float runoff=smoothstep(.5,.9,wNoise(vec2(along*1.3,wLocal.y*.25)));
        // Zinc (blue-grey) on most roofs, dark slate on some.
        // Linear albedo (zinc ~ sRGB #6a7076..#7b8087, slate ~ #3a3d42..#4a4c50).
        vec3 zinc=mix(vec3(.144,.159,.181),vec3(.198,.216,.235),strip);
        vec3 slate=mix(vec3(.042,.047,.054),vec3(.068,.072,.08),strip);
        vec3 c=mix(zinc,slate,step(${london ? '.25' : '.72'},fract(v*5.3+.5)));
        c*=1.+.35*seam;c*=1.-.18*runoff;c*=.92+.16*wFbm(wLocal.xz*.15+v*5.);
        diffuseColor.rgb=c;
        weatherK=seam;
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor=clamp(.72+.18*wNoise(wLocal.xz*.8)-.1*weatherK,.55,.95);`);
  });
}

export function foliage(material) {
  return chain(material, 'weather-foliage', shader => {
    withLocal(shader, 'varying float wVariant;', 'wVariant=variant;');
    shader.vertexShader = 'attribute float variant;\n' + shader.vertexShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float v=wVariant;
        // London planes in leaf: deeper, less yellow green than the cut-out photo, varied per tree.
        vec3 leaf=mix(vec3(.72,.90,.62),vec3(.86,.98,.70),v);
        float bright=.82+.26*fract(v*5.17);
        // Canopy self-shadowing: darker toward the core and the underside of the crown.
        float core=smoothstep(.04,.38,abs(vMapUv.x-.5));
        float under=smoothstep(.18,.62,vMapUv.y);
        float clump=wNoise(vMapUv*vec2(9.,11.)+v*13.);
        float ao=(.62+.38*core)*(.70+.30*under)*(.85+.3*clump);
        float isLeaf=smoothstep(.05,.2,diffuseColor.g-diffuseColor.b);
        diffuseColor.rgb*=mix(vec3(ao*.95),leaf*ao,isLeaf)*bright;
      }`);
  });
}

// Structural occlusion under a bridge deck: the sky dome and the sun barely reach
// the soffits, rib webs and pier tops between the two faces of a crossing. The
// merged batches carry bridgeInfo = (half depth of the crossing, deck top y).
export function underBridge(material) {
  emissiveShadow(material);
  return chain(material, 'under-bridge', shader => {
    shader.vertexShader = 'attribute vec2 bridgeInfo;\nvarying float ubOcc;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float hd=bridgeInfo.x;
        float inside=hd>0.?smoothstep(0.,min(3.2,hd*.8),hd-abs(position.z)):0.;
        float below=hd>0.?1.-smoothstep(bridgeInfo.y-.6,bridgeInfo.y+.2,position.y):0.;
        float down=max(0.,-normal.y);
        ubOcc=1.-clamp(inside*below*(.62+.2*down)+below*down*.18*step(.001,hd),0.,.8);
      }`);
    shader.fragmentShader = 'varying float ubOcc;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=ubOcc;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse*=ubOcc;reflectedLight.indirectSpecular*=ubOcc*ubOcc;reflectedLight.directDiffuse*=mix(1.,ubOcc,.75);reflectedLight.directSpecular*=ubOcc;`);
  });
}

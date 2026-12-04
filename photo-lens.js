// Photographic lens/sensor pass.
// The scene is rendered into an offscreen target flagged like an XR target, so
// three.js still applies the renderer's ACES tone mapping and sRGB encoding per
// material exactly as on screen (photo backdrops with toneMapped:false stay
// untouched). This pass then adds what a real camera adds on top: highlight
// bloom, lateral chromatic aberration, optical vignetting, micro-contrast,
// per-location colour grading and luminance-dependent sensor grain.
import * as THREE from './vendor/three.module.js';

const vertexShader = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const srgb = `
vec3 toLinear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 toSRGB(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
const vec3 LUMA=vec3(.2126,.7152,.0722);`;

function pass(fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
}

// Location looks: measured against reference photos of an alpine lake on a
// clear morning, an overcast Thames and a warm late-afternoon Seine.
export const LENS_PRESETS = {
  lake:   { saturation: .88, contrast: .22, shadow: [.95, .985, 1.05], highlight: [1.045, 1.0, .945], bloom: .22, threshold: .72, vignette: .40, grain: .026, aberration: 1.3, sharpen: .38, exposure: 1.0 },
  thames: { saturation: .84, contrast: .18, shadow: [.95, .98, 1.04],  highlight: [1.01, 1.0, .985],  bloom: .15, threshold: .78, vignette: .36, grain: .030, aberration: 1.1, sharpen: .34, exposure: 1.03 },
  seine:  { saturation: 1.0, contrast: .19, shadow: [.97, .98, 1.03], highlight: [1.03, 1.0, .965], bloom: .18, threshold: .76, vignette: .38, grain: .028, aberration: 1.1, sharpen: .34, exposure: 1.0 }
};

export class PhotoLens {
  constructor(renderer, { levels = 5 } = {}) {
    this.renderer = renderer;
    this.enabled = true;
    const gl = renderer.getContext();
    const halfFloat = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const bloomType = halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);

    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, { samples, type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: true });
    this.sceneTarget.texture.colorSpace = THREE.SRGBColorSpace;
    // Store the already-encoded sRGB values raw, so MSAA renderbuffer and resolve texture match.
    this.sceneTarget.texture.internalFormat = 'RGBA8';
    this.sceneTarget.texture.generateMipmaps = false;
    this.sceneTarget.texture.minFilter = this.sceneTarget.texture.magFilter = THREE.LinearFilter;
    // Makes three.js apply tone mapping + sRGB output while rendering into it.
    this.sceneTarget.isXRRenderTarget = true;
    // Depth (with stencil, used by the planar monument shadows) for ambient occlusion.
    this.sceneTarget.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type);
    this.sceneTarget.depthTexture.format = THREE.DepthStencilFormat;
    this.aoTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.ao = pass(`
      uniform sampler2D tDepth;uniform vec2 texel;uniform float logFar,tanH,aspect,intensity;varying vec2 vUv;
      // Logarithmic depth buffer: depth = log2(1+w)/log2(far+1).
      float viewZ(vec2 uv){return exp2(texture2D(tDepth,uv).r*logFar)-1.;}
      vec3 viewPos(vec2 uv){float z=viewZ(uv);return vec3((uv*2.-1.)*vec2(tanH*aspect,tanH)*z,-z);}
      float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){
        vec3 P=viewPos(vUv);float z=-P.z;
        if(z>1800.||z<4.){gl_FragColor=vec4(1.);return;}
        // Normal from the smaller neighbour differences (no halos at silhouettes).
        vec3 l=viewPos(vUv-vec2(texel.x,0.)),r=viewPos(vUv+vec2(texel.x,0.)),d=viewPos(vUv-vec2(0.,texel.y)),u=viewPos(vUv+vec2(0.,texel.y));
        vec3 dx=abs(r.z-P.z)<abs(P.z-l.z)?r-P:P-l, dy=abs(u.z-P.z)<abs(P.z-d.z)?u-P:P-d;
        vec3 N=normalize(cross(dx,dy));
        // Radius grows with distance: corners of a pier up close, whole arches and cornices far away.
        float radius=clamp(.09*z,.6,14.);
        vec2 rs=vec2(radius/(z*tanH*aspect),radius/(z*tanH))*.5;
        float occ=0.,a0=ign(gl_FragCoord.xy)*6.2832;
        for(int i=0;i<12;i++){
          float t=(float(i)+.5)/12.;float a=a0+float(i)*2.3999;
          vec2 o=vec2(cos(a),sin(a))*rs*t;
          vec3 v=viewPos(vUv+o)-P;float len2=dot(v,v);
          float f=max(0.,1.-len2/(radius*radius));
          occ+=max(0.,dot(N,v)*inversesqrt(len2+1e-4)-.06)*f;
        }
        float ao=clamp(1.-intensity*occ/12.*4.2,0.,1.);
        gl_FragColor=vec4(vec3(ao*ao*(3.-2.*ao)),1.);
      }`, { tDepth: { value: this.sceneTarget.depthTexture }, texel: { value: new THREE.Vector2() }, logFar: { value: 13 }, tanH: { value: .6 }, aspect: { value: 1 }, intensity: { value: 1 } });

    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: bloomType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.down = Array.from({ length: levels }, rt);
    this.up = Array.from({ length: levels - 1 }, rt);

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.prefilter = pass(`${srgb}
      uniform sampler2D tInput;uniform vec2 texel;uniform float threshold;varying vec2 vUv;
      vec3 tap(vec2 o){return toLinear(texture2D(tInput,vUv+o*texel).rgb);}
      void main(){
        // 4-tap box at half resolution with Karis weighting against fireflies.
        vec3 a=tap(vec2(-1.,-1.)),b=tap(vec2(1.,-1.)),c=tap(vec2(-1.,1.)),d=tap(vec2(1.,1.));
        float wa=1./(1.+dot(a,LUMA)),wb=1./(1.+dot(b,LUMA)),wc=1./(1.+dot(c,LUMA)),wd=1./(1.+dot(d,LUMA));
        vec3 col=(a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd);
        float l=max(col.r,max(col.g,col.b));
        float knee=.22,soft=clamp(l-threshold+knee,0.,2.*knee);soft=soft*soft/(4.*knee+1e-4);
        float w=max(soft,l-threshold)/max(l,1e-4);
        gl_FragColor=vec4(col*w,1.);
      }`, { tInput: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: .75 } });

    this.downsample = pass(`
      uniform sampler2D tInput;uniform vec2 texel;varying vec2 vUv;
      void main(){
        vec3 s=texture2D(tInput,vUv).rgb*4.;
        s+=texture2D(tInput,vUv+vec2(-1.,-1.)*texel).rgb;s+=texture2D(tInput,vUv+vec2(1.,-1.)*texel).rgb;
        s+=texture2D(tInput,vUv+vec2(-1.,1.)*texel).rgb;s+=texture2D(tInput,vUv+vec2(1.,1.)*texel).rgb;
        gl_FragColor=vec4(s/8.,1.);
      }`, { tInput: { value: null }, texel: { value: new THREE.Vector2() } });

    this.upsample = pass(`
      uniform sampler2D tInput,tBase;uniform vec2 texel;uniform float spread;varying vec2 vUv;
      void main(){
        vec2 o=texel*spread;
        vec3 s=texture2D(tInput,vUv+vec2(-2.,0.)*o).rgb+texture2D(tInput,vUv+vec2(2.,0.)*o).rgb+texture2D(tInput,vUv+vec2(0.,-2.)*o).rgb+texture2D(tInput,vUv+vec2(0.,2.)*o).rgb;
        s+=2.*(texture2D(tInput,vUv+vec2(-1.,-1.)*o).rgb+texture2D(tInput,vUv+vec2(1.,-1.)*o).rgb+texture2D(tInput,vUv+vec2(-1.,1.)*o).rgb+texture2D(tInput,vUv+vec2(1.,1.)*o).rgb);
        gl_FragColor=vec4(s/12.+texture2D(tBase,vUv).rgb,1.);
      }`, { tInput: { value: null }, tBase: { value: null }, texel: { value: new THREE.Vector2() }, spread: { value: 1 } });

    this.composite = pass(`${srgb}
      uniform sampler2D tScene,tBloom,tAO;uniform vec2 aoTexel;uniform float aoAmount,aoDebug;uniform vec2 texel,resolution;uniform float time,bloom,vignette,grain,aberration,saturation,contrast,sharpen,exposure;
      uniform vec3 shadowTint,highlightTint;varying vec2 vUv;
      float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
      void main(){
        vec2 d=vUv-.5;float aspect=resolution.x/resolution.y;vec2 da=d*vec2(aspect,1.);float r2=dot(da,da);
        // Lateral chromatic aberration grows with field angle, as in a real wide lens.
        vec2 ca=d*aberration*texel.x*r2*6.;
        vec3 c=vec3(texture2D(tScene,vUv-ca).r,texture2D(tScene,vUv).g,texture2D(tScene,vUv+ca).b);
        // Micro-contrast: luminance-only unsharp mask, so no colour fringes are created.
        float n=dot(texture2D(tScene,vUv+vec2(texel.x,0.)).rgb+texture2D(tScene,vUv-vec2(texel.x,0.)).rgb+texture2D(tScene,vUv+vec2(0.,texel.y)).rgb+texture2D(tScene,vUv-vec2(0.,texel.y)).rgb,LUMA)*.25;
        float detail=clamp(dot(c,LUMA)-n,-.06,.06);c+=detail*sharpen;
        vec3 lin=toLinear(clamp(c,0.,1.))*exposure;
        // Ambient/contact occlusion (soft 5-tap from the half-resolution pass).
        float ao=texture2D(tAO,vUv).r*.4+.15*(texture2D(tAO,vUv+aoTexel*vec2(1.5,.5)).r+texture2D(tAO,vUv-aoTexel*vec2(1.5,.5)).r+texture2D(tAO,vUv+aoTexel*vec2(-.5,1.5)).r+texture2D(tAO,vUv-aoTexel*vec2(-.5,1.5)).r);
        lin*=mix(1.,ao,aoAmount);
        if(aoDebug>.5){gl_FragColor=vec4(vec3(ao),1.);return;}
        lin+=texture2D(tBloom,vUv).rgb*bloom;
        float l=dot(lin,LUMA);
        // Split toning: cool open shade, warm sunlit highlights.
        lin*=mix(shadowTint,highlightTint,smoothstep(.02,.55,l));
        lin=mix(vec3(l),lin,saturation);
        // Natural optical vignetting (cos^4 falloff).
        float cosTheta=1./sqrt(1.+r2*1.6);lin*=mix(1.,pow(cosTheta,4.),vignette);
        vec3 o=toSRGB(lin);
        // Gentle filmic S-curve in display space; highlights roll off instead of clipping.
        o=clamp(o,0.,1.);o=mix(o,o*o*(3.-2.*o),contrast);
        // Sensor grain: strongest in the mid-tones, almost none in deep shadow and clipped highlights.
        float y=dot(o,LUMA);vec2 px=vUv*resolution;
        float g=(hash(px+fract(time*61.7)*917.)+hash(px*1.37+fract(time*17.3)*331.)-1.);
        o+=g*grain*(.35+.65*(1.-abs(2.*y-1.)));
        o+=(hash(px+.5)-.5)/255.;
        gl_FragColor=vec4(o,1.);
      }`, {
      tScene: { value: this.sceneTarget.texture }, tBloom: { value: null }, tAO: { value: this.aoTarget.texture }, aoTexel: { value: new THREE.Vector2() }, aoAmount: { value: 1 }, aoDebug: { value: 0 }, texel: { value: new THREE.Vector2() }, resolution: { value: new THREE.Vector2() },
      time: { value: 0 }, bloom: { value: .15 }, vignette: { value: .28 }, grain: { value: .024 }, aberration: { value: 1 }, saturation: { value: .9 },
      contrast: { value: .14 }, sharpen: { value: .3 }, exposure: { value: 1 }, shadowTint: { value: new THREE.Vector3(1, 1, 1) }, highlightTint: { value: new THREE.Vector3(1, 1, 1) }
    });
    this.width = this.height = 0;
    this.setPreset('lake');
  }

  setPreset(name) {
    const p = LENS_PRESETS[name] || LENS_PRESETS.lake, u = this.composite.uniforms;
    u.bloom.value = p.bloom; u.vignette.value = p.vignette; u.grain.value = p.grain; u.aberration.value = p.aberration;
    u.saturation.value = p.saturation; u.contrast.value = p.contrast; u.sharpen.value = p.sharpen; u.exposure.value = p.exposure;
    u.shadowTint.value.set(...p.shadow); u.highlightTint.value.set(...p.highlight);
    this.prefilter.uniforms.threshold.value = p.threshold;
  }

  ensureSize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, size.x | 0), h = Math.max(1, size.y | 0);
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    this.sceneTarget.setSize(w, h);
    this.aoTarget.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.ao.uniforms.texel.value.set(2 / w, 2 / h);
    this.composite.uniforms.aoTexel.value.set(2 / w, 2 / h);
    let bw = Math.max(1, w >> 1), bh = Math.max(1, h >> 1);
    this.down.forEach((t, i) => { t.setSize(bw, bh); if (i < this.up.length) this.up[i].setSize(bw, bh); bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); });
    this.composite.uniforms.texel.value.set(1 / w, 1 / h);
    this.composite.uniforms.resolution.value.set(w, h);
  }

  draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  render(scene, camera, time = 0) {
    const r = this.renderer;
    if (!this.enabled || r.xr.isPresenting) { r.setRenderTarget(null); r.render(scene, camera); return; }
    this.ensureSize();
    r.setRenderTarget(this.sceneTarget);
    r.render(scene, camera);

    const autoClear = r.autoClear; r.autoClear = true;
    const pf = this.prefilter.uniforms;
    pf.tInput.value = this.sceneTarget.texture; pf.texel.value.set(1 / this.width, 1 / this.height);
    this.draw(this.prefilter, this.down[0]);
    for (let i = 1; i < this.down.length; i++) {
      const u = this.downsample.uniforms, src = this.down[i - 1];
      u.tInput.value = src.texture; u.texel.value.set(1 / src.width, 1 / src.height);
      this.draw(this.downsample, this.down[i]);
    }
    let src = this.down[this.down.length - 1];
    for (let i = this.up.length - 1; i >= 0; i--) {
      const u = this.upsample.uniforms;
      u.tInput.value = src.texture; u.tBase.value = this.down[i].texture; u.texel.value.set(1 / src.width, 1 / src.height);
      this.draw(this.upsample, this.up[i]);
      src = this.up[i];
    }
    const a = this.ao.uniforms;
    a.logFar.value = Math.log2(camera.far + 1); a.tanH.value = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); a.aspect.value = camera.aspect;
    this.draw(this.ao, this.aoTarget);
    const c = this.composite.uniforms;
    c.tBloom.value = src.texture; c.time.value = time;
    this.draw(this.composite, null);
    r.autoClear = autoClear;
  }

  dispose() {
    this.sceneTarget.dispose(); this.sceneTarget.depthTexture.dispose(); this.aoTarget.dispose(); this.ao.dispose();
    for (const t of [...this.down, ...this.up]) t.dispose();
    for (const m of [this.prefilter, this.downsample, this.upsample, this.composite]) m.dispose();
    this.quad.geometry.dispose();
  }
}

// Sharp textures at grazing angles (water, banks, deck planks) and relief
// derived from the albedo of materials that have no normal map.
export function refineMaterials(root, renderer) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const seen = new Set();
  root.traverse(node => {
    const mats = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
    for (const m of mats) {
      if (seen.has(m)) continue; seen.add(m);
      for (const key of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'aoMap']) {
        const t = m[key];
        if (t && t.isTexture && !t.isRenderTargetTexture && t.anisotropy < maxAniso) { t.anisotropy = maxAniso; if (t.version > 0) t.needsUpdate = true; }
      }
    }
  });
}

import {waterMask} from './lake-model.js';
import {contactGLSL} from './water-contact.js';
export function configureWaterShader(fragmentShader){return fragmentShader
  .replace('uniform vec3 waterColor;','uniform vec3 waterColor;\nuniform mat4 boatInverse;\nuniform float journey;\nuniform float river;\nuniform float londonLight;\nuniform vec4 trafficWakes[5];\nuniform vec2 bridgeShade;\nuniform float rowSpeed;\nuniform sampler2D waterSky;\nuniform sampler2D lakePanorama;\nuniform vec3 panoramaSize;\nuniform float panoramaAngle;\n'+contactGLSL+`
float lakeHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float lakeNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lakeHash(i),lakeHash(i+vec2(1,0)),f.x),mix(lakeHash(i+vec2(0,1)),lakeHash(i+vec2(1,1)),f.x),f.y);}
`)
  .replace('#include <logdepthbuf_fragment>','#include <logdepthbuf_fragment>\n'+waterMask)
  .replace('worldPosition.xz * size','(worldPosition.xz + vec2(0.0, journey)) * size')
  .replace('uv / 103.0','uv / 1.35').replace('uv / 107.0','uv / 2.7').replace('uv / vec2( 8907.0, 9803.0 )','uv / vec2( 9.7, 12.1 )').replace('uv / vec2( 1091.0, 1027.0 )','uv / vec2( .53, .81 )')
  .replace('vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );',`vec3 wakeEffect=bladeWake(worldPosition.xz);
 vec2 p=worldPosition.xz+vec2(0.,journey);
 vec2 footprint=abs(dFdx(p))+abs(dFdy(p));
 vec2 slope=vec2(0.0);
 vec2 drift=vec2(time*.12,time*.08);
 p.y+=river*time*.42;
 float boatFoam=0.;
 if(river>.5){
  for(int j=0;j<5;j++){
   vec4 wake=trafficWakes[j];
   if(wake.w<.01)continue;
   vec2 offset=worldPosition.xz-wake.xy;
   float aft=max(0.,-offset.y*wake.z);
   float side=abs(offset.x);
   float small=step(wake.w,.5);
   float span=mix(31.,3.2,small);
   float strength=mix(.75,.16,small);
   float envelope=smoothstep(.04,mix(1.7,.3,small),aft)*(1.-smoothstep(span*.22,span,aft));
   float arm=side-(aft*.32+mix(.80,.065,small));
   float width=mix(.24,.065,small)+aft*.051;
   float crest=exp(-abs(arm)/width)*envelope;
   float waves=sin(aft*3.6+side*2.-time*2.7);
   slope+=vec2(sign(offset.x)*.052,wake.z*.036)*crest*waves*strength;
   float center=exp(-side/mix(.45,.095,small))*envelope;
   boatFoam+=strength*(crest*.28+center*.44)*(.35+.65*lakeNoise(p*6.+time*.5));
  }
 }
 vec2 q=p+vec2(sin(p.y*.71+time*.18),sin(p.x*.63-time*.17))*.23;
 for(int j=0;j<12;j++){
  float i=float(j);
  float angle=i*2.39996323+.32*sin(i*5.17);
  vec2 dir=vec2(cos(angle),sin(angle));
  float k=1.8*pow(1.41,i);
  float phase=dot(q,dir)*k-time*sqrt(9.81*k)*.66+i*4.18;
  float att=exp(-.095*pow(dot(abs(dir)*k,footprint),2.));
  float group=.45+.65*lakeNoise(p*.42+vec2(i*3.13,time*.18));
  slope+=dir*cos(phase)*(.018*pow(.953,i)*mix(1.,mix(1.55,2.3,londonLight),river))*att*group;
 }
 vec2 fine=(texture2D(normalSampler,q*.92+drift).xy-.5)+(texture2D(normalSampler,q*2.37-drift*.67).xy-.5)*.65;
 float chop=lakeNoise(q*1.6+vec2(time*.31,-time*.35));
 slope+=fine*mix(.046,.062,river)*exp(-.2*dot(footprint,footprint));
 slope*=mix(1.,.62+.7*chop,river);
 vec3 surfaceNormal=normalize(vec3(slope.x-wakeEffect.x,1.0,slope.y-wakeEffect.y));`)
  .replace('vec3 reflectionSample = vec3( texture2D( mirrorSampler, mirrorCoord.xy / mirrorCoord.w + distortion ) );',`vec2 reflectedUV=mirrorCoord.xy/mirrorCoord.w+surfaceNormal.xz*(mix(.045,.022,river)+mix(.080,.03,river)/max(distance,1.)); float edgeDistance=min(min(reflectedUV.x,1.0-reflectedUV.x),min(reflectedUV.y,1.0-reflectedUV.y)); float reflectionValidity=smoothstep(0.0,.09,edgeDistance); vec2 safeUV=clamp(reflectedUV,vec2(.006),vec2(.994));
 float blur=mix(.00110,.00055,clamp(distance/60.0,0.0,1.0))*mix(1.,mix(1.55,2.3,londonLight),river);
 vec3 reflectionSample=texture2D(mirrorSampler,safeUV).rgb*.40;
 reflectionSample+=texture2D(mirrorSampler,clamp(safeUV+vec2(blur,blur*.35),vec2(.002),vec2(.998))).rgb*.15;
 reflectionSample+=texture2D(mirrorSampler,clamp(safeUV-vec2(blur,blur*.35),vec2(.002),vec2(.998))).rgb*.15;
 reflectionSample+=texture2D(mirrorSampler,clamp(safeUV+vec2(0.,blur*1.4),vec2(.002),vec2(.998))).rgb*.15;
 reflectionSample+=texture2D(mirrorSampler,clamp(safeUV-vec2(0.,blur*1.4),vec2(.002),vec2(.998))).rgb*.15;`)
  .replace('float rf0 = 0.3;','float rf0 = 0.0204;')
  .replace('100.0, 2.0, 0.5','120.0, 1.2, 0.35')
  .replace('vec3 albedo = mix( ( sunColor * diffuseLight * 0.3 + scatter ) * getShadowMask(), ( vec3( 0.1 ) + reflectionSample * 0.9 + reflectionSample * specularLight ), reflectance);',`vec3 deep=mix(vec3(.002,.035,.041),mix(vec3(.062,.057,.046),vec3(.043,.048,.045),londonLight),river);
 vec3 shallow=mix(vec3(.007,.105,.101),mix(vec3(.116,.101,.078),vec3(.095,.092,.074),londonLight),river);
 float waterPatch=.72*lakeNoise(p*.37)+.28*lakeNoise(p*1.2+vec2(time*.07,0));
 vec3 transmission=mix(deep,shallow,pow(theta,.65))*(.85+.25*waterPatch);
 transmission*=1.0+(.035*sin(p.x*3.3+p.y*2.8+time*.6)+.025*sin(p.x*5.2-p.y*3.1-time*.4))*theta;
 // Reflected ray intersects the same cylindrical backdrop as the scene.
 vec3 reflectedNormal=normalize(mix(vec3(0.,1.,0.),surfaceNormal,.86));
 vec3 skyRay=normalize(reflect(-eyeDirection,reflectedNormal));
 float up=max(0.,skyRay.y);
 vec3 skyReflection=mix(vec3(.24,.42,.51),vec3(.038,.17,.31),pow(up,.55));
 float rayA=max(.0001,dot(skyRay.xz,skyRay.xz));
 float rayB=dot(worldPosition.xz,skyRay.xz);
 float rayC=dot(worldPosition.xz,worldPosition.xz)-panoramaSize.z*panoramaSize.z;
 float t=(-rayB+sqrt(max(0.,rayB*rayB-rayA*rayC)))/rayA;
 vec3 hit=worldPosition.xyz+t*skyRay;
 float coverAngle=panoramaAngle;
 vec2 panoUV=vec2(.5-atan(hit.x,hit.z)/coverAngle,(hit.y+4.)/panoramaSize.y);
 float panoWeight=smoothstep(-.14,-.07,panoUV.y)*(1.-smoothstep(.85,1.,panoUV.y));
 // Just below the backdrop's base the reflected ray meets the dark, wet shore, not open sky.
 float shoreBand=1.-smoothstep(-.004,.012,panoUV.y);
 vec2 pv=vec2(panoUV.x,clamp(panoUV.y,.006,.994));
 vec3 distant=texture2D(lakePanorama,pv).rgb*.5+texture2D(lakePanorama,pv+vec2(.004,.003)).rgb*.25+texture2D(lakePanorama,pv-vec2(.004,.003)).rgb*.25;
 distant*=1.-.35*shoreBand;
 vec3 directional=mix(mix(skyReflection,distant,panoWeight),mix(vec3(.30,.41,.55),vec3(.33,.37,.38),londonLight),river);
 float realMirror=reflectionValidity*mix(.80,.94,river);
 vec3 mirror=mix(directional,reflectionSample,realMirror)*mix(vec3(.72,.84,.87),vec3(.76,.80,.79),river);
 float fr=clamp(reflectance*mix(1.,1.35,river),.0204,.95);
 vec3 albedo=mix(transmission,mirror,fr);`)
  .replace('vec3 outgoingLight = albedo;',`vec3 outgoingLight=mix(mix(albedo,vec3(.57,.61,.58),clamp(boatFoam,0.,.37)),vec3(.60,.77,.74),wakeEffect.z*.55)+specularLight*mix(.18,.085,river);
 vec3 halfDir=normalize(eyeDirection+sunDirection);
 float nh=max(0.,dot(surfaceNormal,halfDir));
 float sparkle=(1.3*pow(nh,330.)+.30*pow(nh,105.))*max(0.,dot(surfaceNormal,sunDirection));
 outgoingLight+=sunColor*sparkle*mix(.40,.125,river);
 float covered=(1.-smoothstep(max(0.,bridgeShade.y-2.0),bridgeShade.y+3.1,abs(worldPosition.z-bridgeShade.x)))*step(.1,bridgeShade.y);
 outgoingLight*=mix(1.,.51,covered);`)
  .replace('gl_FragColor = vec4( outgoingLight, alpha );',`// Side wakes generated in boat-local coordinates, with animated world advection.
   float localZ=hullPoint.z;
   float halfW=0.70*pow(max(0.0,sin(3.14159265*clamp(localZ/4.5,0.0,1.0))),0.56);
   float d=abs(hullPoint.x)-halfW;
   float along=smoothstep(-2.0,0.0,localZ)*(1.0-smoothstep(3.3,4.5,localZ));
   float wakeDist=(d-.12)/.13;
   float wake=exp(-wakeDist*wakeDist)*along*(.4+.6*sin(localZ*13.0+time*4.0)*sin(localZ*13.0+time*4.0));
   outgoingLight=mix(outgoingLight,vec3(.32,.56,.55),clamp(wake*rowSpeed*.17,0.0,.14));
   gl_FragColor = vec4( outgoingLight, alpha );`);}

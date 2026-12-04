// Metres. This coordinate system is exclusive to the 3D scene.
export const HULL={length:4.5,beam:1.4,depth:.70};
export function half(z){return .70*Math.pow(Math.max(0,Math.sin(Math.PI*Math.max(0,Math.min(1,z/4.5)))),.56)}
export function rim(z){return .39+.11*Math.pow(Math.abs(2*z/4.5-1),3)}
export const pivot=side=>[side*(half(2.75)-.012),rim(2.75)+.055,2.75];
export const shaft={inboard:.59,bladeRoot:1.18,bladeLength:.49,center:1.425};
export function hullHalfWidthAtY(z,y=0){const h=(rim(z)-.018-y)/HULL.depth;return 1.018*half(z)*Math.sqrt(Math.max(0,1-h*h));}
export function bladeCamber(x,y){const t=Math.max(0,Math.min(1,x/shaft.bladeLength));return Math.sin(Math.PI*t)*(.009+.013*(y/.106)**2);}
export function oar(side,p){const q=pivot(side),angle=p.angle*.72,dy=(p.height-q[1])/shaft.center,h=Math.sqrt(1-dy*dy);
// The outboard part of the oar must lead the inboard handle visually: at the catch the blade sits further ahead,
// then sweeps back during the drive. A previous sign inversion mirrored this motion and made the stroke look reversed.
const axis=[side*Math.cos(angle)*h,dy,Math.sin(angle)*h];const at=t=>q.map((v,i)=>v+axis[i]*t);return {pivot:q,axis,at,tip:at(shaft.bladeRoot),center:at(shaft.center),handle:at(-shaft.inboard)};}
export const waterMask=`vec3 hullPoint=(boatInverse*vec4(worldPosition.xyz,1.)).xyz;
float hz=hullPoint.z;float fraction=clamp(hz/4.5,0.,1.);float hullWidth=.70*pow(max(0.,sin(3.14159265*fraction)),.56);float rimHeight=.39+.11*pow(abs(2.*fraction-1.),3.);float hy=(rimHeight-.018-hullPoint.y)/.70;float waterWidth=1.018*hullWidth*sqrt(max(0.,1.-hy*hy));
if(hz>-.025 && hz<4.525 && abs(hullPoint.x)<waterWidth+.002)discard;`;

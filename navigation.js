/* Shared physical scene coordinates, in metres; also used by the compatible renderer. */
(function(root){
 const length=3200;
 const halfWidth=z=>.64*Math.pow(Math.max(0,Math.sin(Math.PI*(z+1)/9.55)),.58);
 const waterExcluded=(x,y,z)=>z>=0&&z<=8.5&&Math.abs(.25-y)<.66&&Math.abs(x)<halfWidth(z)*Math.sqrt(1-((.25-y)/.66)**2)-.006;
 const shore=(z,side=1)=>{const a=z*Math.PI*2/length;return (side<0?610:780)+150*Math.sin(a+(side<0?.7:-.4))+80*Math.cos(2*a+(side<0?.5:1.4))+35*Math.sin(4*a+side*.8)+11*Math.sin(9*a+side*.6);};
 const wrap=x=>((x%length)+length)%length;
 // FTMS can provide speed and cadence independently. Use cadence only when pace is unavailable.
 const visualSpeed=(speed,cadence)=>Number.isFinite(speed)&&speed>0?speed:Number.isFinite(cadence)&&cadence>0?cadence*.22:0;
 class Journey{
  constructor(){this.distance=0;this.speed=0}
  update(dt,running,kmh){dt=Math.max(0,Math.min(.25,Number(dt)||0));const target=running?Math.max(0,Math.min(25,Number(kmh)||0))/3.6:0;
   if(!running){this.speed=0;return 0}const before=this.speed;this.speed+=(target-this.speed)*(1-Math.exp(-dt*3));const delta=(before+this.speed)*.5*dt;this.distance+=delta;return delta}
 }
 // The inverse boat matrix also accounts for the small roll/bob: the water stays outside the hull.
 const waterMaskShader=`vec3 hullPoint = (boatInverse * vec4(worldPosition.xyz, 1.0)).xyz;
 float hullZ = hullPoint.z;
 float hullHeight = (0.25 - hullPoint.y) / 0.66;
 if (hullZ >= 0.0 && hullZ <= 8.5 && abs(hullHeight) < 1.0) {
  float hullWidth = 0.64 * pow(max(0.0, sin(3.14159265359 * (hullZ + 1.0) / 9.55)), 0.58);
  if (abs(hullPoint.x) < hullWidth * sqrt(1.0 - hullHeight * hullHeight) - 0.006) discard;
 }`;
 root.VogataWorld={length,halfWidth,waterExcluded,shore,wrap,Journey,visualSpeed,waterMaskShader};
 if(typeof module!=='undefined')module.exports=root.VogataWorld;
})(typeof window==='undefined'?globalThis:window);

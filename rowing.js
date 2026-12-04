/* Geometry and timing shared by the renderer and physical-motion checks. */
(function(root){
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 function pose(phase,active=true){
  const p=((phase%1)+1)%1;let sweep,height,feather,drive;
  if(!active)return {sweep:.12,height:.19,feather:Math.PI/2,drive:false,angle:.68-1.3*.12};
  if(p<.07){sweep=0;height=.19-.30*smooth(p/.07);feather=0;drive=true}
  else if(p<.42){sweep=smooth((p-.07)/.35);height=-.11;feather=0;drive=true}
  else if(p<.51){sweep=1;height=-.11+.30*smooth((p-.42)/.09);feather=Math.PI/2*smooth((p-.44)/.07);drive=false}
  else if(p<.94){sweep=1-smooth((p-.51)/.43);height=.19;feather=Math.PI/2;drive=false}
  else{sweep=0;height=.19;feather=Math.PI/2*(1-smooth((p-.94)/.06));drive=false}
  return {sweep,height,feather,drive,angle:.68-1.3*sweep};
 }
 function oar(side,p){const pivot=[side*.94,.31,3.9],dy=p.height-pivot[1],outLength=2.05;
  const horizontal=Math.sqrt(outLength*outLength-dy*dy);
  const axis=[side*Math.cos(p.angle)*horizontal/outLength,dy/outLength,Math.sin(p.angle)*horizontal/outLength];
  const at=t=>pivot.map((v,i)=>v+axis[i]*t);
  return {pivot,axis,tip:at(outLength),handle:at(-1.02),at,outLength};
 }
 function splitWater(poly,below){
  let out=[];for(let i=0;i<poly.length;i++){let a=poly[i],b=poly[(i+1)%poly.length],ina=below?a[1]<=0:a[1]>=0,inb=below?b[1]<=0:b[1]>=0;
   if(ina)out.push(a);if(ina!==inb){let t=-a[1]/(b[1]-a[1]);out.push(a.map((v,j)=>v+(b[j]-v)*t))}
  }return out;
 }
 root.RowingGeometry={pose,oar,splitWater,smooth};if(typeof module!=='undefined')module.exports=root.RowingGeometry;
})(typeof window==='undefined'?globalThis:window);

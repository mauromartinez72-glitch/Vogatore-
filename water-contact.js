// Local water disturbance model, metre/second units; world coordinates advect with the boat.
export const CONTACT_LIMIT=24;
export class WaterContact {
 constructor(random=Math.random){this.random=random;this.samples=[];this.drops=[];this.prev=[null,null];this.acc=[0,0];this.serial=0;this.drain=[0,0];this.dripAcc=[0,0];}
 update(dt,advance,blades,active=true){
  dt=Math.max(0,Math.min(.1,dt));
  for(const s of this.samples){s.age+=dt;s.z-=advance;}
  this.samples=this.samples.filter(s=>s.age<2.4);
  for(const d of this.drops){d.age+=dt;d.z-=advance;d.vy-=9.81*dt;const drag=Math.exp(-1.6*dt);d.vx*=drag;d.vz*=drag;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;}
  this.drops=this.drops.filter(d=>d.y>0&&d.age<1.1);
  blades.forEach((b,i)=>{
   const old=this.prev[i];this.prev[i]={...b};
   if(!old||!dt)return;
   const vx=((b.cx??b.x)-(old.cx??old.x))/dt,vz=((b.cz??b.z)-(old.cz??old.z)+advance)/dt,vy=(b.y-old.y)/dt;
   const speed=Math.hypot(vx,vz),wet=active&&b.wet>.05,was=active&&old.wet>.05;
   const entry=wet&&!was,exit=!wet&&was;
   if(exit)this.drain[i]=.42;
   if(wet)this.acc[i]+=dt;else this.acc[i]=0;
   if(entry||exit||(wet&&this.acc[i]>=.115&&speed>.15)){
    this.acc[i]=0;const p=exit?old:b;
    const mag=Math.max(.08,Math.min(1.0,(p.wet*speed+Math.abs(vy)*.26+(entry?.2:0))*.46));
    let dx=vx,dz=vz;const norm=Math.hypot(dx,dz);if(norm>.01){dx/=norm;dz/=norm;}else{dx=i?-1:1;dz=0;}
    this.samples.push({x:p.x,z:p.z,age:0,mag,dx,dz,stretch:Math.min(2.0,.65+speed*.4),id:++this.serial});
    if(this.samples.length>CONTACT_LIMIT)this.samples.splice(0,this.samples.length-CONTACT_LIMIT);
    // Spray only while the blade really crosses or drives through the surface; no random events on still water.
    const count=Math.min(30,Math.ceil((entry||exit?24:9)*mag+3));
    for(let k=0;k<count;k++){const r=this.random,spread=(r()-.5)*.20,along=(r()-.5)*.38;
     this.drops.push({x:p.x+spread*dz+along*dx,z:p.z-spread*dx+along*dz,y:.018+r()*.035,
      vx:dx*(.16+speed*.24)+dz*(r()-.5)*.7,vz:dz*(.16+speed*.24)-dx*(r()-.5)*.7,
      vy:.18+r()*(entry?1.65:exit?1.05:.48)*mag,age:0,radius:.0012+Math.pow(r(),2)*.0036});
    }
    if(this.drops.length>220)this.drops.splice(0,this.drops.length-220);
   }
   if(this.drain[i]>0){this.drain[i]=Math.max(0,this.drain[i]-dt);this.dripAcc[i]+=dt;
    if(this.dripAcc[i]>=.055&&b.minY>0){this.dripAcc[i]=0;const r=this.random;
     this.drops.push({x:b.lowX??b.cx??b.x,z:b.lowZ??b.cz??b.z,y:Math.max(.008,b.minY),vx:vx*.12,vy:-.04+r()*.06,vz:vz*.12,age:0,radius:.0012+r()*.0018});
     if(this.drops.length>220)this.drops.splice(0,this.drops.length-220);
    }
   }
  });
 }
 // A fish impact shares the bounded water disturbance pool; it never changes workout data.
 impact(position,velocity,strength=.3){
  const mag=Math.max(.05,Math.min(1,strength));
  this.samples.push({x:position.x,z:position.z,age:0,mag,dx:1,dz:0,stretch:1,id:++this.serial});
  if(this.samples.length>CONTACT_LIMIT)this.samples.splice(0,this.samples.length-CONTACT_LIMIT);
  for(let i=0;i<18;i++){const a=this.random()*Math.PI*2,r=.02+this.random()*.08,speed=.25+this.random()*.6;
   this.drops.push({x:position.x+Math.cos(a)*r,z:position.z+Math.sin(a)*r,y:.025,vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:.3+this.random()*(.8+mag),age:0,radius:.0012+this.random()*.0036});
  }
  if(this.drops.length>220)this.drops.splice(0,this.drops.length-220);
 }
 writeUniforms(points,directions){for(let i=0;i<CONTACT_LIMIT;i++){const s=this.samples[i];if(s){points[i].set(s.x,s.z,s.age,s.mag);directions[i].set(s.dx,s.dz,s.stretch,0);}else{points[i].set(0,0,0,0);directions[i].set(1,0,1,0);}}}
}
export const contactGLSL=`
#define CONTACT_LIMIT 24
uniform vec4 strokePoints[CONTACT_LIMIT];
uniform vec4 strokeDirections[CONTACT_LIMIT];
// Each wake is an advected, anisotropic, damped wave packet, with a short-lived turbulent core.
vec3 bladeWake(vec2 p){
 if(abs(p.x)>6.5 || p.y>8.0 || p.y< -20.0)return vec3(0.0);
 vec2 slope=vec2(0.0);float foam=0.0;
 for(int i=0;i<CONTACT_LIMIT;i++){
  vec4 s=strokePoints[i];if(s.w<=0.0)continue;
  vec4 dir=strokeDirections[i];vec2 axis=dir.xy,side=vec2(-axis.y,axis.x);
  vec2 q=p-s.xy;vec2 e=vec2(dot(q,axis)/dir.z,dot(q,side));float r=length(e);
  float age=s.z;float front=.07+.49*age;float width=.085+.095*age;
  if(r>front+width*3.0)continue;
  float x=(r-front)/width;float envelope=exp(-x*x)*exp(-1.45*age)*s.w;
  float phase=27.0*(r-front);float radial=envelope*(27.0*cos(phase)-2.0*x/width*sin(phase))*.008;
  vec2 grad=(axis*(e.x/dir.z)+side*e.y)/max(r,.025);slope+=radial*grad;
  float core=exp(-dot(e,e)/(.012+.028*age));
  float grit=.48+.31*sin(dot(p,vec2(103.,79.))+age*18.0)*sin(dot(p,vec2(67.,-117.))-age*11.0)+.21*sin(dot(p,vec2(-141.,91.))+age*9.0);
  float lace=exp(-pow((r-front*.62)/max(.045,width*.55),2.0))*smoothstep(.28,.80,grit);
  foam+=(core*.58+lace*.42)*grit*exp(-3.7*age)*s.w*.69;
 }
 return vec3(clamp(slope,vec2(-.45),vec2(.45)),clamp(foam,0.0,.55));
}
`;

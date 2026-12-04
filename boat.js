/* Projected, shaded 3D rowing shell. Real water-plane clipping for submerged blades. */
(()=>{
 const canvas=document.getElementById('boat'),ctx=canvas.getContext('2d'),G=RowingGeometry;
 const waterline=0;let W=1,H=1,DPR=1,time=0,last=0;
 let faces=[],strokes=[],ripples=[],drops=[],lastTrail=0,wasWet=false;
 let smoothed={angle:.524,height:.19,feather:Math.PI/2,drive:false};
 const materials={hull:[220,229,224],hullShade:[157,177,176],interior:[155,148,129],wood:[224,235,241],deck:[231,240,248],dark:[33,48,47],metal:[167,188,186],carbon:[37,57,60],grip:[56,64,61],mint:[13,86,176]};
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 function project(p){const depth=Math.max(.5,p[2]+2.5);return [W*.5+p[0]*W*.78/depth,H*.565+(1.25-p[1])*H*1.17/depth]}
 function transformed(p){const roll=Math.sin(time*.83)*.004,bob=Math.sin(time*1.37)*.008;return [p[0]*Math.cos(roll)-p[1]*Math.sin(roll),p[1]*Math.cos(roll)+p[0]*Math.sin(roll)+bob,p[2]]}
 function normal(points){const a=points[0],b=points[1],c=points[2];const u=b.map((v,i)=>v-a[i]),v=c.map((x,i)=>x-a[i]);let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...n)||1;return n.map(v=>v/len)}
 function polygon(points,color,options={}){if(points.length<3)return;faces.push({points,color,...options,z:points.reduce((s,p)=>s+p[2],0)/points.length})}
 function line(points,color,width=1,alpha=1,layer=2){strokes.push({points,color,width,alpha,layer,z:points.reduce((s,p)=>s+p[2],0)/points.length})}
 function tube(a,b,r,color,sides=8){const u=b.map((v,i)=>v-a[i]),len=Math.hypot(...u);if(!len)return;const n=u.map(v=>v/len);let v=Math.abs(n[1])<.9?[n[2],0,-n[0]]:[1,0,0];const vl=Math.hypot(...v);v=v.map(x=>x/vl);const q=[n[1]*v[2]-n[2]*v[1],n[2]*v[0]-n[0]*v[2],n[0]*v[1]-n[1]*v[0]];
  const ring=(p,i)=>p.map((x,j)=>x+r*(Math.cos(i/sides*Math.PI*2)*v[j]+Math.sin(i/sides*Math.PI*2)*q[j]));
  for(let i=0;i<sides;i++)polygon([ring(a,i),ring(b,i),ring(b,i+1),ring(a,i+1)],color);polygon(Array.from({length:sides},(_,i)=>ring(b,i)),color)
 }
 const half=z=>.70*Math.pow(Math.max(0,Math.sin(Math.PI*(z+1)/9.55)),.58);
 function hull(){
  for(let z=0;z<8.5;z+=.25){const end=Math.min(8.5,z+.25),a=half(z),b=half(end);
   for(const s of [-1,1]){
    polygon([[s*a,.25,z],[s*b,.25,end],[s*b*.84,-.12,end],[s*a*.84,-.12,z]],materials.hull,{layer:0});
    polygon([[s*a*.84,-.12,z],[s*b*.84,-.12,end],[s*b*.28,-.43,end],[s*a*.28,-.43,z]],materials.hullShade,{wet:true,layer:0});
    polygon([[s*a*.988,.12,z],[s*b*.988,.12,end],[s*b*.965,.065,end],[s*a*.965,.065,z]],materials.mint,{layer:0});
    polygon([[s*(a-.065),.24,z],[s*(b-.065),.24,end],[s*(b-.105),-.10,end],[s*(a-.105),-.10,z]],materials.interior,{layer:1});
    polygon([[s*(a+.012),.265,z],[s*(b+.012),.265,end],[s*(b-.08),.285,end],[s*(a-.08),.285,z]],materials.wood);
    line([[s*(a-.018),.287,z],[s*(b-.018),.287,end]],[229,194,145],.8,.6);
   }
   if(z>=5.5){polygon([[-a+.07,.242,z],[a-.07,.242,z],[b-.07,.242,end],[-b+.07,.242,end]],materials.deck,{layer:1});
    for(let strip=-4;strip<=4;strip++){let f=strip/5;line([[f*(a-.09),.245,z],[f*(b-.09),.245,end]],[104,69,37],.7,.55,1)}
   }
  }
  for(let z=1.0;z<5.5;z+=.25){const a=half(z)-.12,b=half(z+.25)-.12;
   polygon([[-a,-.13,z],[a,-.13,z],[b,-.13,z+.25],[-b,-.13,z+.25]],[117,85,50],{layer:1});
   for(let x=-.50;x<.51;x+=.125){if(Math.abs(x)<a&&Math.abs(x)<b){line([[x,-.125,z],[x,-.125,z+.25]],[61,52,37],1,.65,1);line([[x+.015,-.12,z],[x+.015,-.12,z+.25]],[188,148,99],.65,.4,1)}}
  }
  // Sliding-seat rails, padded rowing seat and raised foot stretcher.
  for(const x of [-.20,.20])tube([x,-.075,1.6],[x,-.075,3.65],.018,materials.metal);
  const benchZ=2.65,seatW=.47;polygon([[-seatW,.05,benchZ-.20],[seatW,.05,benchZ-.20],[seatW,.05,benchZ+.19],[-seatW,.05,benchZ+.19]],materials.dark);
  polygon([[-seatW,.05,benchZ-.20],[seatW,.05,benchZ-.20],[seatW,-.025,benchZ-.20],[-seatW,-.025,benchZ-.20]],[20,34,32]);
  line([[-.36,.053,benchZ-.13],[.36,.053,benchZ-.13]],[99,121,113],1,.5);
  polygon([[-.45,-.12,4.6],[.45,-.12,4.6],[.42,.15,4.97],[-.42,.15,4.97]],[98,116,111]);
  for(const x of [-.23,.23]){
   polygon([[x-.115,-.06,4.68],[x+.115,-.06,4.68],[x+.09,.14,4.95],[x-.09,.14,4.95]],[29,46,45]);
   line([[x-.12,.035,4.82],[x+.12,.035,4.82]],[173,183,168],3,.9);
  }
  // Bow fitting: a small stainless cleat and mooring eye.
  tube([-.12,.29,7.13],[.12,.29,7.13],.021,materials.metal);
  for(const x of [-.065,.065])tube([x,.245,7.13],[x,.32,7.13],.016,materials.metal);
  line([[0,.27,5.56],[0,.27,8.47]],[241,211,169],.8,.6);
  for(const s of [-1,1]){
   const p=[s*.94,.31,3.9];tube([s*(half(3.6)-.025),.26,3.47],p,.024,materials.metal);tube([s*(half(4.3)-.025),.26,4.40],p,.024,materials.metal);
   tube([p[0],.25,p[2]],[p[0],.40,p[2]],.031,materials.metal);
  }
 }
 function blade(o,p,side){
  const axis=o.axis,axisHorizontal=[side*Math.cos(p.angle),0,Math.sin(p.angle)];
  const widthVector=[-side*Math.sin(p.angle)*Math.sin(p.feather),Math.cos(p.feather),Math.cos(p.angle)*Math.sin(p.feather)];
  const cross=[axisHorizontal[1]*widthVector[2]-axisHorizontal[2]*widthVector[1],axisHorizontal[2]*widthVector[0]-axisHorizontal[0]*widthVector[2],axisHorizontal[0]*widthVector[1]-axisHorizontal[1]*widthVector[0]];
  function point(u,v){const t=u/.54,profile=.13*(.48+.52*Math.sin(Math.PI*clamp(t*.9+.12,0,1)));const concave=.022*(1-v*v)*Math.sin(t*Math.PI);return o.tip.map((x,j)=>x+axisHorizontal[j]*u+widthVector[j]*v*profile+cross[j]*concave)}
  for(let i=0;i<7;i++)for(let j=0;j<4;j++){
   const u=i*.54/7,v=-1+j*.5,poly=[point(u,v),point(u+.54/7,v),point(u+.54/7,v+.5),point(u,v+.5)];
   const color=i>=5?materials.mint:materials.carbon;
   let dry=G.splitWater(poly,false),wet=G.splitWater(poly,true);if(dry.length>=3)polygon(dry,color);if(wet.length>=3)polygon(wet,mix(color,[48,111,116],.61),{wet:true});
  }
  for(const edge of [-1,1]){const pts=[];for(let i=0;i<=7;i++)pts.push(point(i*.54/7,edge));line(pts,[173,196,186],.65,.46)}
  // Waterline follows the actual intersection of the squared blade with y=0.
  if(p.height<.08&&p.feather<.7){const center=o.tip.map((x,i)=>x+axisHorizontal[i]*.25);center[1]=0;
   line([[center[0]-axisHorizontal[0]*.22,0,center[2]-axisHorizontal[2]*.22],[center[0]+axisHorizontal[0]*.25,0,center[2]+axisHorizontal[2]*.25]],[216,241,232],1.4,.70)
  }
  return o.tip.map((v,i)=>v+axisHorizontal[i]*.30);
 }
 function oars(p){let centers=[];
  for(const s of [-1,1]){const o=G.oar(s,p);
   // Hollow carbon shafts with a varnished inboard section and rubber grips.
   tube(o.at(-.90),o.at(.23),.022,materials.wood);
   tube(o.at(.23),o.at(o.outLength),.018,[42,60,61]);
   tube(o.at(-1.02),o.at(-.78),.029,materials.grip);
   tube(o.at(-.10),o.at(.10),.041,[24,43,42]);
   tube(o.at(.10),o.at(.145),.045,[183,169,116]);
   const c=blade(o,p,s);centers.push(c);
   // Oarlock pins and the upper retaining gate are visible above the loom.
   line([[s*.94-.045,.36,3.88],[s*.94-.045,.43,3.88],[s*.94+.045,.43,3.88],[s*.94+.045,.36,3.88]],[172,194,184],2,.9);
   const reflected=[o.handle,o.pivot,o.tip].map(q=>[q[0],-Math.max(.03,q[1]),q[2]]);line(reflected,[61,89,88],3,.18,-1)
  }return centers;
 }
 function drawFace(f){const points=f.points.map(transformed);const n=normal(points);let light=.68+.32*Math.abs(n[0]*.35+n[1]*.85-n[2]*.35);if(f.wet)light*=.91;
  const col=f.color.map(v=>Math.round(clamp(v*light,0,255)));ctx.beginPath();points.forEach((p,i)=>{let [x,y]=project(p);if(f.wet){x+=Math.sin(y*.11+time*2)*.7;y+=Math.cos(x*.03+time)*.4}if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.closePath();ctx.fillStyle=`rgb(${col.join(',')})`;ctx.fill();
  if(f.wet){ctx.fillStyle='rgba(37,101,112,.13)';ctx.fill()}
 }
 function drawLine(l){ctx.save();ctx.globalAlpha=l.alpha;ctx.strokeStyle=`rgb(${l.color.join(',')})`;ctx.lineWidth=l.width*Math.max(.7,Math.min(1.3,W/700));ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();l.points.forEach((p,i)=>{const [x,y]=project(transformed(p));if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.stroke();ctx.restore()}
 const noise=n=>{let x=Math.sin(n*73.13)*43758.545;return x-Math.floor(x)};
 function splash(centers,enter){centers.forEach((c,s)=>{for(let i=0;i<(enter?11:7);i++){let seed=i+s*41+time*37;drops.push({x:c[0],y:.025,z:c[2],vx:(noise(seed)-.5)*.65,vy:(enter?.8:.5)+noise(seed+1)*.65,vz:(noise(seed+2)-.5)*.7,life:.7+noise(seed+3)*.3,age:0,r:.008+noise(seed+4)*.011})}})}
 function ring(x,z){ripples.push({x,z,age:0,life:1.9,r:.045});if(ripples.length>70)ripples.shift()}
 function waterEffects(dt,centers,p,active,speed){
  const immersed=active&&p.height<.025;const wet=immersed&&p.drive;
  if(!active)wasWet=false;
  if(immersed!==wasWet&&active){splash(centers,immersed);centers.forEach(c=>ring(c[0],c[2]));wasWet=immersed}
  if(wet&&time-lastTrail>.13){lastTrail=time;centers.forEach(c=>{ring(c[0],c[2]);ring(c[0]*.985,c[2]+.06)})}
  ripples=ripples.filter(r=>r.age<r.life);for(const r of ripples){r.age+=dt;r.z-=speed/3.6*dt*.42;r.r+=dt*.22;ctx.beginPath();for(let i=0;i<=30;i++){let a=i/30*Math.PI*2;const [x,y]=project([r.x+Math.cos(a)*r.r,0,r.z+Math.sin(a)*r.r*.8]);if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.strokeStyle=`rgba(202,234,224,${.35*(1-r.age/r.life)})`;ctx.lineWidth=.8;ctx.stroke()}
  // Hull contact shadow and the two fine bow waves.
  const c=project([0,0,4.6]);ctx.save();ctx.translate(c[0],c[1]+4);ctx.scale(W*.080,H*.041);const shadow=ctx.createRadialGradient(0,0,.05,0,0,1);shadow.addColorStop(0,'#062b3a65');shadow.addColorStop(1,'#062b3a00');ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
  if(active)for(const s of [-1,1]){ctx.beginPath();for(let i=0;i<=22;i++){let a=i/22;const [x,y]=project([s*(.08+a*.62),0,8.5-a*3.1]);if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y+Math.sin(a*15-time*2)*1.5)}ctx.strokeStyle='#cfe6db33';ctx.lineWidth=1.1;ctx.stroke()}
 }
 function drawDrops(dt){drops=drops.filter(d=>d.age<d.life&&d.y>=0);for(const d of drops){d.age+=dt;d.x+=d.vx*dt;d.z+=d.vz*dt;d.vy-=9.81*dt;d.y+=d.vy*dt;if(d.y<0){ring(d.x,d.z);continue}const a=project([d.x,d.y,d.z]),b=project([d.x-d.vx*.035,d.y-d.vy*.035,d.z-d.vz*.035]);ctx.strokeStyle=`rgba(224,246,240,${.6*(1-d.age/d.life)})`;ctx.lineWidth=Math.max(.7,W*d.r/(d.z+2.5)*.7);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}}
 const journey=new VogataWorld.Journey();
 function drawBanks(distance){
  const points=(poly,color)=>{ctx.beginPath();poly.forEach((p,i)=>{const q=project(p);if(i)ctx.lineTo(...q);else ctx.moveTo(...q)});ctx.closePath();ctx.fillStyle=color;ctx.fill()};
  // Perspective shore strips, fixed in world coordinates, move past the same way as the 3D banks.
  for(let z=1100;z>1;z-=8)for(const side of [-1,1]){const z0=Math.max(1,z-8),a=VogataWorld.shore(z+distance),b=VogataWorld.shore(z0+distance);
   points([[side*a,.14,z],[side*(a+160),31,z],[side*(b+160),31,z0],[side*b,.14,z0]],'#526448');
   points([[side*(a-.5),.08,z],[side*(a+3),.8,z],[side*(b+3),.8,z0],[side*(b-.5),.08,z0]],'#96998a');
  }
  const start=Math.floor(distance/19)*19;
  for(let n=55;n>=0;n--){const worldZ=start+n*19,z=worldZ-distance;if(z<1)continue;for(const side of [-1,1]){const x=side*(VogataWorld.shore(worldZ)+4+noise(n+Math.floor(start/19))*7),height=5+noise(worldZ+13)*5,w=2.1;points([[x-.18,0,z],[x+.18,0,z],[x+.18,height*.7,z],[x-.18,height*.7,z]],'#655a45');
   const q=project([x,height*.68,z]),top=project([x,height,z]),edge=project([x+w,height*.68,z]);ctx.fillStyle=side<0?'#456140':'#526b42';ctx.beginPath();ctx.ellipse(q[0],q[1],Math.abs(edge[0]-q[0]),Math.abs(q[1]-top[1]),0,0,Math.PI*2);ctx.fill();
  }}
 }
 function resize(){W=innerWidth;H=innerHeight;DPR=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0)}
 addEventListener('resize',resize);resize();
 // Called by the lake renderer, so cadence and camera phases share a single clock.
 hull();const staticFaces=faces.slice(),staticStrokes=strokes.slice();faces=[];strokes=[];
 window.renderRowingBoat=(ms,phase,state)=>{
  time=ms/1000;const dt=last?Math.min(.05,(ms-last)/1000):1/60;last=ms;
  const active=state.running&&state.cadence>0;let target=G.pose(phase,active);
  if(active&&state.cameraMode&&state.motion&&Date.now()-state.motionAt<700&&state.motion.calibrated&&state.motion.quality>.15){const drive=state.motion.direction<0;const sweep=1-state.motion.position;target={angle:.68-1.3*sweep,height:drive?-.11:.19,feather:drive?0:Math.PI/2,drive,sweep}}
  const ease=1-Math.exp(-dt*16);for(const k of ['angle','height','feather'])smoothed[k]+=(target[k]-smoothed[k])*ease;smoothed.drive=target.drive;
  journey.update(dt,state.running,state.visualSpeed??state.speed);ctx.clearRect(0,0,W,H);drawBanks(journey.distance);faces=staticFaces.slice();strokes=staticStrokes.slice();const centers=oars(smoothed);window.VogataSound?.immersion(smoothed.height<0,active);
  waterEffects(dt,centers,smoothed,active,state.speed||0);
  const items=[...faces.map(f=>({z:f.z,layer:f.layer??2,face:f})),...strokes.map(l=>({z:l.z,layer:l.layer??2,line:l}))].sort((a,b)=>(a.layer-b.layer)||(b.z-a.z));
  for(const item of items){if(item.face)drawFace(item.face);else drawLine(item.line)}
  drawDrops(dt);
 };
})();

(()=>{
 const audio=window.VogataSound;
 if(!audio)return;
 const url=new URL('media/engine.mp3',document.currentScript.src);
 let ctx,load,buffer,playing=false,uptime=0,revision=0;
 const engines=[];
 const rate=.065;
 const baseEnable=audio.enable.bind(audio);
 audio.enable=async enabled=>{
  const intent=++revision;
  const start=enabled!==false;
  if(start){
   try{
    if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();
    ctx.resume().catch(()=>{});
    if(!load)load=fetch(url).then(response=>{
     if(!response.ok)throw Error('Registrazione del motore non disponibile');
     return response.arrayBuffer();
    }).then(data=>ctx.decodeAudioData(data)).then(data=>buffer=data).catch(()=>{load=null;});
   }catch{}
  }else pause();
  const result=await baseEnable(enabled);
  if(intent===revision){
   playing=result;
   if(!playing&&ctx?.state==='running')ctx.suspend().catch(()=>{});
  }
  return result;
 };
 function pause(){
  playing=false;
  uptime=0;
  if(ctx?.state==='running')ctx.suspend().catch(()=>{});
 }
 document.addEventListener('visibilitychange',()=>{
  if(!ctx)return;
  if(document.hidden)ctx.suspend().catch(()=>{});
  else if(playing)ctx.resume().catch(()=>{});
 });
 let master;
 function voice(i){
  if(engines[i])return engines[i];
  if(!master){master=ctx.createGain();master.gain.value=.5;master.connect(ctx.destination);}
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),panner=ctx.createPanner(),gain=ctx.createGain();
  source.buffer=buffer;source.loop=true;
  filter.type='lowpass';filter.frequency.value=1400;
  panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=9;panner.rolloffFactor=1.1;
  gain.gain.value=0;
  source.connect(filter).connect(panner).connect(gain).connect(master);
  source.start(0,(i*.71)%buffer.duration);
  return engines[i]={source,filter,panner,gain,distance:null};
 }
 function position(node,p,time,tau){
  if(node.positionX){
   node.positionX.setTargetAtTime(p.x,time,tau);
   node.positionY.setTargetAtTime(p.y,time,tau);
   node.positionZ.setTargetAtTime(p.z,time,tau);
  }else node.setPosition(p.x,p.y,p.z);
 }
 const setVolume=audio.setVolume.bind(audio);
 let volume=.55;
 audio.setVolume=value=>{
  setVolume(value);volume=Math.max(0,Math.min(1,Number(value)||0));
 };
 audio.traffic=(traffic,ear,forward,up)=>{
  if(!buffer||!playing||ctx.state!=='running')return;
  const t=ctx.currentTime,listener=ctx.listener;
  position(listener,ear,t,.018);
  if(listener.forwardX){
   listener.forwardX.setTargetAtTime(forward.x,t,.018);
   listener.forwardY.setTargetAtTime(forward.y,t,.018);
   listener.forwardZ.setTargetAtTime(forward.z,t,.018);
   listener.upX.setTargetAtTime(up.x,t,.018);
   listener.upY.setTargetAtTime(up.y,t,.018);
   listener.upZ.setTargetAtTime(up.z,t,.018);
  }else listener.setOrientation(forward.x,forward.y,forward.z,up.x,up.y,up.z);
  if(t-uptime<rate)return;
  const dt=uptime?Math.max(rate,t-uptime):rate;
  uptime=t;
  for(let i=0;i<2;i++){
   const motor=traffic[i];
   const audible=motor?.visible;
   const player=audible?voice(i):engines[i];
   if(!player)continue;
   if(!audible){player.gain.gain.setTargetAtTime(0,t,.16);player.distance=null;continue;}
   const p=motor.position;
   const distance=Math.hypot(p.x-ear.x,p.y-ear.y,p.z-ear.z);
   const closing=player.distance===null?0:Math.max(-8,Math.min(8,(player.distance-distance)/dt));
   player.distance=distance;
   position(player.panner,p,t,.045);
   player.source.playbackRate.setTargetAtTime((motor.pitch??1)*343/(343-closing),t,.17);
   player.filter.frequency.setTargetAtTime(460+1600/(1+distance/26),t,.16);
   player.gain.gain.setTargetAtTime(volume*1.04*Math.max(0,Math.min(1,(160-distance)/38)),t,.15);
  }
 };
})();
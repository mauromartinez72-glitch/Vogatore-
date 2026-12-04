/* Real video recordings. Asset provenance and edits: media/audio-sources-P.json. */
(()=>{
 const base=new URL('./media/',document.currentScript.src),detector=new VogataAudioEvents();
 const files=['ambient','birds','entry','entry2','exit','exit2'];
 let ctx,master,ambientGain,birdGain,effectsGain,loading=null,buffers={},on=false,wanted=false,epoch=0,volume=.55,urban=false;
 const loops=new Set(),voices=new Set();
 function setup(){
  if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();
   master=ctx.createGain();master.gain.value=volume;
   const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-3;limiter.knee.value=3;limiter.ratio.value=12;limiter.attack.value=.005;limiter.release.value=.15;master.connect(limiter);limiter.connect(ctx.destination);
   ambientGain=ctx.createGain();ambientGain.gain.value=urban?.13:.30;ambientGain.connect(master);
   birdGain=ctx.createGain();birdGain.gain.value=urban?0:.14;birdGain.connect(master);
   effectsGain=ctx.createGain();effectsGain.gain.value=.90;effectsGain.connect(master);
  }
  if(!loading)loading=Promise.all(files.map(async name=>{const r=await fetch(new URL(name+'.mp3',base));if(!r.ok)throw Error('Registrazione audio non disponibile: '+name);buffers[name]=await ctx.decodeAudioData(await r.arrayBuffer());})).catch(e=>{loading=null;buffers={};throw e;});
 }
 function loop(name,bus){const s=ctx.createBufferSource();s.buffer=buffers[name];s.loop=true;s.connect(bus);s.start();loops.add(s);}
 function stopAll(){for(const s of [...loops,...voices]){try{s.stop();}catch{}try{s.disconnect();}catch{}}loops.clear();voices.clear();}
 async function enable(value=true){
  const ticket=++epoch;wanted=!!value;
  if(!wanted){on=false;stopAll();if(ctx)await ctx.suspend();return false;}
  try{setup();const resumed=ctx.resume(); // Resume within the original user gesture, before waiting for downloads.
   await Promise.all([resumed,loading]);if(ticket!==epoch||!wanted)return false;
   on=true;if(!loops.size){loop('ambient',ambientGain);loop('birds',birdGain);}return true;
  }catch(e){if(ticket===epoch){on=false;wanted=false;stopAll();}throw e;}
 }
 function play(e){
  if(!on||ctx.state!=='running')return;
  const name=e.kind+(e.variant?'2':''),s=ctx.createBufferSource(),gain=ctx.createGain();s.buffer=buffers[name];if(!s.buffer)return;
  s.playbackRate.value=e.rate;gain.gain.value=e.level;const nodes=[gain];
  if(ctx.createStereoPanner){const pan=ctx.createStereoPanner();pan.pan.value=e.pan;s.connect(pan);pan.connect(gain);nodes.push(pan);}else s.connect(gain);
  gain.connect(effectsGain);s.onended=()=>{voices.delete(s);s.disconnect();for(const n of nodes)n.disconnect();};
  if(voices.size>=12){const old=voices.values().next().value;try{old.stop();}catch{}voices.delete(old);}
  voices.add(s);s.start();
 }
 function immersion(input,active,time=performance.now()/1000){for(const e of detector.update(input,active,time))play(e);}
 function tick(phase,state){const active=state.running&&state.cadence>0,p=RowingGeometry.pose(phase,active);immersion(p.height<0,active);}
 function setVolume(v){volume=Math.max(0,Math.min(1,Number(v)||0));if(master)master.gain.setTargetAtTime(volume,ctx.currentTime,.05);}
 document.addEventListener('visibilitychange',()=>{if(ctx){if(document.hidden)ctx.suspend();else if(on)ctx.resume().catch(()=>{});}});
 function setLocation(location){
  urban=location==='thames'||location==='seine';
  if(ctx){
   ambientGain.gain.setTargetAtTime(urban?.13:.30,ctx.currentTime,.25);
   birdGain.gain.setTargetAtTime(urban?0:.14,ctx.currentTime,.25);
  }
 }
 window.VogataSound={enable,tick,immersion,setVolume,setLocation,get enabled(){return wanted},get status(){return wanted&&!on?'loading':on&&ctx?.state==='running'?'on':on?'suspended':'off'}};
})();

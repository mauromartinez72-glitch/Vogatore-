/* Shared by live audio and offline review. Events follow each actual blade's wet fraction. */
(function(root){
 class BladeAudioEvents{
  constructor(){this.wet=[false,false];this.last=[-Infinity,-Infinity];this.serial=0;this.counts=[{entry:0,exit:0},{entry:0,exit:0}];this.clock=-Infinity;}
  update(input,active,time){
   const events=[];if(!Number.isFinite(time))return events;
   if(time<this.clock){this.wet=[false,false];this.last=[-Infinity,-Infinity];}this.clock=time;
   if(!active){this.wet=[false,false];return events;}
   const fractions=Array.isArray(input)?input.map(b=>typeof b==='number'?b:Number(b.wet)||0):[input?1:0,input?1:0];
   for(let side=0;side<2;side++){
    const fraction=Math.max(0,Math.min(1,fractions[side]||0)),before=this.wet[side];
    const after=before?fraction>.02:fraction>=.12;
    if(after!==before){this.wet[side]=after;
     if(time-this.last[side]>=.14){this.last[side]=time;const n=++this.serial;
      const kind=after?'entry':'exit',variant=((this.counts[side][kind]++)+side)%2;
      const projected=Array.isArray(input)?Number(input[side]?.pan):NaN,pan=Number.isFinite(projected)?Math.max(-.85,Math.min(.85,projected)):(side===0?-.68:.68);
      events.push({time,side,kind,variant,pan,level:after?.78:.44,rate:1+.018*Math.sin(n*2.37+side*.7)});
     }
    }
   }
   return events;
  }
 }
 root.VogataAudioEvents=BladeAudioEvents;
})(typeof window==='undefined'?globalThis:window);

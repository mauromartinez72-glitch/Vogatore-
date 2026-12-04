(function(root){
 class StrokeDetector {
 constructor(onStroke){this.onStroke=onStroke;this.reset()}
 reset(){this.low=NaN;this.high=NaN;this.smooth=NaN;this.armed=false;this.last=0;this.intervals=[]}
 update(value,time){if(!Number.isFinite(value))return;this.smooth=Number.isNaN(this.smooth)?value:this.smooth*.7+value*.3;
 if(Number.isNaN(this.low)){this.low=this.high=this.smooth;return}
 this.low=Math.min(this.smooth,this.low+.001);this.high=Math.max(this.smooth,this.high-.001);let range=this.high-this.low;if(range<.10)return;
 const p=(this.smooth-this.low)/range;if(p<.25)this.armed=true;
 if(p>.75&&this.armed){this.armed=false;if(this.last&&time-this.last<800)return;let dt=time-this.last;if(this.last&&dt>=800&&dt<=7500){this.intervals.push(dt);if(this.intervals.length>4)this.intervals.shift()}else this.intervals=[];this.last=time;this.onStroke(time,this.intervals.length?60000/(this.intervals.reduce((a,b)=>a+b)/this.intervals.length):0)}
 }}
 function parseFtms(buffer){try{const b=new DataView(buffer);let i=0;const u8=()=>b.getUint8(i++),u16=()=>{let v=b.getUint16(i,true);i+=2;return v};const f=u16();let cadence=null,strokes=null,distance=null,pace=null;if(!(f&1)){cadence=u8()/2;strokes=u16()}if(f&2)u8();if(f&4)distance=u8()|(u8()<<8)|(u8()<<16);if(f&8)pace=u16();return{cadence,strokes,distance,pace}}catch(e){return null}}
 function heartFreshness(bpm,time,now=Date.now(),source="Samsung Health"){
  if(!Number.isFinite(bpm)||bpm<25||bpm>240||!Number.isFinite(time)||time<=0||time>now+2000)return {state:"none",age:null,show:false};
  const age=Math.max(0,Math.floor((now-time)/1000));
  const delayed=source==="Samsung Health",recent=delayed?10:6,limit=delayed?60:12;
  return {state:age<recent?"recent":age<limit?"delayed":"stale",age,show:age<limit};
 }

 // Real-time sources first; Samsung Health can lag behind by up to a minute.
 const SOURCE_RANK={"Watch Bluetooth":4,"Pulsoid":3,"Galaxy Watch":2,"Wear OS":2,"Samsung Health":1};
 const sourceRank=s=>SOURCE_RANK[s]||2;
 const realtimeSource=s=>s!=="Samsung Health";
 // Rejects impossible jumps (artefacts, lost contact) and rates signal quality 0..1.
 class HeartFilter{
  constructor(){this.reset()}
  reset(){this.value=null;this.at=0;this.pending=null;this.accepted=[];this.rejected=[]}
  push(bpm,time){
   if(!Number.isFinite(bpm)||bpm<30||bpm>230||!Number.isFinite(time))return null;
   if(this.value!=null&&time-this.at<30000){
    const dt=Math.max(1,(time-this.at)/1000),limit=12+6*dt;
    if(Math.abs(bpm-this.value)>limit){
     // A jump is accepted only if a second sample confirms the new level.
     if(this.pending&&Math.abs(this.pending.bpm-bpm)<=10&&time-this.pending.time<8000){this.pending=null}
     else{this.pending={bpm,time};this.rejected.push(time);this.trim(time);return null}
    }else this.pending=null;
   }
   this.value=bpm;this.at=time;this.accepted.push(time);this.trim(time);return bpm;
  }
  trim(now){const cut=now-30000;this.accepted=this.accepted.filter(t=>t>cut);this.rejected=this.rejected.filter(t=>t>cut)}
  quality(now=Date.now()){
   if(!this.at||now-this.at>12000)return 0;
   const a=this.accepted.filter(t=>t>now-30000).length,r=this.rejected.filter(t=>t>now-30000).length;
   const density=Math.min(1,a/15),clean=a+r?a/(a+r):0;
   return Math.max(0,Math.min(1,density*.6+clean*.4-(now-this.at)/30000));
  }
 }
 root.VogataSignals={StrokeDetector,parseFtms,heartFreshness,HeartFilter,sourceRank,realtimeSource};if(typeof module!=='undefined')module.exports=root.VogataSignals;
})(typeof window!=='undefined'?window:globalThis);

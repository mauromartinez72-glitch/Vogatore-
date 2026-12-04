(function(root){
 const rep=(n,list)=>Array.from({length:n},()=>list.map(x=>({...x}))).flat();
 const P={
  free:{name:'Libero',summary:'La durata e il ritmo li scegli tu.',stages:[]},
  fat:{name:'Brucia grassi',summary:'Ritmo continuo in zona 2 con riscaldamento e recupero. Nessuna promessa sul consumo di grassi.',stages:[{name:'Riscaldamento',seconds:300,min:16,max:20,zone:1},{name:'Ritmo continuo',seconds:900,min:20,max:24,zone:2},{name:'Defaticamento',seconds:300,min:16,max:18,zone:1}]},
  cardio:{name:'Cardio',summary:'Vogata continua con una fase centrale più sostenuta in zona 3.',stages:[{name:'Riscaldamento',seconds:300,min:18,max:22,zone:1},{name:'Cardio',seconds:900,min:24,max:28,zone:3},{name:'Defaticamento',seconds:300,min:16,max:20,zone:1}]},
  intervals:{name:'Intervalli',summary:'Blocchi di ritmo in zona 4 alternati a recupero attivo.',stages:[{name:'Riscaldamento',seconds:240,min:16,max:20,zone:1},...rep(5,[{name:'Ritmo',seconds:60,min:24,max:28,zone:4},{name:'Recupero',seconds:120,min:16,max:20,zone:2}]),{name:'Defaticamento',seconds:240,min:16,max:18,zone:1}]},
  recovery:{name:'Recupero',summary:'Una breve sessione a cadenza tranquilla in zona 1.',stages:[{name:'Avvio',seconds:180,min:14,max:18,zone:1},{name:'Vogata tranquilla',seconds:420,min:16,max:20,zone:1},{name:'Rallenta',seconds:180,min:14,max:16,zone:1}]},
  endurance:{name:'Fondo lungo · zona 2',summary:'40 minuti di base aerobica: il battito comanda più della cadenza.',stages:[{name:'Riscaldamento',seconds:300,min:16,max:20,zone:1},{name:'Fondo',seconds:1800,min:18,max:22,zone:2},{name:'Defaticamento',seconds:300,min:16,max:18,zone:1}]},
  pyramid:{name:'Piramide 1-2-3-2-1',summary:'Fasi di ritmo di 1, 2, 3, 2 e 1 minuto, ciascuna seguita da 1 minuto di recupero.',stages:[{name:'Riscaldamento',seconds:300,min:16,max:20,zone:1},...[1,2,3,2,1].flatMap(m=>[{name:'Ritmo '+m+' min',seconds:m*60,min:24,max:28,zone:4},{name:'Recupero',seconds:60,min:16,max:20,zone:2}]),{name:'Defaticamento',seconds:240,min:16,max:18,zone:1}]},
  hiit:{name:'HIIT 20/10',summary:'8 round da 20 secondi forti e 10 lenti, ripetuti 2 volte. Solo se sei già allenato.',stages:[{name:'Riscaldamento',seconds:300,min:16,max:20,zone:1},...rep(8,[{name:'Forte',seconds:20,min:28,max:34,zone:5},{name:'Piano',seconds:10,min:14,max:18}]),{name:'Pausa attiva',seconds:120,min:16,max:18,zone:2},...rep(8,[{name:'Forte',seconds:20,min:28,max:34,zone:5},{name:'Piano',seconds:10,min:14,max:18}]),{name:'Defaticamento',seconds:300,min:16,max:18,zone:1}]},
  m2000:{name:'2000 m',summary:'La distanza classica del canottaggio: 500 m di avvio, 2000 m a ritmo gara, 300 m di rientro.',unit:'m',stages:[{name:'Avvio',meters:500,min:18,max:22,zone:2},{name:'2000 m',meters:2000,min:26,max:32,zone:4},{name:'Rientro',meters:300,min:16,max:20,zone:1}]},
  m6000:{name:'6 km · START→FINISH',summary:'Tutto il percorso sul fiume, dallo START al FINISH, a ritmo costante in zona 3.',unit:'m',stages:[{name:'Primo km',meters:1000,min:18,max:22,zone:2},{name:'Ritmo costante',meters:4500,min:22,max:26,zone:3},{name:'Ultimi 500 m',meters:500,min:24,max:30,zone:4}]},
  custom:{name:'Personalizzato',summary:'Il programma costruito da te.',stages:[]}
 };
 function setCustom(stages){P.custom.stages=(Array.isArray(stages)?stages:[]).map(s=>({name:String(s.name||'Fase').slice(0,30),seconds:Math.max(10,Math.min(7200,Math.round(+s.seconds||60))),min:Math.max(10,Math.min(40,+s.min||18)),max:Math.max(10,Math.min(45,+s.max||22)),zone:+s.zone>=1&&+s.zone<=5?+s.zone:undefined})).filter(s=>s.max>=s.min).slice(0,40)}
 // Distance programs advance with metres, the others with seconds.
 function stage(id,elapsed,meters=0){let p=P[id]||P.free;const dist=p.unit==='m',len=s=>dist?s.meters:s.seconds,total=p.stages.reduce((a,b)=>a+len(b),0),t=Math.max(0,(dist?meters:elapsed)||0);if(!total)return {name:'Ritmo libero',min:null,max:null,total:0,remaining:null,done:false,progress:0,unit:dist?'m':'s'};
  if(t>=total)return {...p.stages.at(-1),name:'Programma completato',total,remaining:0,done:true,progress:1,unit:dist?'m':'s',index:p.stages.length};
  let start=0;for(let i=0;i<p.stages.length;i++){const s=p.stages[i];if(t<start+len(s))return {...s,index:i,total,remaining:start+len(s)-t,done:false,progress:t/total,unit:dist?'m':'s',next:p.stages[i+1]||null};start+=len(s)}
 }
 // Heart-rate zones with the Karvonen reserve method; Tanaka estimate when the maximum is unknown.
 const ZONES=[{n:1,name:'Z1 Recupero',lo:.50,hi:.60,color:'#8fb8c9'},{n:2,name:'Z2 Fondo',lo:.60,hi:.70,color:'#5cc8a0'},{n:3,name:'Z3 Aerobica',lo:.70,hi:.80,color:'#e7cf55'},{n:4,name:'Z4 Soglia',lo:.80,hi:.90,color:'#f39a4c'},{n:5,name:'Z5 Massimale',lo:.90,hi:1,color:'#ef5b5b'}];
 function zones(profile={}){const age=+profile.age,rest=+profile.rest||60;let max=+profile.max;if(!(max>=120&&max<=230)){if(!(age>=10&&age<=100))return null;max=Math.round(208-.7*age)}const r=Math.max(40,Math.min(110,rest)),reserve=max-r;if(reserve<40)return null;return {max,rest:r,estimated:!(+profile.max>=120),list:ZONES.map(z=>({...z,from:Math.round(r+reserve*z.lo),to:Math.round(r+reserve*z.hi)}))}}
 function zoneOf(z,bpm){if(!z||!Number.isFinite(bpm))return 0;if(bpm<z.list[0].from)return 0;for(let i=z.list.length-1;i>=0;i--)if(bpm>=z.list[i].from)return z.list[i].n;return 0}
 function heartPace(z,stage,bpm,live,running){if(!running||!live||!z||!stage||stage.done||!stage.zone)return 'idle';const t=z.list[stage.zone-1];return bpm<t.from?'up':bpm>t.to?'down':'ok'}
 // Calorie estimate (Keytel 2005) with a heart rate, otherwise MET 7 for moderate rowing.
 function calories({seconds,avgHr,weight,age,sex}){const min=seconds/60,w=+weight;if(!(w>=30&&w<=250)||!(min>0))return null;if(avgHr>=60&&+age>=10){const k=sex==='f'?(-20.4022+.4472*avgHr-.1263*w+.074*age)/4.184:(-55.0969+.6309*avgHr+.1988*w+.2017*age)/4.184;if(k>0)return Math.round(k*min)}return Math.round(7*w*min/60)}
 // Translation of the headset, not nodding angle. Experimental cadence estimate.
 class HeadCadence{
  constructor(fn){this.fn=fn;this.reset()}
  reset(){this.samples=[];this.last=0;this.low=false;this.high=false;this.periods=[];this.filtered=null;this.lastInput=0}
  update(z,time){if(!Number.isFinite(z))return;if(time-this.lastInput>1400){this.reset()}this.lastInput=time;this.filtered=this.filtered===null?z:this.filtered*.65+z*.35;this.samples.push([time,this.filtered]);this.samples=this.samples.filter(s=>time-s[0]<6500);if(this.samples.length<20||time-this.samples[0][0]<2400)return;
   const vals=this.samples.map(s=>s[1]).sort((a,b)=>a-b),lo=vals[Math.floor(vals.length*.1)],hi=vals[Math.floor(vals.length*.9)];if(hi-lo<.065)return;let p=(this.filtered-lo)/(hi-lo);
   if(p<.25){if(this.low&&this.high){let dt=time-this.last;if(!this.last||dt>=850){if(this.last&&dt<7500){this.periods.push(dt);if(this.periods.length>5)this.periods.shift()}else this.periods=[];this.last=time;let a=[...this.periods].sort((x,y)=>x-y);this.fn(time,a.length?60000/a[Math.floor(a.length/2)]:0)}this.high=false}this.low=true}if(p>.75&&this.low)this.high=true;
  }
 }
 function pace(guide,rate,live,running){if(!running||!live||guide.done||guide.min==null||!Number.isFinite(rate))return "idle";return rate<guide.min?"up":rate>guide.max?"down":"ok";}
 root.VogataTraining={programs:P,stage,HeadCadence,pace,zones,zoneOf,heartPace,calories,setCustom,ZONES};if(typeof module!=='undefined')module.exports=root.VogataTraining;
})(typeof window==='undefined'?globalThis:window);

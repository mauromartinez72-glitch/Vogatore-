// Vogata VR (Meta Quest): session logic, cockpit panel, heart rate and cadence for the WebXR scene.
import {buildScene} from './scene3d.js';
const T=window.VogataTraining,Sig=window.VogataSignals,$=id=>document.getElementById(id);
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const PLACES={lake:'Lago alpino',seine:'Senna · Parigi',thames:'Tamigi · Londra'};
const fmt=s=>{s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,'0');return h?`${h}:${String(m).padStart(2,'0')}:${x}`:`${m}:${x}`};
const prefs=Object.assign({place:'lake',program:'free',ghost:true,cues:true,auto:true},store.get('vogata-vr-prefs',{}));
let profile=store.get('vogata-profile',{});
const savePrefs=()=>store.set('vogata-vr-prefs',prefs);
if(prefs.program==='custom')T.setCustom(store.get('vogata-custom',[]));

// ---------- Session state ----------
let session=null,running=false,ended=null,ghost=null,stageKey='',lastStrokeAt=0,cadence=0,strokeTimes=[],lastTick=performance.now(),sampleAt=0,autoPaused=false;
const heart={bpm:null,at:0,source:'',filter:new Sig.HeartFilter()};
const zonesNow=()=>T.zones(profile);
const meters=()=>session?(session.source==='FTMS'?session.measuredDistance:session.virtualDistance):0;
const rower={strokes:null,rate:null,rateAt:0,pace:null,paceAt:0,distance:null,device:null};
const useFtms=()=>rower.device&&performance.now()-rower.rateAt<6000;
function rate(){if(useFtms())return rower.rate||0;return performance.now()-lastStrokeAt<6000?cadence:0}
function speed(){if(useFtms())return performance.now()-rower.paceAt<6000&&rower.pace?1800/rower.pace:null;const r=rate();return r>0?r*.22:0}

function history(){return store.get('vogata-vr-history',[])}
function start(){
 if(running)return;
 if(!session){
  session={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),start:Date.now(),program:prefs.program,programName:T.programs[prefs.program]?.name||'Libero',place:prefs.place,source:useFtms()?'FTMS':'visore',activeSeconds:0,virtualDistance:0,measuredDistance:0,lastMeasured:rower.distance,strokes:0,samples:[],hr:[],zoneSeconds:[0,0,0,0,0,0]};
  pickGhost();stageKey='';
 }
 running=true;ended=null;autoPaused=false;window.lakeState.running=true;window.lakeState.sessionId=session.id;
 if(localStorage.getItem('vogata-sounds')!=='off')window.VogataSound?.enable(true).catch(()=>{});
 beep(880,.12);draw(true);
}
function pause(auto=false){if(!running)return;running=false;autoPaused=auto;window.lakeState.running=false;draw(true)}
function finish(){
 if(!session)return;running=false;window.lakeState.running=false;
 const s=session,m=Math.round(meters()),hrs=s.hr.map(h=>h.bpm),avgHr=hrs.length?Math.round(hrs.reduce((a,b)=>a+b,0)/hrs.length):null;
 const cads=s.samples.map(p=>p.cad).filter(c=>c>0),avgCad=cads.length?Math.round(cads.reduce((a,b)=>a+b,0)/cads.length):null;
 const rec={id:s.id,start:s.start,program:s.program,programName:s.programName,place:s.place,source:s.source,seconds:Math.round(s.activeSeconds),meters:m,strokes:s.strokes,avgCad,avgHr,maxHr:hrs.length?Math.max(...hrs):null,
  kcal:T.calories({seconds:s.activeSeconds,avgHr,weight:profile.weight,age:profile.age,sex:profile.sex}),zoneSeconds:s.zoneSeconds.map(Math.round),samples:s.samples,
  ghostGap:ghost?Math.round(m-ghostAt(s.activeSeconds).m):null};
 if(rec.seconds>=30){const h=history();h.unshift(rec);store.set('vogata-vr-history',h.slice(0,40));}
 ended=rec;endedStamp=performance.now();session=null;ghost=null;window.lakeState.ghost=null;window.lakeState.sessionId=null;beep(660,.25);drawHistory();draw(true);
}
// The ghost is your best earlier session of the same program on the same water.
function pickGhost(){ghost=null;window.lakeState.ghost=null;if(!prefs.ghost)return;const p=T.programs[session.program]||T.programs.free,byM=p.unit==='m';
 const c=history().filter(h=>h.program===session.program&&h.place===session.place&&h.samples?.length>=3&&h.seconds>=60);if(!c.length)return;
 const best=byM?c.sort((a,b)=>a.seconds-b.seconds)[0]:c.sort((a,b)=>b.meters/b.seconds-a.meters/a.seconds)[0];
 const tr=best.samples.map(x=>({t:x.t,m:x.m,cad:x.cad}));tr.push({t:best.seconds,m:best.meters,cad:tr.at(-1).cad});ghost={tr,when:best.start};}
function ghostAt(t){const tr=ghost.tr;if(t>=tr.at(-1).t){const a=tr.at(-1);return {m:a.m,cad:a.cad,done:true}}let i=tr.findIndex(x=>x.t>t);if(i<=0)return {m:tr[0].m*Math.min(1,t/Math.max(1,tr[0].t)),cad:tr[0].cad};const a=tr[i-1],b=tr[i],k=(t-a.t)/Math.max(1,b.t-a.t);return {m:a.m+(b.m-a.m)*k,cad:a.cad}}

// ---------- Strokes: head motion in the headset, or an FTMS rower ----------
function stroke(now,r){
 lastStrokeAt=now;strokeTimes.push(now);strokeTimes=strokeTimes.filter(t=>now-t<15000);
 if(r>8&&r<60)cadence=r;window.lakeState.strokeAt=Date.now();
 if(!running&&prefs.auto&&(autoPaused||(!session&&!ended)||(!session&&ended&&now-endedAt()>8000))&&strokeTimes.length>=3)start();
 if(running&&session)session.strokes++;
}
let endedStamp=0;const endedAt=()=>endedStamp;
const head=new T.HeadCadence((time,r)=>stroke(performance.now(),r));
const headPos={x:0,y:0,z:0};

// ---------- Heart rate ----------
function heartSample(bpm,source){const now=Date.now();const v=heart.filter.push(bpm,now);if(v==null)return;heart.bpm=Math.round(v);heart.at=now;heart.source=source;
 if(running&&session){const last=session.hr.at(-1);if(!last||now-last.at>=2000)session.hr.push({at:now,t:Math.round(session.activeSeconds),bpm:heart.bpm})}}
const heartLive=()=>heart.bpm&&Date.now()-heart.at<12000;
let ws=null,wsRetry=0,wsTimer=0,wsFails=0;
const tokenOk=t=>/^[A-Za-z0-9_-]{16,128}$/.test(String(t||'').trim())?String(t).trim():null;
function pulsoidConnect(){clearTimeout(wsTimer);try{ws?.close()}catch(e){}ws=null;const token=tokenOk(localStorage.getItem('vogata-pulsoid-token'));if(!token){$('pulsoidState').textContent='Il token resta solo su questo visore.';return}
 $('pulsoidState').textContent='Collegamento a Pulsoid…';const sock=new WebSocket('wss://dev.pulsoid.net/api/v1/data/real_time?access_token='+encodeURIComponent(token));ws=sock;
 sock.onopen=()=>{wsRetry=0;wsFails=0;$('pulsoidState').textContent='Pulsoid collegato · in attesa del battito'};
 sock.onmessage=e=>{let bpm=null;try{const m=JSON.parse(e.data);bpm=+(m?.data?.heart_rate??m?.heart_rate)}catch(_){bpm=+e.data}if(bpm>0){heartSample(bpm,'Pulsoid');$('pulsoidState').textContent='Pulsoid collegato · '+heart.bpm+' bpm'}};
 sock.onclose=e=>{if(ws!==sock)return;ws=null;const auth=e.code===1008||(e.code>=4000&&e.code<5000);if(auth&&++wsFails>=3){$('pulsoidState').textContent='Token rifiutato da Pulsoid: controllalo (serve un token valido).';return}
  wsRetry=Math.min(30000,(wsRetry||1000)*2);$('pulsoidState').textContent='Pulsoid non raggiungibile · nuovo tentativo tra '+Math.round(wsRetry/1000)+' s';wsTimer=setTimeout(pulsoidConnect,wsRetry)};}

// ---------- Web Bluetooth (desktop or Android browsers; the Quest browser has none) ----------
const hasBt=!!navigator.bluetooth;$('btRower').hidden=$('btHeart').hidden=!hasBt;$('noBt').hidden=hasBt;
$('rowerConnect').onclick=async()=>{try{$('rowerState').textContent='Seleziona un vogatore FTMS…';const d=await navigator.bluetooth.requestDevice({filters:[{services:['fitness_machine']}]});const s=await(await d.gatt.connect()).getPrimaryService('fitness_machine');const c=await s.getCharacteristic(0x2ad1);
 c.addEventListener('characteristicvaluechanged',e=>{const v=e.target.value,x=Sig.parseFtms(v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength));if(!x)return;const now=performance.now();
  if(Number.isFinite(x.cadence)&&x.cadence>=0){rower.rate=x.cadence;rower.rateAt=now;const fresh=x.strokes!=null?(rower.strokes!=null&&x.strokes>rower.strokes):(x.cadence>0&&now-lastStrokeAt>60000/x.cadence);if(x.strokes!=null)rower.strokes=x.strokes;if(fresh&&x.cadence>0)stroke(now,x.cadence)}
  if(x.pace!=null){rower.pace=x.pace>0&&x.pace<65535?x.pace:null;rower.paceAt=now}
  if(x.distance!=null){if(session&&running&&session.source==='FTMS'&&session.lastMeasured!=null)session.measuredDistance+=Math.max(0,x.distance-session.lastMeasured);if(session)session.lastMeasured=x.distance;rower.distance=x.distance}});
 d.addEventListener('gattserverdisconnected',()=>{rower.device=null;$('rowerState').textContent='Vogatore scollegato'});await c.startNotifications();rower.device=d;$('rowerState').textContent='Vogatore FTMS collegato'}catch(e){$('rowerState').textContent='Collegamento non riuscito: '+e.message}};
$('heartConnect').onclick=async()=>{try{const d=await navigator.bluetooth.requestDevice({filters:[{services:['heart_rate']}]});const c=await(await(await d.gatt.connect()).getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement');
 c.addEventListener('characteristicvaluechanged',e=>{const v=e.target.value,f=v.getUint8(0);heartSample(f&1?v.getUint16(1,true):v.getUint8(1),'Bluetooth')});await c.startNotifications();$('heartState').textContent='Sensore collegato: '+(d.name||'cardiofrequenzimetro')}catch(e){$('heartState').textContent='Collegamento non riuscito: '+e.message}};

// ---------- Sound cues ----------
let audio=null;function beep(f=880,d=.15){if(!prefs.cues)return;try{audio=audio||new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=f;g.gain.setValueAtTime(.0001,audio.currentTime);g.gain.exponentialRampToValueAtTime(.25,audio.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+d);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+d+.05)}catch(e){}}

// ---------- Cockpit panel drawn on a canvas inside the headset ----------
const panel=document.createElement('canvas');panel.width=1024;panel.height=660;const g=panel.getContext('2d');
const BTN_Y=552,BTN_H=96;let buttons=[];
function rr(x,y,w,h,r){g.beginPath();g.roundRect?g.roundRect(x,y,w,h,r):g.rect(x,y,w,h)}
function txt(s,x,y,size,color='#e3f4ee',align='left',weight=600){g.font=`${weight} ${size}px system-ui,Roboto,sans-serif`;g.fillStyle=color;g.textAlign=align;g.fillText(s,x,y)}
let lastDraw=0,lastKey='';
function draw(force=false){
 const now=performance.now();if(!force&&now-lastDraw<250)return;lastDraw=now;
 g.clearRect(0,0,1024,660);rr(0,0,1024,660,34);g.fillStyle='rgba(5,26,33,.97)';g.fill();g.strokeStyle='rgba(159,240,255,.35)';g.lineWidth=3;g.stroke();
 if(ended&&!session){
  const e=ended;txt('ALLENAMENTO SALVATO',40,70,34,'#9ff0ff','left',700);txt(e.programName+' · '+PLACES[e.place],40,116,30,'#a9c8c0');
  const cells=[['Tempo',fmt(e.seconds)],['Distanza',e.meters.toLocaleString('it-IT')+' m'],['Cadenza media',e.avgCad?e.avgCad+' vog/min':'—'],['Battito medio',e.avgHr?e.avgHr+' bpm':'—'],['Calorie stimate',e.kcal?e.kcal+' kcal':'—'],['Fantasma',e.ghostGap==null?'—':e.ghostGap>=0?'battuto di '+e.ghostGap+' m':'dietro di '+(-e.ghostGap)+' m']];
  cells.forEach(([k,v],i)=>{const x=40+(i%3)*325,y=180+Math.floor(i/3)*150;txt(k,x,y,26,'#a9c8c0','left',500);txt(v,x,y+56,44,'#ffffff','left',700)});
  buttons=[['Nuovo allenamento','new'],['Ricentra','recenter'],['Esci dalla VR','exit']];
 }else{
  const prog=session?.program||prefs.program,secs=session?.activeSeconds||0,m=meters(),gd=T.stage(prog,secs,m),zn=zonesNow(),r=Math.round(rate()),live=r>0;
  const total=T.programs[prog]?.stages.length||0;
  const state=!session?(prefs.auto?'PRONTO · INIZIA A VOGARE':'PRONTO · PREMI AVVIA'):!running?(autoPaused?'IN PAUSA · RIPRENDI A VOGARE':'IN PAUSA'):gd.done?'PROGRAMMA COMPLETATO':prog==='free'?'IN CORSO':`FASE ${gd.index+1} DI ${total}`;
  txt(state,40,62,30,running?'#5fd3b0':'#f3b44c','left',700);
  txt(gd.name+(gd.zone?' · Z'+gd.zone:''),40,112,40,'#ffffff','left',700);
  if(gd.remaining!=null&&!gd.done)txt(gd.unit==='m'?Math.ceil(gd.remaining).toLocaleString('it-IT')+' m':fmt(gd.remaining),984,112,54,'#ffffff','right',700);
  if(gd.next&&!gd.done)txt('Poi: '+gd.next.name+' · '+gd.next.min+'–'+gd.next.max,984,62,26,'#a9c8c0','right',500);
  if(gd.total){rr(40,132,944,10,5);g.fillStyle='rgba(255,255,255,.12)';g.fill();rr(40,132,Math.max(10,944*gd.progress),10,5);g.fillStyle='#5fd3b0';g.fill()}
  // Cadence block with the target band.
  const pace=T.pace(gd,r,live,running),pc=pace==='ok'?'#5fd3b0':pace==='up'||pace==='down'?'#f3b44c':'#e3f4ee';
  txt(live?String(r):'—',40,290,132,pc,'left',800);txt('vog/min',40,330,28,'#a9c8c0','left',500);
  if(gd.min)txt(`obiettivo ${gd.min}–${gd.max}`,250,240,30,'#ffffff','left',600);
  if(pace==='up')txt('▲ Aumenta il ritmo',250,290,32,'#f3b44c','left',700);else if(pace==='down')txt('▼ Rallenta',250,290,32,'#f3b44c','left',700);else if(pace==='ok')txt('✓ Ritmo giusto',250,290,32,'#5fd3b0','left',700);
  txt(useFtms()?'Cadenza dal vogatore':'Cadenza dal visore',250,330,24,'#a9c8c0','left',500);
  // Heart rate with zone colour.
  const hl=heartLive(),z=hl?T.zoneOf(zn,heart.bpm):0,zc=z?T.ZONES[z-1].color:'#e3f4ee';
  txt(hl?String(heart.bpm):'—',984,290,96,zc,'right',800);txt(hl?(z?T.ZONES[z-1].name:'bpm')+' · '+heart.source:'Battito non collegato',984,330,24,'#a9c8c0','right',500);
  const hp=T.heartPace(zn,gd,heart.bpm,hl,running);if(hp==='up'||hp==='down')txt(hp==='up'?'Battito basso per la fase':'Battito alto: rallenta',984,212,26,'#f3b44c','right',600);
  // Metrics row.
  const v=speed(),split=v>0?fmt(1800/v):'—';
  const cells=[['Tempo',fmt(secs)],['Distanza',Math.round(m).toLocaleString('it-IT')+' m'],['Passo /500 m',split],['Colpi',String(session?.strokes||0)]];
  cells.forEach(([k,val],i)=>{const x=40+i*240;rr(x,370,224,150,18);g.fillStyle='rgba(255,255,255,.06)';g.fill();txt(k,x+18,410,24,'#a9c8c0','left',500);txt(val,x+18,480,50,'#ffffff','left',700)});
  if(ghost&&session){const gg=ghostAt(session.activeSeconds).m-m;txt(Math.abs(gg)<=3?'Fantasma alla pari':gg>0?`Fantasma avanti di ${Math.round(gg)} m`:`Fantasma dietro di ${Math.round(-gg)} m`,512,540,26,'#9ff0ff','center',600)}
  buttons=[[running?'Pausa':session?'Riprendi':'Avvia','toggle'],['Termina','finish'],['Ricentra','recenter'],['Esci dalla VR','exit']];
  if(!session)buttons.splice(1,1);
 }
 const bw=(944-(buttons.length-1)*16)/buttons.length;buttons=buttons.map(([label,id],i)=>{const x=40+i*(bw+16);rr(x,BTN_Y,bw,BTN_H,22);g.fillStyle=id==='toggle'||id==='new'?'rgba(95,211,176,.32)':id==='finish'?'rgba(243,180,76,.22)':'rgba(255,255,255,.09)';g.fill();g.strokeStyle='rgba(159,240,255,.35)';g.lineWidth=2;g.stroke();txt(label,x+bw/2,BTN_Y+60,32,'#ffffff','center',700);return {id,x,w:bw}});
 scene?.setPanel?.();
}
function panelSelect(u,v){const x=u*1024,y=v*660;if(y<BTN_Y||y>BTN_Y+BTN_H)return;const b=buttons.find(b=>x>=b.x&&x<=b.x+b.w);if(!b)return;beep(1200,.05);
 if(b.id==='toggle')running?pause():start();else if(b.id==='finish')finish();else if(b.id==='new'){ended=null;draw(true)}else if(b.id==='recenter')scene?.recenter();else if(b.id==='exit')xrSession?.end()}

// ---------- Main loop (driven by the scene's frame) ----------
let scene=null,xrSession=null,building=null;const camPos={};
function tick(cam,presenting){
 const now=performance.now(),dt=Math.min(1,(now-lastTick)/1000);lastTick=now;
 if(presenting){const p=cam.getWorldPosition(tmpV);head.update(p.z,now)}
 if(performance.now()-lastStrokeAt>6000)cadence=0;
 const r=rate(),v=speed();
 if(running&&session){
  session.activeSeconds+=dt;if(v)session.virtualDistance+=v/3.6*dt;
  const gd=T.stage(session.program,session.activeSeconds,meters()),key=session.program+':'+gd.index;
  if(key!==stageKey){if(stageKey){beep(gd.done?520:990,.18);setTimeout(()=>beep(gd.done?520:990,.18),220)}stageKey=key}
  if(gd.done&&session.program!=='free'){finish();return}
  if(heartLive()){const z=T.zoneOf(zonesNow(),heart.bpm);session.zoneSeconds[z]+=dt}
  if(session.activeSeconds-sampleAt>=5){sampleAt=session.activeSeconds;session.samples.push({t:Math.round(session.activeSeconds),m:Math.round(meters()),cad:Math.round(r),hr:heartLive()?heart.bpm:null})}
  if(prefs.auto&&!useFtms()&&now-lastStrokeAt>10000&&session.activeSeconds>10)pause(true);
  if(ghost){const gg=ghostAt(session.activeSeconds);window.lakeState.ghost={gap:gg.m-meters(),cad:gg.done?0:gg.cad}}
 }
 if(!session)sampleAt=0;
 Object.assign(window.lakeState,{running,speed:running?(v||0):0,visualSpeed:running?window.VogataWorld.visualSpeed(v,r):0,cadence:running?r:0,course:meters()});
 draw();
}
let tmpV=null;

// ---------- Scene lifecycle ----------
async function loadScene(place){
 if(scene&&scene.locations.includes(place)){scene.setLocation(place);return scene}
 if(building)await building.catch(()=>{});
 if(scene){scene.dispose();scene=null}
 $('enterVR').disabled=true;$('enterVR').textContent='Caricamento…';$('sceneState').textContent='Caricamento di '+PLACES[place]+'… (circa 10–30 s)';
 building=buildScene($('vrScene'),{vr:true,routes:place==='lake'?[]:[place],vrPanel:panel,onPanelSelect:panelSelect,onFrame:({camera,renderer})=>{tick(camera,renderer.xr.isPresenting)}});
 try{scene=await building;window.vogataVR=scene;tmpV=new scene.camera.position.constructor();scene.setLocation(place);$('sceneState').textContent=PLACES[place]+' pronto.';draw(true)}
 catch(e){$('sceneState').textContent='Scenario non caricato: '+e.message;throw e}
 finally{building=null;updateEnter()}
 return scene;
}
let xrOk=false;
function updateEnter(){const b=$('enterVR');if(!scene){b.disabled=true;return}b.disabled=!xrOk;b.textContent=xrOk?'Entra in VR':'VR non disponibile'}
$('enterVR').onclick=async()=>{if(!scene||!xrOk)return;try{window.VogataSound?.enable(localStorage.getItem('vogata-sounds')!=='off').catch(()=>{});xrSession=await scene.enterVR({scale:.9});document.body.classList.add('in-vr');draw(true);
  xrSession.addEventListener('end',()=>{xrSession=null;document.body.classList.remove('in-vr');if(running)pause()})}catch(e){$('xrState').textContent='Impossibile entrare in VR: '+e.message}};
if(navigator.xr?.isSessionSupported){navigator.xr.isSessionSupported('immersive-vr').then(ok=>{xrOk=ok;$('xrState').textContent=ok?'Visore pronto.':'Apri questa pagina nel browser del Meta Quest.';updateEnter()}).catch(()=>{$('xrState').textContent='WebXR non disponibile.'})}
else $('xrState').textContent=location.protocol!=='https:'&&location.hostname!=='localhost'?'Serve una pagina HTTPS per la VR.':'Apri questa pagina nel browser del Meta Quest.';

// ---------- Landing page controls ----------
function syncPlaces(){for(const b of $('places').children)b.setAttribute('aria-checked',String(b.dataset.place===prefs.place))}
$('places').onclick=e=>{const b=e.target.closest('button');if(!b||xrSession)return;prefs.place=b.dataset.place;savePrefs();syncPlaces();if(!session)loadScene(prefs.place).catch(()=>{})};
for(const [id,p] of Object.entries(T.programs)){if(id==='custom'&&!T.programs.custom.stages.length&&!store.get('vogata-custom',[]).length)continue;const o=document.createElement('option');o.value=id;o.textContent=p.name;$('program').append(o)}
$('program').value=T.programs[prefs.program]?prefs.program:'free';
function programInfo(){const p=T.programs[$('program').value];const n=p.stages.length,tot=p.stages.reduce((a,s)=>a+(p.unit==='m'?s.meters:s.seconds),0);$('programInfo').textContent=p.summary+(n?` · ${n} fasi · ${p.unit==='m'?tot.toLocaleString('it-IT')+' m':fmt(tot)}`:'')}
$('program').onchange=()=>{prefs.program=$('program').value;if(prefs.program==='custom')T.setCustom(store.get('vogata-custom',[]));savePrefs();programInfo();if(!session){ended=null;draw(true)}};programInfo();
for(const [id,key] of [['ghostOn','ghost'],['cuesOn','cues'],['autoStart','auto']]){$(id).checked=!!prefs[key];$(id).onchange=()=>{prefs[key]=$(id).checked;savePrefs();draw(true)}}
for(const k of ['age','rest','max','weight','sex']){$(k).value=profile[k]??'';$(k).onchange=()=>{profile[k]=$(k).value===''?undefined:($(k).type==='number'?+$(k).value:$(k).value);store.set('vogata-profile',profile);zonesText()}}
function zonesText(){const z=zonesNow();$('zonesInfo').textContent=z?`Massimo ${z.max} bpm${z.estimated?' (stimato dall’età)':''} · `+z.list.map(x=>`Z${x.n} ${x.from}–${x.to}`).join(' · '):'Inserisci l’età (o il battito massimo) per le zone cardiache.'}zonesText();
$('pulsoidToken').value=localStorage.getItem('vogata-pulsoid-token')?'••••••••••••':'';
$('pulsoidSave').onclick=()=>{const t=tokenOk($('pulsoidToken').value);if(!t){$('pulsoidState').textContent='Token non valido.';return}try{localStorage.setItem('vogata-pulsoid-token',t)}catch(e){}$('pulsoidToken').value='••••••••••••';wsFails=0;pulsoidConnect()};
$('pulsoidClear').onclick=()=>{try{localStorage.removeItem('vogata-pulsoid-token')}catch(e){}$('pulsoidToken').value='';clearTimeout(wsTimer);const s=ws;ws=null;try{s?.close()}catch(e){}$('pulsoidState').textContent='Token rimosso.'};
function drawHistory(){const ol=$('history');ol.replaceChildren();const h=history();if(!h.length){const li=document.createElement('li');li.className='empty';li.textContent='Ancora nessun allenamento in VR.';ol.append(li);return}
 for(const s of h.slice(0,10)){const li=document.createElement('li');const a=document.createElement('span'),b=document.createElement('b'),sm=document.createElement('small');b.textContent=s.programName+' · '+(PLACES[s.place]||'');sm.textContent=' '+new Date(s.start).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'});a.append(b,sm);
  const c=document.createElement('span');c.textContent=`${fmt(s.seconds)} · ${s.meters.toLocaleString('it-IT')} m`+(s.avgCad?` · ${s.avgCad} vog/min`:'')+(s.avgHr?` · ${s.avgHr} bpm`:'')+(s.kcal?` · ${s.kcal} kcal`:'');li.append(a,c);ol.append(li)}}
drawHistory();syncPlaces();
pulsoidConnect();
draw(true);
loadScene(prefs.place).catch(e=>console.warn(e));

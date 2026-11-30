from pathlib import Path
import shutil
root=Path("source")
assets=root/"dist/app"
native=root/"android/phone/src/main"
def edit(p,old,new):
    s=p.read_text()
    if s.count(old)!=1: raise RuntimeError(f"{p}: missing or ambiguous {old[:80]}")
    p.write_text(s.replace(old,new))
p=native/"AndroidManifest.xml"
edit(p,' <uses-permission android:name="android.permission.health.WRITE_EXERCISE"/>',' <uses-permission android:name="android.permission.health.READ_HEART_RATE"/>')
edit(p,' <uses-permission android:name="android.permission.health.WRITE_HEART_RATE"/>\n <uses-permission android:name="android.permission.health.WRITE_DISTANCE"/>\n','')
p=native/"java/it/ioclub/vogata/MainActivity.kt"
edit(p,'import kotlinx.coroutines.launch','''import kotlinx.coroutines.launch
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.CancellationException
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter''')
edit(p,'private val permissions=setOf(HealthPermission.getWritePermission(ExerciseSessionRecord::class),HealthPermission.getWritePermission(HeartRateRecord::class),HealthPermission.getWritePermission(DistanceRecord::class))','''private val permissions=setOf(HealthPermission.getReadPermission(HeartRateRecord::class))
 private var healthPoll:Job?=null
 private var lastHealthTime=0L
 private var lastHealthStatus=""
 private fun healthStatus(s:String){if(lastHealthStatus!=s){lastHealthStatus=s;event("healthStatus",s)}}
 private fun startHealthPoll(){
  if(!resumed || !::web.isInitialized || healthPoll?.isActive==true)return
  healthPoll=lifecycleScope.launch {
   while(isActive && resumed){
    try{
     if(HealthConnectClient.getSdkStatus(this@MainActivity)!=HealthConnectClient.SDK_AVAILABLE){
      healthStatus("Health Connect non disponibile")
     }else{
      val client=HealthConnectClient.getOrCreate(this@MainActivity)
      if(!client.permissionController.getGrantedPermissions().containsAll(permissions)){
       healthStatus("Autorizza la lettura dei battiti")
       if(lastHealthTime!=0L){lastHealthTime=0;event("healthHeartCleared",true)}
      }else{
       val now=Instant.now()
       var token:String?=null
       var latest:HeartRateRecord.Sample?=null
       do{
        val response=client.readRecords(ReadRecordsRequest(
         recordType=HeartRateRecord::class,
         timeRangeFilter=TimeRangeFilter.between(now.minusSeconds(300),now),
         dataOriginFilter=setOf(DataOrigin("com.sec.android.app.shealth")),
         pageSize=500,pageToken=token))
        for(record in response.records)for(sample in record.samples){
         if(sample.beatsPerMinute in 25L..240L && !sample.time.isBefore(now.minusSeconds(300)) && !sample.time.isAfter(now) && (latest==null || sample.time.isAfter(latest!!.time)))latest=sample
        }
        token=response.pageToken?.takeIf{it.isNotEmpty()}
       }while(token!=null && isActive)
       val sample=latest
       if(sample==null){
        healthStatus("Nessun battito Samsung Health negli ultimi 5 minuti · verifica condivisione")
       }else{
        healthStatus("Samsung Health autorizzato · lettura ogni 2 secondi")
        val time=sample.time.toEpochMilli()
        if(time>lastHealthTime){
         lastHealthTime=time
         event("heart",JSONObject().put("bpm",sample.beatsPerMinute).put("time",time).put("source","Samsung Health"))
        }
       }
      }
     }
    }catch(e:CancellationException){throw e}
     catch(e:Exception){healthStatus("Lettura Health Connect non disponibile · verifica autorizzazioni")}
    delay(2000)
   }
  }
 }
 private fun stopHealthPoll(){healthPoll?.cancel();healthPoll=null}
 private fun restartHealthPoll(){stopHealthPoll();lastHealthTime=0;lastHealthStatus="";startHealthPoll()}''')
edit(p,'event("healthStatus",if(p.containsAll(permissions))"Health Connect autorizzato" else "Autorizzazione incompleta · allenamenti conservati sul telefono")\n  if(p.containsAll(permissions))syncHealth()','event("healthStatus",if(p.containsAll(permissions))"Lettura battiti autorizzata" else "Lettura battiti non autorizzata")\n  restartHealthPoll()')
edit(p,'event("nativeReady",true);camera.list()','event("nativeReady",true);camera.list();restartHealthPoll()')
edit(p,'event("saved",session.getString("id"));syncHealth()','event("saved",session.getString("id"))')
edit(p,'@JavascriptInterface fun retrySync(){runOnUiThread{syncHealth()}}','@JavascriptInterface fun retrySync(){runOnUiThread{restartHealthPoll()}}')
s=p.read_text()
start=s.index(' private var syncing=false')
end=s.index(' override fun onMessageReceived',start)
p.write_text(s[:start]+s[end:])
edit(p,'if(::web.isInitialized)event("resumed",true)','if(::web.isInitialized){event("resumed",true);restartHealthPoll()}')
edit(p,'override fun onPause(){resumed=false;','override fun onPause(){resumed=false;stopHealthPoll();')
edit(p,'override fun onDestroy(){handler','override fun onDestroy(){stopHealthPoll();handler')
p=assets/"signals.js"
edit(p,' root.VogataSignals={StrokeDetector,parseFtms};',''' function heartFreshness(bpm,time,now=Date.now(),source="Samsung Health"){
  if(!Number.isFinite(bpm)||bpm<25||bpm>240||!Number.isFinite(time)||time<=0||time>now+2000)return {state:"none",age:null,show:false};
  const age=Math.max(0,Math.floor((now-time)/1000));
  const recent=source==="Samsung Health"?10:12,limit=source==="Samsung Health"?60:12;
  return {state:age<recent?"recent":age<limit?"delayed":"stale",age,show:age<limit};
 }
 root.VogataSignals={StrokeDetector,parseFtms,heartFreshness};''')
p=assets/"app.js"
s=p.read_text()
start=s.index(" if(type==='heart'){")
end=s.index("\n",start)
s=s[:start]+''' if(type==='healthHeartCleared'){if(heartOrigin==='Samsung Health'){heart=null;heartLast=0}return}
 if(type==='heart'){
  const origin=value.source||'Galaxy Watch';const f=VogataSignals.heartFreshness(value.bpm,value.time,Date.now(),origin);
  if(f.state==='none'||value.time<heartLast||(value.time===heartLast&&value.bpm===heart&&origin===heartOrigin))return;
  if(origin==='Samsung Health'&&heartOrigin!=='Samsung Health'&&heart&&Date.now()-heartLast<12000)return;
  heart=value.bpm;heartLast=value.time;heartOrigin=origin;
  if(session&&running&&!demo&&value.time>=session.start&&!session.heart.some(s=>s.time===value.time))session.heart.push({time:value.time,bpm:heart,source:origin});return}'''+s[end:]
start=s.index(' const liveHeart=')
end=s.index('\n',start)
s=s[:start]+''' const hf=VogataSignals.heartFreshness(heart,heartLast,now,heartOrigin);
 $('bpm').textContent=hf.show?heart:'—';
 $('bpm').style.color=hf.state==='recent'?'#9df3a9':hf.state==='delayed'?'#ffcd70':'';
 status('heartSource',hf.show?heartOrigin+' · '+hf.age+' s fa':hf.state==='stale'?'Ultimo dato '+hf.age+' s fa':'In attesa battiti');
 if(hf.state!=='none')status('watchStatus',heartOrigin+' · '+(hf.show?heart+' bpm · ':'dato non recente · ')+hf.age+' s fa');'''+s[end:]
p.write_text(s)
edit(p,"$('watchStore').onclick=()=>{if(!call('watchStore'))window.open('https://play.google.com/store/apps/details?id=lukas.the.coder.heartforbluetooth','_blank','noopener')};","$('watchStore').onclick=()=>{if(!call('health'))notice('Autorizza Health Connect nell’app Android.')};")
p=assets/"index.html"
s=p.read_text()
start=s.index(' <div class="connection"><div class="connection-title"><span class="symbol">♡')
end=s.index(' <div class="connection"><div class="connection-title"><span class="symbol">✚',start)
s=s[:start]+''' <div class="connection"><div class="connection-title"><span class="symbol">♡</span><div><h3>Galaxy Watch Ultra · Samsung Health</h3><p>Nessun APK richiesto sul Watch</p></div></div><p id="watchStatus" class="status">Avvia Vogatore sul Galaxy Watch, autorizza Samsung Health e Vogata in Health Connect. I battiti compaiono quando Samsung sincronizza.</p><button id="watchStore" class="secondary">Autorizza lettura battiti</button><details><summary>Alternative: sensore Bluetooth o Vogata Wear OS</summary><p class="status">Usa un sensore cardiaco BLE compatibile oppure il modulo Wear OS opzionale.</p><button id="heartButton" class="secondary">Collega sensore Bluetooth</button></details></div>
'''+s[end:]
s=s.replace("Sessioni e battiti · con il tuo consenso","Lettura battiti Samsung Health").replace("Gli allenamenti restano sul telefono fino all’autorizzazione.","Le sessioni Vogata restano sul telefono per evitare doppioni in Samsung Health.").replace("Autorizza Health Connect","Autorizza lettura battiti").replace('id="retry" class="text-btn">Sincronizza','id="retry" class="text-btn">Rileggi battiti')
s=s.replace("I battiti arrivano dal sensore dell’orologio tramite Bluetooth o il modulo Wear OS al telefono abbinato. Una lettura non aggiornata scompare dal cruscotto.","Vogata legge i battiti condivisi da Samsung Health tramite Health Connect, con il tuo consenso, mentre l’app è visibile. Mostra il tempo trascorso dalla misurazione; dati vecchi di 60 secondi non sono mostrati come battiti attuali. Sensori BLE e modulo Wear OS sono alternative.")
s=s.replace("Con il tuo consenso scriviamo in Health Connect allenamento e battiti; distanza solo da FTMS.","In questa versione gli allenamenti Vogata rimangono locali e non vengono riscritti in Health Connect, per evitare duplicazioni con la sessione Samsung Health.")
p.write_text(s)
for name in ("app.js","index.html","signals.js","lake-model.js","model3d.js"):
    shutil.copy2(assets/name,native/"assets"/name)
(root/"tests/health-freshness.test.cjs").write_text('''const {test}=require('node:test'),assert=require('node:assert/strict');
const {heartFreshness:f}=require('../dist/app/signals.js');
test('Samsung Health uses measurement timestamp, not arrival time',()=>{const n=1700000000000;assert.deepEqual(f(128,n-3000,n),{state:'recent',age:3,show:true});assert.deepEqual(f(128,n-25000,n),{state:'delayed',age:25,show:true});assert.deepEqual(f(128,n-60000,n),{state:'stale',age:60,show:false})});
test('invalid or absent health values are hidden',()=>{const n=1700000000000;for(const [b,t] of [[null,n],[10,n],[128,0],[128,n+3000]])assert.equal(f(b,t,n).show,false)});
test('direct sensor retains shorter expiration',()=>{const n=1700000000000;assert.equal(f(128,n-13000,n,'Watch Bluetooth').show,false)});
''')
print("Vogata 2.2: Health Connect read-only; assets synchronized")

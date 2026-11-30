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
edit(p,' <uses-permission android:name="android.permission.CAMERA"/>',' <uses-permission android:name="android.permission.INTERNET"/>\n <uses-permission android:name="android.permission.CAMERA"/>')
p=native/"java/it/ioclub/vogata/MainActivity.kt"
edit(p,' private lateinit var web:WebView',''' private lateinit var web:WebView
 private var pulseView:WebView?=null
 private var pulseUrl=""
 private var pulseVisible=false
 private var pulseFailed=false
 private fun validPulseUrl(value:String):Boolean {
  val u=android.net.Uri.parse(value)
  return u.scheme=="https" && u.host=="pulsoid.net" && u.encodedAuthority=="pulsoid.net" &&
   u.encodedPath?.matches(Regex("/widget/view/[A-Za-z0-9_-]{8,128}/?"))==true &&
   u.encodedQuery==null && u.encodedFragment==null
 }
 private fun updatePulseVisibility(){
  pulseView?.visibility=if(resumed && pulseVisible && !pulseFailed)View.VISIBLE else View.INVISIBLE
 }
 private fun disposePulse(){
  pulseView?.let{root.removeView(it);it.stopLoading();it.destroy()}
  pulseView=null;pulseUrl="";pulseVisible=false;pulseFailed=false
 }
 private fun loadPulse(value:String){
  if(value.isEmpty()){disposePulse();return}
  if(!validPulseUrl(value)){event("pulsoidStatus","Link widget non valido");return}
  if(value==pulseUrl && pulseView!=null && !pulseFailed)return
  disposePulse()
  pulseUrl=value
  val v=WebView(this)
  pulseView=v
  v.setBackgroundColor(android.graphics.Color.TRANSPARENT)
  v.settings.javaScriptEnabled=true
  v.settings.domStorageEnabled=true
  v.settings.allowFileAccess=false
  v.settings.allowContentAccess=false
  v.settings.mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
  v.settings.setSupportMultipleWindows(false)
  v.isFocusable=false;v.isClickable=false
  v.setOnTouchListener{_,_->true}
  v.importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO
  v.webViewClient=object:WebViewClient(){
   override fun shouldOverrideUrlLoading(view:WebView,r:WebResourceRequest):Boolean =
    r.isForMainFrame && !validPulseUrl(r.url.toString())
   override fun onPageFinished(view:WebView,url:String){
    if(view===pulseView && !pulseFailed && validPulseUrl(url))event("pulsoidStatus","Widget caricato · verifica i BPM")
   }
   override fun onReceivedError(view:WebView,r:WebResourceRequest,e:WebResourceError){
    if(view===pulseView && r.isForMainFrame){pulseFailed=true;updatePulseVisibility();event("pulsoidStatus","Widget non disponibile · controlla Internet e riprova")}
   }
   override fun onReceivedHttpError(view:WebView,r:WebResourceRequest,e:WebResourceResponse){
    if(view===pulseView && r.isForMainFrame){pulseFailed=true;updatePulseVisibility();event("pulsoidStatus","Widget non disponibile · controlla il link e riprova")}
   }
  }
  root.addView(v,FrameLayout.LayoutParams(1,1))
  v.visibility=View.INVISIBLE
  v.loadUrl(value)
  event("pulsoidStatus","Caricamento widget PULSOID")
 }
 private fun positionPulse(x:Double,y:Double,w:Double,h:Double,viewport:Double,visible:Boolean){
  val v=pulseView?:return
  pulseVisible=visible && viewport>0 && w>0 && h>0 && listOf(x,y,w,h,viewport).all{it.isFinite()}
  if(pulseVisible){
   val scale=web.width.toDouble()/viewport
   val left=(x*scale).toInt()+web.left;val top=(y*scale).toInt()+web.top
   val width=(w*scale).toInt();val height=(h*scale).toInt()
   if(left<0 || top<0 || width<=0 || height<=0 || left+width>root.width+2 || top+height>root.height+2)pulseVisible=false
   else v.layoutParams=FrameLayout.LayoutParams(width,height).apply{leftMargin=left;topMargin=top}
  }
  updatePulseVisibility()
 }''')
edit(p,' inner class Bridge {',''' inner class Bridge {
  @JavascriptInterface fun configurePulsoid(url:String){runOnUiThread{loadPulse(url)}}
  @JavascriptInterface fun positionPulsoid(x:Double,y:Double,w:Double,h:Double,viewport:Double,visible:Boolean){runOnUiThread{positionPulse(x,y,w,h,viewport,visible)}}
  @JavascriptInterface fun pulsoidSettings(){runOnUiThread{
   try{startActivity(Intent(Intent.ACTION_VIEW,android.net.Uri.parse("https://pulsoid.net/ui/configuration")))}
   catch(_:Exception){event("notice","Apri pulsoid.net nel browser")}
  }}''')
edit(p,'override fun onResume(){super.onResume();resumed=true;','override fun onResume(){super.onResume();resumed=true;updatePulseVisibility();')
edit(p,'override fun onPause(){resumed=false;','override fun onPause(){resumed=false;updatePulseVisibility();')
edit(p,'override fun onDestroy(){stopHealthPoll();','override fun onDestroy(){disposePulse();stopHealthPoll();')
p=assets/"index.html"
edit(p,'<p><strong id="bpm">—</strong> bpm</p><small id="heartSource">Watch non connesso</small>','''<p id="nativeHeartDisplay"><strong id="bpm">—</strong> bpm</p><div id="pulseSlot" hidden aria-label="Widget battiti PULSOID"><span>—</span></div><small id="pulseSource" hidden>PULSOID · widget online</small><small id="heartSource">Watch non connesso</small>''')
edit(p,'<button id="watchStore" class="secondary">Autorizza lettura battiti</button>','''<div class="pulse-settings"><h3>PULSOID · battiti in diretta</h3><p class="status">Avvia PULSOID sul Watch e sul telefono. Scegli un widget BPM numerico gratuito, sfondo trasparente, testo bianco o rosso, centrato. Copia il link del widget e incollalo qui una sola volta.</p><button id="pulseSite" class="secondary">Apri configurazione PULSOID</button><label class="camera-label" for="pulseUrl">Link personale widget BPM</label><input id="pulseUrl" type="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://pulsoid.net/widget/view/…"><button id="pulseSave" class="secondary">Collega PULSOID</button><button id="pulseOff" class="text-btn">Disattiva PULSOID</button><p id="pulseStatus" class="status" role="status">Non configurato</p><p class="status">Il link resta sul telefono: non condividerlo. Il widget richiede Internet, visualizza i dati di PULSOID ma non li registra nello storico di Vogata. Non certifica la freschezza del dato.</p></div><button id="watchStore" class="secondary">Autorizza lettura battiti Health Connect</button>''')
edit(p,'<script src="app.js"></script>','<script src="app.js"></script><script src="pulsoid.js"></script>')
p=assets/"style.css"
with p.open("a") as f:f.write('''
/* Numeric remote widget occupies the existing heart metric only. */
#pulseSlot{position:relative;width:104px;height:40px;line-height:40px;font-size:30px;font-weight:700;color:white;text-align:center;overflow:hidden}
#pulseSlot[hidden],#pulseSource[hidden],#nativeHeartDisplay[hidden],#heartSource[hidden]{display:none!important}
#pulseSlot.pulse-loaded span{visibility:hidden}
.pulse-settings{margin:12px 0;padding:10px 0;border-top:1px solid #ffffff24;border-bottom:1px solid #ffffff24}
#pulseUrl{box-sizing:border-box;width:100%;margin:7px 0;padding:10px;border-radius:8px;color:#fff;background:#153640;border:1px solid #8caab2;font-size:14px}
''')
p=assets/"pulsoid.js"
p.write_text('''(function(root){
"use strict";
function validPulseUrl(value){
 try{const u=new URL(String(value).trim());return u.protocol==="https:"&&u.host==="pulsoid.net"&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\\\\/widget\\\\/view\\\\/[A-Za-z0-9_-]{8,128}\\\\/?$/.test(u.pathname)?u.href:null}catch(_){return null}
}
function visiblePulse(enabled,hidden,dialog,rect,viewport){return !!(enabled&&!hidden&&!dialog&&viewport>0&&rect.width>0&&rect.height>0)}
if(typeof module==="object"&&module.exports){module.exports={validPulseUrl,visiblePulse};return}
const $=id=>document.getElementById(id);
const slot=$("pulseSlot"),input=$("pulseUrl"),info=$("pulseStatus");
let active="",last="",loaded=false;
const call=(name,...args)=>{if(root.Android&&typeof root.Android[name]==="function"){root.Android[name](...args);return true}return false};
function setStatus(s){info.textContent=s}
function layout(){
 if(!active)return;
 const r=slot.getBoundingClientRect(),width=innerWidth;
 const show=visiblePulse(active,document.hidden||document.body.classList.contains("hud-hidden"),!!document.querySelector("dialog[open]"),r,width);
 const a=[r.x,r.y,r.width,r.height,width,show];
 const key=JSON.stringify(a);
 if(key!==last){last=key;call("positionPulsoid",...a)}
}
function configure(url,save){
 active=url||"";last="";loaded=false;slot.classList.remove("pulse-loaded");
 slot.hidden=!active;$("pulseSource").hidden=!active;$("nativeHeartDisplay").hidden=!!active;$("heartSource").hidden=!!active;
 if(save){try{if(active)localStorage.setItem("vogata-pulsoid",active);else localStorage.removeItem("vogata-pulsoid")}catch(_){}}
 if(!call("configurePulsoid",active)&&active){setStatus("Widget disponibile nell’app Android");return}
 setStatus(active?"Collegamento PULSOID in corso":"PULSOID disattivato");
 layout()
}
$("pulseSite").onclick=()=>{if(!call("pulsoidSettings"))root.open("https://pulsoid.net/ui/configuration","_blank","noopener")};
$("pulseSave").onclick=()=>{const url=validPulseUrl(input.value);if(!url){setStatus("Incolla il link https://pulsoid.net/widget/view/…");return}configure(url,true);input.value=url};
$("pulseOff").onclick=()=>{configure("",true);input.value=""};
const previous=root.nativeEvent;
root.nativeEvent=(type,value)=>{
 if(type==="pulsoidStatus"){setStatus(String(value));loaded=String(value).startsWith("Widget caricato");slot.classList.toggle("pulse-loaded",loaded);return}
 if(type==="resumed"||type==="nativeReady"){last="";layout()}
 if(previous)previous(type,value)
};
const saved=validPulseUrl(localStorage.getItem("vogata-pulsoid")||"");if(saved){input.value=saved;configure(saved,false)}
setInterval(layout,250);
new MutationObserver(layout).observe(document.body,{subtree:true,attributes:true,attributeFilter:["open","class"]});
addEventListener("resize",layout);document.addEventListener("visibilitychange",layout);
})(typeof window==="undefined"?globalThis:window);
''')
# Python string escapes above preserve JS regex slashes.
p=assets/"index.html"
s=p.read_text().replace("Vogata legge i battiti condivisi da Samsung Health","PULSOID mostra nel cruscotto i battiti trasmessi online dal tuo account tramite un widget; il link è salvato localmente e non viene esportato nello storico. Vogata legge inoltre i battiti condivisi da Samsung Health")
p.write_text(s)
for name in ("app.js","index.html","style.css","pulsoid.js"):
 shutil.copy2(assets/name,native/"assets"/name)
(root/"tests/pulsoid.test.cjs").write_text('''const {test}=require('node:test'),assert=require('node:assert/strict');
const {validPulseUrl:v,visiblePulse:show}=require('../dist/app/pulsoid.js');
test('accept only HTTPS Pulsoid widget links',()=>{const good='https://pulsoid.net/widget/view/12345678-abcd-1234-efab-123456789012';assert.equal(v(good),good);for(const x of ['http://pulsoid.net/widget/view/12345678','https://pulsoid.net.evil.com/widget/view/12345678','https://evil@pulsoid.net/widget/view/12345678','https://pulsoid.net/ui/configuration','https://pulsoid.net/widget/view/12345678?x=1','javascript:alert(1)'])assert.equal(v(x),null)});
test('hide widget in dialogs, hidden HUD and zero-sized viewport',()=>{const r={width:104,height:40};assert.equal(show(true,false,false,r,400),true);assert.equal(show(true,true,false,r,400),false);assert.equal(show(true,false,true,r,400),false);assert.equal(show(true,false,false,r,0),false)});
''')
print("Vogata 2.3: isolated Pulsoid widget, local settings, no API or credential sharing")

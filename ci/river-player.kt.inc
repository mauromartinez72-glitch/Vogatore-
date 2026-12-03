  @JavascriptInterface fun showRiverPlayer(id:String)=runOnUiThread{
   if(id!="j8DPS1ChtXE"&&id!="PFkksZoShac")return@runOnUiThread
   // Keep Internet content in a separate WebView without the application's native bridge.
   val player=WebView(this@MainActivity).apply{
    settings.javaScriptEnabled=true
    settings.domStorageEnabled=true
    settings.allowFileAccess=false
    settings.allowContentAccess=false
    webViewClient=object:WebViewClient(){
     override fun shouldOverrideUrlLoading(v:WebView,r:WebResourceRequest)=r.isForMainFrame
    }
   }
   val source=android.net.Uri.parse("https://www.youtube.com/watch?v="+id)
   val dialog=android.app.AlertDialog.Builder(this@MainActivity)
    .setTitle("Ripresa reale")
    .setView(player)
    .setNegativeButton("Torna alla vogata",null)
    .setPositiveButton("Apri su YouTube"){_,_->
     try{startActivity(Intent(Intent.ACTION_VIEW,source))}
     catch(_:android.content.ActivityNotFoundException){event("notice","Nessun lettore disponibile per il filmato.")}
    }.create()
   dialog.setOnDismissListener{
    (player.parent as? android.view.ViewGroup)?.removeView(player)
    player.destroy()
   }
   dialog.show()
   val height=minOf((resources.displayMetrics.heightPixels*.60f).toInt(),(resources.displayMetrics.density*420).toInt())
   player.layoutParams=player.layoutParams.apply{this.height=height}
   val markup="""<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
    <style>body{margin:0;background:#08151b}iframe{display:block;width:100vw;height:100vh;border:0}</style>
    <iframe title="Ripresa reale" src="https://www.youtube.com/embed/$id" allow="encrypted-media; picture-in-picture"></iframe>"""
   player.loadDataWithBaseURL("https://"+packageName+"/",markup,"text/html","UTF-8",null)
  }

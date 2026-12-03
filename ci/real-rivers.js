(() => {
 const byId = id => document.getElementById(id);
 const dialog = byId('realRivers');
 const film = byId('riverFilm');
 const info = byId('riverFilmInfo');
 const closeFilm = byId('closeRiverFilm');
 const films = {
  thames: {label:'Tamigi · ripresa reale', file:'tamigi.mp4'},
 };
 const online = byId('riverOnline');
 const player = byId('riverOnlinePlayer');
 for (const link of dialog.querySelectorAll('a[target]')) {
  if (window.Android) {
   link.removeAttribute('target');
   if (link.dataset.youtube && typeof window.Android.showRiverPlayer === 'function') {
    link.addEventListener('click', event => {
     event.preventDefault();
     window.Android.showRiverPlayer(link.dataset.youtube);
    });
   }
  }
  else if (link.dataset.youtube && location.protocol !== 'file:') {
   link.addEventListener('click', event => {
    event.preventDefault();
    const iframe = document.createElement('iframe');
    iframe.src = 'https://www.youtube.com/embed/' + link.dataset.youtube;
    iframe.title = link.textContent;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allow = 'encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    byId('riverOnlineSource').href = link.href;
    player.replaceChildren(iframe);
    online.showModal();
   });
  }
 }
 online.addEventListener('close', () => player.replaceChildren());
 let selection = null;
 let playbackRequested = false;

 byId('realRiversLaunch').onclick = () => {
  byId('workoutPanel').close();
  dialog.showModal();
 };
 function leaveFilm() {
  selection = null;
  film.pause();
  film.removeAttribute('src');
  film.load();
  document.body.classList.remove('real-river');
  closeFilm.hidden = info.hidden = film.hidden = true;
 }
 closeFilm.onclick = leaveFilm;
 for (const button of dialog.querySelectorAll('[data-film]')) {
  button.onclick = () => {
   selection = films[button.dataset.film];
   film.src = 'media/riprese/' + selection.file;
   film.load();
   document.body.classList.add('real-river');
   info.textContent = selection.label;
   closeFilm.hidden = info.hidden = film.hidden = false;
   dialog.close();
  };
 }
 function update() {
  if (!selection || film.error || film.ended) return;
  const state = window.lakeState;
  const speed = state?.visualSpeed || 0;
  if (!state?.running || speed < .1 || document.hidden) {
   film.pause();
   return;
  }
  film.playbackRate = Math.max(.55, Math.min(1.65, speed / 2.4));
  if (film.paused && !playbackRequested) {
   playbackRequested = true;
   film.play().catch(error => {
    if (error.name !== 'AbortError' && selection) {
     info.textContent = 'Tocca la ripresa per avviare il video.';
    }
   }).finally(() => { playbackRequested = false; });
  }
 }
 film.addEventListener('click', update);
 film.addEventListener('playing', () => { if (selection) info.textContent = selection.label; });
 film.addEventListener('ended', () => { if (selection) info.textContent = 'Fine della ripresa · premi Torna al 3D per continuare.'; });
 film.addEventListener('error', () => { if (selection) info.textContent = 'Ripresa non disponibile · puoi tornare al 3D.'; });
 document.addEventListener('visibilitychange', update);
 setInterval(update, 160);
})();

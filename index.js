'use strict';
// Starts the scene once the window has a real size, and wires it to the main process.
(function boot() {
  if (innerWidth < 10 || innerHeight < 10) return setTimeout(boot, 100);
  const api = window.yugure;
  api.getSettings().then(s => {
    const scene = window.Yugure.start(document.getElementById('c'), {});
    const music = window.YugureMusic((_st, status) => api.musicStatus(status));
    scene.music(music.state);

    // Ask macOS for the sound only when music is on. A "no" is final; other errors
    // are retried at most 3 times with growing waits.
    let tries = 0, retry = null, wanted = false;
    async function wantMusic(on) {
      wanted = on; clearTimeout(retry);
      if (!on) { if (music.running) music.stop(); return; }
      if (music.running) return;
      const r = await music.start();
      if (!wanted) { if (r.ok) music.stop(); return; }
      if (r.ok) { tries = 0; api.musicStatus('quiet'); return; }
      if (r.err === 'NotAllowedError' || r.err === 'SecurityError') { api.musicStatus('denied:' + r.err); return; }
      api.musicStatus('error:' + r.err);
      if (tries < 3) retry = setTimeout(() => wantMusic(true), [5, 15, 45][tries++] * 1000);
    }

    function apply(n) {
      scene.set({ bloomMode: n.bloomMode, skyMode: n.skyMode, weatherMode: n.weatherMode, saver: n.saver });
      scene.demoDance(n.demoDance);
      scene.setPaused(!!n.paused);
      wantMusic(!!(n.music && n.musicAllowed && !n.paused));
    }
    apply(s);
    api.onSettings(apply);
    api.onCursor(p => scene.cursor(p.x, p.y));
    api.onGolden(() => scene.goldenBird());
  });
})();

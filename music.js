'use strict';
// Listens to what the Mac is playing (nothing is recorded or saved) and finds the beat.
// Bass energy + spectral flux give onsets; a beat clock locks onto tempo and phase so
// the dance keeps time through quiet kicks and busy parts.
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  window.YugureMusic = function (report) {
    const st = { playing: false, pulse: 0, bass: 0, beat: 0 };
    let ctx = null, an = null, buf = null, prev = null, stream = null, timer = null, running = false;
    let bassAvg = 0.1, fluxAvg = 0.01, lastOnset = 0, period = 0.5, nextBeat = 0, lastSound = -99;
    const intervals = [];

    async function start() {
      if (running) return { ok: true };
      let timeout;
      try {
        // If macOS never answers (e.g. a stuck prompt), give up quietly after 8 s.
        stream = await Promise.race([
          navigator.mediaDevices.getDisplayMedia({ audio: true, video: true }),
          new Promise((_, rej) => { timeout = setTimeout(() => rej(Object.assign(new Error('timeout'), { name: 'Timeout' })), 8000); }),
        ]);
      } catch (e) { return { ok: false, err: e.name || String(e) }; }
      finally { clearTimeout(timeout); }
      stream.getVideoTracks().forEach(t => t.stop()); // only the sound is used
      if (!stream.getAudioTracks().length) { stop(); return { ok: false, err: 'NoAudio' }; }
      ctx = new AudioContext({ latencyHint: 'interactive' });
      const src = ctx.createMediaStreamSource(stream);
      an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0;
      src.connect(an);
      buf = new Uint8Array(an.frequencyBinCount); prev = new Float32Array(an.frequencyBinCount);
      running = true; tick();
      return { ok: true };
    }
    function stop() {
      running = false; clearTimeout(timer);
      if (stream) stream.getTracks().forEach(t => t.stop());
      if (ctx) ctx.close().catch(() => {});
      stream = ctx = an = null; st.playing = false; report && report(st, 'off');
    }
    function tick() {
      if (!running) return;
      analyse();
      timer = setTimeout(tick, st.playing ? 16 : 200); // check rarely while it's quiet
    }
    let lastStatus = '';
    function analyse() {
      const now = performance.now() / 1000;
      an.getByteFrequencyData(buf);
      const binHz = ctx.sampleRate / an.fftSize, b0 = Math.max(1, Math.floor(40 / binHz)), b1 = Math.ceil(160 / binHz);
      let bass = 0; for (let i = b0; i <= b1; i++) bass += buf[i]; bass /= (b1 - b0 + 1) * 255;
      let flux = 0, total = 0;
      for (let i = 0; i < buf.length; i++) { const v = buf[i] / 255; total += v; const d = v - prev[i]; if (d > 0) flux += d; prev[i] = v; }
      total /= buf.length; flux /= buf.length;
      if (total > 0.015) lastSound = now;
      bassAvg = bassAvg * 0.97 + bass * 0.03; fluxAvg = fluxAvg * 0.95 + flux * 0.05;

      const kick = bass > bassAvg * 1.3 && bass > 0.22, change = flux > fluxAvg * 1.8 && flux > 0.015;
      if ((kick || change) && now - lastOnset > 0.22) {
        const iv = now - lastOnset; lastOnset = now;
        if (iv > 0.27 && iv < 1.2) { intervals.push(iv); if (intervals.length > 16) intervals.shift(); const s = [...intervals].sort((a, b) => a - b); period = s[s.length >> 1]; }
        const err = now - nextBeat; if (Math.abs(err) < period * 0.3) nextBeat += err * 0.35; // nudge the phase
        if (kick && bass > bassAvg * 1.55) st.bass = 1;
      }
      if (now >= nextBeat) { if (now - nextBeat > period * 2) nextBeat = now; nextBeat += period; st.beat++; }
      const ph = (now - (nextBeat - period)) / period;
      st.pulse = Math.exp(-clamp(ph, 0, 1) * 6);
      st.bass *= 0.85;
      st.playing = now - lastSound < 5; // keep dancing through short quiet gaps
      const status = st.playing ? 'listening' : 'quiet';
      if (status !== lastStatus) { lastStatus = status; report && report(st, status); }
    }
    return { start, stop, state: st, get running() { return running; } };
  };
})();

'use strict';
// The settings window: every control writes straight to the main process, which saves it
// and updates the wallpaper right away.
(function () {
  // Outside the app (e.g. a browser preview) use a stand-in so the page still renders.
  const api = window.yugure || (() => {
    let s = { music: true, demoDance: false, musicStatus: 'listening', skyMode: 'time', bloomMode: 'time', weatherMode: 'auto', battery: 'onBattery', paused: false, openAtLogin: false, version: 'dev', packaged: true };
    const subs = []; const emit = () => subs.forEach(cb => cb(s));
    return { getAll: async () => s, onAll: cb => subs.push(cb), set: (k, v) => { s = { ...s, [k]: v }; emit(); }, setDemo: v => { s = { ...s, demoDance: v }; emit(); }, openPrivacy() {}, quit() {} };
  })();

  const STATUS = {
    listening: ['ok', 'تسمع موسيقاك الحين، والطبيعة ترقص 🎶'],
    quiet: ['warn', 'تنتظر موسيقى… شغّلي أغنية'],
    off: ['', 'السماع مقفل'],
    denied: ['bad', 'ما فيه صلاحية للصوت'],
    error: ['bad', 'ما قدرت تسمع الصوت، بتحاول مرة ثانية'],
  };
  const SECTIONS = [
    { title: '🎵 الموسيقى', music: true, rows: [
      { toggle: 'music', label: 'ترقص على موسيقاي' },
      { toggle: 'demoDance', label: 'رقصة تجريبية (بدون موسيقى)' },
    ], hint: 'مع الموسيقى: نسمة تمر على العشب، الشجرة تهتز وتطيّر بتلاتها، والكوي يقفز من البحيرة.' },
    { title: '🌄 السما', seg: 'skyMode', opts: [['time', 'تتبع الوقت'], ['sunset', 'غروب دايمًا'], ['demo', 'عرض سريع']],
      hint: 'تتبع الوقت: شروق الصبح، سما زرقا بالنهار، غروب، وقمر ونجوم بالليل.' },
    { title: '🌸 الساكورا', seg: 'bloomMode', opts: [['time', 'تتبع الوقت'], ['always', 'مزهرة دايمًا'], ['demo', 'عرض سريع']],
      hint: 'تتفتح من ٥ لـ ٩ الصبح، وتقفل من ٦ لـ ١٠ بالليل.' },
    { title: '🌧️ الطقس', seg: 'weatherMode', opts: [['auto', 'تلقائي'], ['clear', 'صافي'], ['rain', 'مطر'], ['snow', 'ثلج']],
      hint: 'تلقائي: مطر خفيف أحيانًا لمدة ٢٠ دقيقة.' },
    { title: '🔋 توفير البطارية', seg: 'battery', opts: [['onBattery', 'على البطارية'], ['always', 'دايمًا'], ['never', 'أبدًا']] },
    { title: '⚙️ عام', rows: [
      { toggle: 'paused', label: 'إيقاف الحركة مؤقتًا' },
      { toggle: 'openAtLogin', label: 'التشغيل مع بداية الجهاز', needsPackaged: true },
    ], hint: 'تقدرين تفتحين هالنافذة أي وقت: افتحي Yugure من Launchpad أو Applications.' },
  ];

  const main = document.getElementById('main');
  const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); for (const k of [].concat(kids)) if (k) e.append(k); return e; };
  let state = null;

  function render() {
    main.textContent = '';
    for (const sec of SECTIONS) {
      const box = el('section', {}, el('h2', { textContent: sec.title }));
      if (sec.music) {
        const [cls, text] = STATUS[state.musicStatus] || STATUS.off;
        const st = el('div', { className: 'status' }, [el('span', { className: 'dot ' + cls }), el('span', { textContent: text })]);
        if (state.musicStatus === 'denied') st.append(el('button', { className: 'link', textContent: 'افتحي الإعدادات', onclick: () => api.openPrivacy() }));
        box.append(st);
      }
      if (sec.seg) {
        const seg = el('div', { className: 'seg', role: 'radiogroup' });
        for (const [val, label] of sec.opts) {
          seg.append(el('button', { className: state[sec.seg] === val ? 'on' : '', textContent: label, role: 'radio', ariaChecked: String(state[sec.seg] === val), onclick: () => api.set(sec.seg, val) }));
        }
        box.append(seg);
      }
      for (const r of sec.rows || []) {
        const on = !!state[r.toggle], disabled = r.needsPackaged && !state.packaged;
        const sw = el('button', { className: 'switch' + (on ? ' on' : ''), role: 'switch', ariaChecked: String(on), ariaLabel: r.label, disabled,
          onclick: () => r.toggle === 'demoDance' ? api.setDemo(!on) : api.set(r.toggle, !on) });
        box.append(el('div', { className: 'row' }, [el('span', { textContent: r.label }), sw]));
      }
      if (sec.hint) box.append(el('p', { className: 'hint', textContent: sec.hint }));
      main.append(box);
    }
    document.getElementById('ver').textContent = 'النسخة ' + state.version;
  }

  api.getAll().then(s => { state = s; render(); });
  api.onAll(s => { state = s; render(); });
  document.getElementById('quit').onclick = () => api.quit();
})();

/* ============================================================
   CyberQuiz — Ambiance sonore (audio.js)
   À inclure dans chaque page :  <script src="audio.js" defer></script>

   Toute la musique et tous les sons sont SYNTHÉTISÉS en direct
   avec la Web Audio API : aucun fichier MP3, donc aucun droit
   d'auteur, rien à télécharger et tout marche hors-ligne.

   Utilisation depuis une autre page / un autre script :
     CyberSon.play('correct');   // 'hover', 'click', 'nav', 'back', 'correct', 'wrong',
                                 // 'finish-good', 'finish-bad', 'achievement',
                                 // 'toggle-on', 'toggle-off', 'boot'
     CyberSon.openPanel();       // ouvre le panneau de réglages

   Les navigateurs interdisent de jouer du son avant la première
   interaction (clic, touche) sur la page : la musique démarre donc
   au premier clic, en fondu.
   ============================================================ */
(function () {
  'use strict';

  const STORE = 'cyberquiz_audio';
  const SESSION_BAR = 'cyberquiz_music_bar';   // pour enchaîner la musique d'une page à l'autre
  const appMode = () => document.documentElement.classList.contains('app-mode') ||
    matchMedia('(display-mode: standalone)').matches || navigator.standalone === true ||
    sessionStorage.getItem('cyberquiz_preview_app') === '1';

  /* ── Réglages (sauvegardés) ── */
  function loadSettings() {
    const defaults = { music: null, sfx: true, musicVol: 0.35, sfxVol: 0.6 };
    try { return Object.assign(defaults, JSON.parse(localStorage.getItem(STORE)) || {}); }
    catch { return defaults; }
  }
  const settings = loadSettings();
  // Musique : activée par défaut dans l'application installée, désactivée sur le site web.
  const musicOn = () => settings.music === null ? appMode() : settings.music;
  function saveSettings() { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* stockage bloqué */ } }

  /* ── Moteur audio (créé au premier besoin) ── */
  let ctx = null, master, musicBus, sfxBus, delay, reverb, panner = null, unlocked = false;
  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);

    musicBus = ctx.createGain(); musicBus.gain.value = 0;
    sfxBus = ctx.createGain(); sfxBus.gain.value = settings.sfx ? settings.sfxVol : 0;
    // Les effets passent par un « panoramique » : le son suit un peu la position de la souris
    panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    musicBus.connect(master);
    if (panner) sfxBus.connect(panner).connect(master); else sfxBus.connect(master);

    // Réverbération douce pour les sons d'interface (ambiance « console de salon »).
    // La réponse impulsionnelle est fabriquée en code : un souffle stéréo qui s'éteint en ~1,4 s.
    const len = Math.floor(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.6);
    }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    const verbTone = ctx.createBiquadFilter(); verbTone.type = 'lowpass'; verbTone.frequency.value = 4200;
    reverb = ctx.createGain(); reverb.gain.value = 1;
    reverb.connect(conv).connect(verbTone).connect(sfxBus);

    // Écho léger pour l'arpège de la musique
    delay = ctx.createDelay(1); delay.delayTime.value = 0.357;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    const dlFilter = ctx.createBiquadFilter(); dlFilter.type = 'lowpass'; dlFilter.frequency.value = 2200;
    delay.connect(dlFilter).connect(fb).connect(delay);
    dlFilter.connect(wet).connect(musicBus);
    return ctx;
  }

  const midi = n => 440 * Math.pow(2, (n - 69) / 12);

  /* Joue une note simple avec enveloppe ADSR */
  function tone({ freq, type = 'sine', start = 0, dur = 0.15, vol = 0.3, attack = 0.005, release = 0.08,
                  to = null, bus = sfxBus, filter = null, detune = 0 }) {
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    osc.detune.value = detune;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.setValueAtTime(vol, t0 + Math.max(attack, dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + release);
    let node = osc;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; node.connect(f); node = f; }
    node.connect(g).connect(bus);
    osc.start(t0); osc.stop(t0 + dur + release + 0.05);
  }

  /* Bruit filtré (souffle, « whoosh ») */
  let noiseBuffer = null;
  function getNoise() {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }
  function noise({ start = 0, dur = 0.25, vol = 0.15, from = 400, to = 3000, q = 0.8, bus = sfxBus, type = 'bandpass' }) {
    const t0 = ctx.currentTime + start;
    const src = ctx.createBufferSource(); src.buffer = getNoise();
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t0); f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  /* ============================================================
     TIMBRES
     Inspiration : l'interface de la PS5 (sons de verre, ronds et
     aériens, avec beaucoup d'espace) — mais tout est composé ici,
     en code : aucun son n'est copié.
     ============================================================ */

  /* Note de verre : une fondamentale douce + un partiel « cloche »
     non harmonique (×2,76) qui s'éteint vite, le tout un peu réverbéré.
     wet = part envoyée dans la réverbération (0 à 1). */
  function glass(freq, { start = 0, vol = 0.08, decay = 0.5, wet = 0.45, bell = 0.35, attack = 0.004, bus = null, send = null } = {}) {
    const t0 = ctx.currentTime + start;
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500; lp.Q.value = 0.2;
    [[1, vol, decay], [2.76, vol * bell, decay * 0.28], [5.4, vol * bell * 0.25, decay * 0.12], [2, vol * 0.12, decay * 0.6]].forEach(([mult, v, dec]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(v, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dec);
      o.connect(g).connect(lp);
      o.start(t0); o.stop(t0 + attack + dec + 0.05);
    });
    lp.connect(out);
    const dry = ctx.createGain(); dry.gain.value = 1 - wet * 0.55;
    const snd = ctx.createGain(); snd.gain.value = wet;
    out.connect(dry).connect(bus || sfxBus);
    out.connect(snd).connect(send || reverb);
  }
  // Ancien nom conservé (utilisé par la musique et d'éventuels ajouts)
  const mallet = (freq, o = {}) => glass(freq, Object.assign({ bell: o.bright != null ? o.bright * 2 : 0.3, decay: o.decay || 0.35 }, o));

  /* « Toc » très court et étouffé : le contact du doigt sur le verre */
  function tick({ start = 0, vol = 0.05, freq = 2600 } = {}) {
    const t0 = ctx.currentTime + start;
    const src = ctx.createBufferSource(); src.buffer = getNoise();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
    src.connect(bp).connect(g).connect(sfxBus);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + 0.04);
  }

  /* Coup sourd et rond (validation) : sinus grave dont la hauteur chute très vite */
  function thump({ start = 0, vol = 0.22, from = 190, to = 70, dur = 0.16 } = {}) {
    const t0 = ctx.currentTime + start;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(from, t0); o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(sfxBus); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  /* Souffle d'air (transition entre deux pages) */
  const air = (o = {}) => noise(Object.assign({ dur: 0.5, vol: 0.02, from: 500, to: 4000, q: 0.5 }, o));

  /* ============================================================
     EFFETS SONORES
     Gamme de référence : Ré majeur pentatonique (Ré, Mi, Fa#, La, Si),
     donc tous les sons s'accordent entre eux et avec la musique.
     ============================================================ */
  const PENTA = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95];   // Ré5 → Si6
  let hoverStep = 0;
  const SFX = {
    // Passage sur un élément : minuscule « tic » de verre, la hauteur varie un peu
    // selon le déplacement (comme quand on parcourt les tuiles d'un menu de console)
    hover() {
      hoverStep = (hoverStep + (Math.random() < 0.5 ? 1 : 2)) % 4;
      tick({ vol: 0.03, freq: 3200 });
      glass(midi(PENTA[5 + hoverStep]), { vol: 0.028, decay: 0.09, wet: 0.3, bell: 0.15, attack: 0.002 });
    },
    // Validation : coup rond + accord de verre qui « fleurit » dans la réverbération
    click() {
      thump({ vol: 0.16, from: 210, to: 90, dur: 0.12 });
      glass(midi(81), { vol: 0.07, decay: 0.42, wet: 0.55 });
      glass(midi(88), { start: 0.018, vol: 0.04, decay: 0.55, wet: 0.65, bell: 0.2 });
    },
    // Ouverture d'une page : souffle qui monte + deux notes qui s'élèvent
    nav() {
      air({ dur: 0.55, vol: 0.022, from: 400, to: 5200 });
      thump({ vol: 0.1, from: 160, to: 80, dur: 0.18 });
      glass(midi(78), { vol: 0.055, decay: 0.5, wet: 0.6 });
      glass(midi(85), { start: 0.075, vol: 0.05, decay: 0.7, wet: 0.7 });
      glass(midi(90), { start: 0.15, vol: 0.025, decay: 0.9, wet: 0.8, bell: 0.15 });
    },
    // Retour : la même idée, à l'envers
    back() {
      air({ dur: 0.45, vol: 0.018, from: 4500, to: 500 });
      glass(midi(85), { vol: 0.05, decay: 0.4, wet: 0.55 });
      glass(midi(78), { start: 0.075, vol: 0.05, decay: 0.6, wet: 0.65 });
    },
    // Bonne réponse : petit arpège lumineux (Ré, Fa#, La, Mi aigu)
    correct() {
      [74, 78, 81, 88].forEach((n, i) => glass(midi(n), { start: i * 0.055, vol: 0.075 - i * 0.008, decay: 0.55, wet: 0.5 }));
      air({ start: 0.12, dur: 0.6, vol: 0.012, from: 5000, to: 9000, type: 'highpass' });
    },
    // Mauvaise réponse : deux notes graves étouffées, sans agressivité
    wrong() {
      thump({ vol: 0.14, from: 150, to: 70, dur: 0.2 });
      [[62, 0], [61, 0.12]].forEach(([n, s]) => tone({ freq: midi(n), type: 'triangle', start: s, dur: 0.2, vol: 0.07, filter: 700, release: 0.25 }));
    },
    // Fin de quiz réussie : cascade montante puis accord qui s'ouvre
    'finish-good'() {
      [69, 74, 76, 78, 81, 86, 88, 93].forEach((n, i) => glass(midi(n), { start: i * 0.06, vol: 0.06, decay: 0.7, wet: 0.6 }));
      [62, 69, 73, 76].forEach(n => tone({ freq: midi(n), type: 'sine', start: 0.45, dur: 1.4, vol: 0.035, attack: 0.25, release: 1.2 }));
      air({ start: 0.4, dur: 1.2, vol: 0.015, from: 3000, to: 10000, type: 'highpass' });
    },
    'finish-bad'() {
      [81, 78, 76, 74].forEach((n, i) => glass(midi(n), { start: i * 0.11, vol: 0.055, decay: 0.6, wet: 0.55 }));
      tone({ freq: midi(59), type: 'sine', start: 0.45, dur: 1, vol: 0.05, attack: 0.2, release: 0.9 });
    },
    // Succès débloqué : « pop » brillant, gerbe d'étincelles et accord
    achievement() {
      thump({ vol: 0.12, from: 300, to: 120, dur: 0.1 });
      air({ dur: 0.8, vol: 0.04, from: 4000, to: 12000, type: 'highpass' });
      [86, 90, 93, 98, 102].forEach((n, i) => glass(midi(n), { start: 0.04 + i * 0.045, vol: 0.05, decay: 0.5, wet: 0.65, bell: 0.5 }));
      [62, 69, 74, 78].forEach(n => tone({ freq: midi(n), type: 'triangle', start: 0.18, dur: 1.2, vol: 0.03, attack: 0.08, release: 1, filter: 2200 }));
    },
    'toggle-on'() { tick({ vol: 0.04 }); glass(midi(81), { vol: 0.05, decay: 0.25, wet: 0.4 }); glass(midi(88), { start: 0.06, vol: 0.05, decay: 0.35, wet: 0.45 }); },
    'toggle-off'() { tick({ vol: 0.04 }); glass(midi(88), { vol: 0.045, decay: 0.25, wet: 0.4 }); glass(midi(81), { start: 0.06, vol: 0.045, decay: 0.35, wet: 0.45 }); },
    // Clic sur une carte électronique du décor : petite séquence de démarrage
    boot() {
      [0, 1, 2, 3, 4, 5].forEach(i => tone({ freq: midi(86 + (i % 3) * 5), type: 'square', start: i * 0.045, dur: 0.025, vol: 0.018, filter: 3500, release: 0.02 }));
      glass(midi(74), { start: 0.3, vol: 0.06, decay: 0.6, wet: 0.6 });
      glass(midi(81), { start: 0.36, vol: 0.05, decay: 0.8, wet: 0.7 });
    }
  };

  /* Le son vient légèrement de la gauche ou de la droite selon l'endroit où l'on agit */
  let panX = 0;
  window.addEventListener('pointerdown', e => { panX = (e.clientX / innerWidth) * 2 - 1; }, { capture: true, passive: true });
  window.addEventListener('pointermove', e => { panX = (e.clientX / innerWidth) * 2 - 1; }, { passive: true });

  function play(name) {
    if (!settings.sfx || !SFX[name]) return;
    if (Array.isArray(window.__cyberSonLog)) window.__cyberSonLog.push(name);   // journal de test (facultatif)
    if (!ensureContext()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    try { if (panner) panner.pan.setTargetAtTime(Math.max(-0.4, Math.min(0.4, panX * 0.4)), ctx.currentTime, 0.01); SFX[name](); } catch { /* jamais bloquant */ }
  }

  /* ============================================================
     MUSIQUE D'AMBIANCE — générée en direct, sans fin
     Esprit « écran d'accueil de console » : de grandes nappes qui
     respirent lentement, quelques notes de verre qui scintillent,
     un souffle d'air, aucune batterie.
     Accords (8 s chacun) : Ré maj9 – Si m11 – Sol maj7(#11) – La sus2.
     ============================================================ */
  const CHORD_LEN = 8;
  const CHORDS = [
    { root: 38, notes: [50, 57, 61, 64, 66] },   // Ré maj9
    { root: 35, notes: [47, 54, 57, 61, 64] },   // Si m11
    { root: 31, notes: [43, 50, 54, 57, 61] },   // Sol maj7(#11)
    { root: 33, notes: [45, 52, 57, 59, 64] }    // La sus2
  ];
  let musicTimer = null, musicPlaying = false, bar = 0, nextChord = 0, nextSparkle = 0, padFilter = null, airNode = null;

  function padChord(chord, t) {
    const len = CHORD_LEN + 3;                                 // les accords se chevauchent (fondu enchaîné)
    chord.notes.forEach((n, i) => [-6, 6].forEach(dt => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = midi(n); o.detune.value = dt + (Math.random() - .5) * 4;
      const v = 0.024 - i * 0.002;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 2.8);
      g.gain.setValueAtTime(v, t + len - 3.5);
      g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(g); g.connect(padFilter); g.connect(musicVerbIn);
      o.start(t); o.stop(t + len + 0.1);
    }));
    // Basse très douce, qui gonfle puis s'efface
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = midi(chord.root + 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 3);
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g).connect(musicBus); o.start(t); o.stop(t + len + 0.1);
  }

  function sparkle(chord, t) {
    // 1 à 3 notes de verre dans l'aigu, tirées de la gamme et de l'accord
    const pool = [...PENTA.slice(0, 7), ...chord.notes.map(n => n + 24)];
    const count = Math.random() < 0.55 ? 1 : (Math.random() < 0.7 ? 2 : 3);
    for (let i = 0; i < count; i++) {
      const n = pool[Math.floor(Math.random() * pool.length)];
      const start = t - ctx.currentTime + i * (0.18 + Math.random() * 0.12);
      glass(midi(n), { start, vol: 0.03 + Math.random() * 0.02, decay: 1.6, wet: 0.8, bell: 0.25, attack: 0.01, bus: musicBus, send: musicVerbIn });
    }
  }

  let musicVerbIn = null;
  function buildMusicChain() {
    if (padFilter) return;
    padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 1100; padFilter.Q.value = 0.5;
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    lfo.frequency.value = 0.04; lfoGain.gain.value = 500;
    lfo.connect(lfoGain).connect(padFilter.frequency); lfo.start();
    padFilter.connect(musicBus);
    // Grande réverbération (≈ 5 s) propre à la musique
    const len = Math.floor(ctx.sampleRate * 5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    const tone2 = ctx.createBiquadFilter(); tone2.type = 'lowpass'; tone2.frequency.value = 3800;
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    musicVerbIn = ctx.createGain(); musicVerbIn.gain.value = 1;
    musicVerbIn.connect(conv).connect(tone2).connect(wet).connect(musicBus);
    // Souffle d'air continu, filtré, qui se déplace lentement
    const src = ctx.createBufferSource(); src.buffer = getNoise(); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.7;
    const lfo2 = ctx.createOscillator(), lg2 = ctx.createGain(); lfo2.frequency.value = 0.03; lg2.gain.value = 700;
    lfo2.connect(lg2).connect(bp.frequency); lfo2.start();
    airNode = ctx.createGain(); airNode.gain.value = 0.006;
    src.connect(bp).connect(airNode).connect(musicBus); src.start();
  }

  function startMusic() {
    if (musicPlaying || !musicOn() || !ensureContext()) return;
    if (ctx.state !== 'running') return;          // attend la première interaction
    musicPlaying = true;
    buildMusicChain();
    // Reprend la progression là où la page précédente s'était arrêtée.
    bar = parseInt(sessionStorage.getItem(SESSION_BAR) || '0', 10) || 0;
    const now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setValueAtTime(musicBus.gain.value, now);
    musicBus.gain.linearRampToValueAtTime(settings.musicVol, now + 3);   // long fondu d'entrée
    nextChord = now + 0.1; nextSparkle = now + 1.5;
    musicTimer = setInterval(() => {
      const horizon = ctx.currentTime + 1;
      while (nextChord < horizon) {
        padChord(CHORDS[bar % CHORDS.length], nextChord);
        nextChord += CHORD_LEN; bar++;
        try { sessionStorage.setItem(SESSION_BAR, String(bar)); } catch { /* ignoré */ }
      }
      while (nextSparkle < horizon) {
        sparkle(CHORDS[(bar + 3) % CHORDS.length], nextSparkle);
        nextSparkle += 1.6 + Math.random() * 2.6;
      }
    }, 200);
  }

  function stopMusic(fade = 0.8) {
    if (!musicPlaying) return;
    musicPlaying = false;
    const now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setValueAtTime(musicBus.gain.value, now);
    musicBus.gain.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => { if (!musicPlaying) clearInterval(musicTimer); }, fade * 1000 + 50);
  }

  /* ── Déblocage au premier geste (règle des navigateurs) ── */
  function unlock() {
    if (unlocked) return;
    if (!ensureContext()) return;
    ctx.resume().then(() => { unlocked = true; startMusic(); }).catch(() => {});
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  // Certains navigateurs autorisent le son si l'utilisateur a déjà interagi avec le site : on tente.
  window.addEventListener('load', () => { if (musicOn()) { ensureContext(); if (ctx && ctx.state === 'running') { unlocked = true; startMusic(); } } });

  // Pause quand l'onglet est caché, reprise au retour.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { stopMusic(0.3); }
    else if (unlocked && musicOn()) { ctx.resume().then(startMusic).catch(() => {}); }
  });

  /* ── Sons automatiques sur les éléments interactifs ── */
  const INTERACTIVE = 'button, a[href], [role="button"], input[type="checkbox"], input[type="radio"], .quiz-card, tr.row';
  const isBack = elt => elt.matches('.nav-back, #prevBtn, #backToResultBtn') ||
    (elt.tagName === 'A' && /(^|\/)(accueil|index)\.html(#.*)?$/.test(elt.getAttribute('href') || '') && !elt.classList.contains('app-tab'));

  document.addEventListener('click', e => {
    const elt = e.target.closest('button, a, [role="button"], input[type="checkbox"], input[type="radio"]');
    if (!elt || elt.closest('[data-sound="none"]') || elt.disabled) return;
    if (isBack(elt)) play('back');
    else if (elt.tagName === 'A' && elt.href && !elt.target && new URL(elt.href, location.href).origin === location.origin &&
        !elt.getAttribute('href').startsWith('#')) play('nav');
    else play('click');
  }, true);

  // Comme sur SteamOS : un petit son à chaque fois que le focus change d'élément,
  // à la souris (survol) comme au clavier (Tab, flèches). Pas sur écran tactile.
  let lastHover = null, lastHoverAt = 0, keyboardNav = false;
  window.addEventListener('keydown', e => { if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) keyboardNav = true; }, true);
  window.addEventListener('pointerdown', () => { keyboardNav = false; }, true);
  function hoverSound(elt) {
    if (!elt || elt === lastHover || elt.disabled || elt.closest('[data-sound="none"]')) return;
    lastHover = elt;
    const now = performance.now();
    if (now - lastHoverAt < 70) return;    // évite la « mitraillette » en passant vite sur une liste
    lastHoverAt = now;
    if (unlocked) play('hover');
  }
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const elt = e.target.closest(INTERACTIVE);
    if (!elt) { lastHover = null; return; }
    hoverSound(elt);
  }, true);
  document.addEventListener('focusin', e => {
    if (!keyboardNav) return;
    hoverSound(e.target.closest(INTERACTIVE));
  }, true);

  /* ============================================================
     PANNEAU DE RÉGLAGES DU SON
     ============================================================ */
  function injectStyles() {
    if (document.getElementById('cs-audio-styles')) return;
    const css = document.createElement('style');
    css.id = 'cs-audio-styles';
    css.textContent = `
      .snd-fab { position:fixed; left:16px; bottom:calc(16px + env(safe-area-inset-bottom)); z-index:9000; width:44px; height:44px; border-radius:50%;
        display:grid; place-items:center; font-size:1.15rem; cursor:pointer; color:#e8eaf6;
        background:rgba(13,20,48,.92); border:1px solid rgba(0,191,255,.35); box-shadow:0 6px 20px rgba(0,0,0,.45); backdrop-filter:blur(6px); }
      .snd-fab:hover { border-color:#00bfff; box-shadow:0 0 16px rgba(0,191,255,.3); }
      html.app-mode .snd-fab { display:none; }
      .snd-panel { position:fixed; left:16px; bottom:calc(70px + env(safe-area-inset-bottom)); z-index:9001; width:min(300px, calc(100vw - 32px)); padding:16px 18px;
        border-radius:16px; background:#0d1430f2; border:1px solid rgba(0,191,255,.3); color:#e8eaf6;
        font:.85rem 'Poppins',system-ui,sans-serif; box-shadow:0 18px 50px rgba(0,0,0,.55); backdrop-filter:blur(10px); }
      html.app-mode .snd-panel { left:50%; transform:translateX(-50%); bottom:calc(84px + env(safe-area-inset-bottom)); }
      .snd-panel h2 { margin:0 0 12px; font-size:.95rem; display:flex; justify-content:space-between; align-items:center; }
      .snd-panel h2 button { background:none; border:0; color:#9fb0c7; font-size:1.2rem; cursor:pointer; }
      .snd-row { display:grid; grid-template-columns:1fr auto; align-items:center; gap:6px 12px; padding:10px 0; border-top:1px solid rgba(255,255,255,.07); }
      .snd-row label { font-weight:600; }
      .snd-row small { grid-column:1/-1; color:#8fa0b8; font-size:.72rem; }
      .snd-row input[type=range] { grid-column:1/-1; width:100%; accent-color:#00bfff; }
      .snd-switch { position:relative; width:44px; height:24px; border-radius:99px; border:0; background:#2a3352; cursor:pointer; transition:background .2s; }
      .snd-switch::after { content:''; position:absolute; top:3px; left:3px; width:18px; height:18px; border-radius:50%; background:#fff; transition:transform .2s; }
      .snd-switch[aria-checked="true"] { background:#00bfff; }
      .snd-switch[aria-checked="true"]::after { transform:translateX(20px); }
      @media (prefers-reduced-motion:no-preference) { .snd-panel { animation:snd-in .22s ease both; } }
      @keyframes snd-in { from { opacity:0; translate:0 10px; } }
    `;
    document.head.append(css);
  }

  function fabIcon() { return (musicOn() || settings.sfx) ? '🔊' : '🔇'; }
  function updateFab() { const f = document.getElementById('snd-fab'); if (f) { f.textContent = fabIcon(); f.setAttribute('aria-label', 'Réglages du son (' + (settings.sfx || musicOn() ? 'activé' : 'coupé') + ')'); } }

  function openPanel() {
    injectStyles();
    const old = document.getElementById('snd-panel');
    if (old) { old.remove(); return; }
    unlock();
    const panel = document.createElement('div');
    panel.id = 'snd-panel'; panel.className = 'snd-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Réglages du son');
    const h = document.createElement('h2'); h.textContent = '🎧 Son';
    const close = document.createElement('button'); close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', 'Fermer');
    close.dataset.sound = 'none';
    close.onclick = () => panel.remove();
    h.append(close); panel.append(h);

    const row = (label, help, isOn, onToggle, vol, onVol) => {
      const r = document.createElement('div'); r.className = 'snd-row';
      const id = 'snd-' + label.replace(/\W/g, '');
      const l = document.createElement('label'); l.textContent = label; l.htmlFor = id;
      const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'snd-switch'; sw.id = id;
      sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(isOn())); sw.dataset.sound = 'none';
      sw.onclick = () => { onToggle(!isOn()); sw.setAttribute('aria-checked', String(isOn())); range.disabled = !isOn(); updateFab(); };
      const range = document.createElement('input'); range.type = 'range'; range.min = 0; range.max = 100; range.value = Math.round(vol() * 100);
      range.setAttribute('aria-label', 'Volume ' + label.toLowerCase()); range.disabled = !isOn();
      range.oninput = () => onVol(range.value / 100);
      const s = document.createElement('small'); s.textContent = help;
      r.append(l, sw, s, range);
      return r;
    };
    panel.append(
      row('Musique d’ambiance', 'Une boucle électro calme, générée en direct.', musicOn,
        on => { settings.music = on; saveSettings(); if (on) { unlock(); startMusic(); } else stopMusic(); },
        () => settings.musicVol,
        v => { settings.musicVol = v; saveSettings(); if (musicPlaying && ctx) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.05); }),
      row('Effets sonores', 'Clics, bonnes et mauvaises réponses, succès…', () => settings.sfx,
        on => { settings.sfx = on; saveSettings(); if (ensureContext()) sfxBus.gain.setTargetAtTime(on ? settings.sfxVol : 0, ctx.currentTime, 0.02); if (on) play('toggle-on'); },
        () => settings.sfxVol,
        v => { settings.sfxVol = v; saveSettings(); if (ensureContext()) { sfxBus.gain.setTargetAtTime(v, ctx.currentTime, 0.02); } play('click'); })
    );
    document.body.append(panel);
    const onKey = e => { if (e.key === 'Escape') { panel.remove(); document.removeEventListener('keydown', onKey); } };
    document.addEventListener('keydown', onKey);
    setTimeout(() => {
      const outside = e => { if (!panel.contains(e.target) && !e.target.closest('#snd-fab, [data-open-sound]')) { panel.remove(); document.removeEventListener('pointerdown', outside); } };
      document.addEventListener('pointerdown', outside);
    });
    panel.querySelector('.snd-switch').focus();
  }

  function addFab() {
    if (document.getElementById('snd-fab') || document.body.dataset.noAudioButton !== undefined) return;
    injectStyles();
    const b = document.createElement('button');
    b.id = 'snd-fab'; b.className = 'snd-fab'; b.type = 'button'; b.dataset.sound = 'none';
    b.onclick = openPanel;
    document.body.append(b);
    updateFab();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addFab); else addFab();

  /* Réglage depuis la page Paramètres : CyberSon.configure({ music, sfx, musicVol, sfxVol }) */
  function configure(p = {}) {
    if (typeof p.music === 'boolean') { settings.music = p.music; if (p.music) { unlock(); startMusic(); } else stopMusic(); }
    if (typeof p.sfx === 'boolean') { settings.sfx = p.sfx; if (ctx) sfxBus.gain.setTargetAtTime(p.sfx ? settings.sfxVol : 0, ctx.currentTime, 0.02); }
    if (typeof p.musicVol === 'number') { settings.musicVol = Math.min(1, Math.max(0, p.musicVol)); if (musicPlaying && ctx) musicBus.gain.setTargetAtTime(settings.musicVol, ctx.currentTime, 0.05); }
    if (typeof p.sfxVol === 'number') { settings.sfxVol = Math.min(1, Math.max(0, p.sfxVol)); if (ctx && settings.sfx) sfxBus.gain.setTargetAtTime(settings.sfxVol, ctx.currentTime, 0.02); }
    saveSettings(); updateFab();
  }
  window.CyberSon = { play, openPanel, startMusic, stopMusic, configure, get settings() { return { ...settings, music: musicOn() }; } };
})();

/* ============================================================
   CyberQuiz — Décor 3D (decor3d.js)
   Des cartes électroniques façon « Arduino Uno » modélisées en 3D
   traversent lentement le fond des pages, de gauche à droite.

   ▸ Tout est fabriqué en code (formes, circuits imprimés, textes
     sérigraphiés) : aucun modèle 3D ni image à télécharger.
   ▸ Moteur : three.js (licence MIT), copié dans assets/lib/.
   ▸ Clique sur une carte dans une zone vide de la page :
     elle « démarre » (LED qui clignotent) et fait un tour sur elle-même.
   ▸ Option « Animations réduites » ou réglage système équivalent :
     les cartes restent immobiles.
   ▸ Pour retirer le décor : supprimer la ligne
       <script type="module" src="decor3d.js"></script>
     dans les pages.
   ============================================================ */
import * as THREE from './assets/lib/three.module.min.js';

const root = document.documentElement;
const reduced = () => root.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const isLight = () => root.classList.contains('theme-light');
const isQuizPage = !!document.querySelector('.quiz-hero');
const isIntro = !!document.getElementById('terminal');

/* ── WebGL disponible ? Sinon on ne fait rien (le site marche sans). ── */
function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
}
// On laisse d'abord la page s'afficher (deux images), puis on construit la 3D.
if (webglOK() && !window.__cqDecor) { window.__cqDecor = true; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(start, 0))); }

function start() {
  performance.mark('decor-start');

  /* ── Toile plein écran, derrière le contenu ── */
  const canvas = document.createElement('canvas');
  canvas.id = 'cq-decor';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 10, 2000);
  camera.position.set(0, 0, 420);

  /* ── Reflets pour les métaux : petite « pièce » lumineuse virtuelle ── */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x05070d);
  const panel = (color, w, h, pos, rot) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(...pos); if (rot) m.rotation.set(...rot); envScene.add(m);
  };
  panel(0xffffff, 6, 3, [0, 4, 0], [Math.PI / 2, 0, 0]);       // grand plafonnier blanc
  panel(0x22c8ff, 3, 4, [-5, 0, 1], [0, Math.PI / 2, 0]);      // néon cyan à gauche
  panel(0x9b6bff, 3, 4, [5, 0, -1], [0, -Math.PI / 2, 0]);     // néon violet à droite
  panel(0x404858, 8, 8, [0, -4, 0], [Math.PI / 2, 0, 0]);      // sol
  scene.environment = pmrem.fromScene(envScene, 0.035).texture;

  /* ── Lumières ── */
  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x1a1030, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-1.2, 1.6, 2.2); scene.add(key);
  const rimC = new THREE.DirectionalLight(0x3cd2ff, 1.4); rimC.position.set(2.5, -0.6, 0.6); scene.add(rimC);
  const rimV = new THREE.DirectionalLight(0xa66bff, 1.1); rimV.position.set(-2.5, -1.2, -0.4); scene.add(rimV);

  /* ============================================================
     FABRICATION D'UNE CARTE (unités : millimètres)
     Format Uno : 68,6 × 53,3 mm, circuit de 1,6 mm d'épaisseur.
     ============================================================ */
  const W = 68.6, H = 53.3, T = 1.6;
  const OX = -W / 2, OY = -H / 2;            // pour centrer la carte sur l'origine
  const P = 2.54;                            // pas des connecteurs (0,1 pouce)

  /* Contour de la carte, avec le décrochement typique du bord droit */
  function outline() {
    const s = new THREE.Shape(), r = 1.6, p = (x, y) => [x + OX, y + OY];
    s.moveTo(...p(r, 0));
    s.lineTo(...p(64.8, 0)); s.lineTo(...p(68.6, 3.2)); s.lineTo(...p(68.6, 37.6)); s.lineTo(...p(66.0, 40.2));
    s.lineTo(...p(66.0, H - r)); s.quadraticCurveTo(...p(66.0, H), ...p(66.0 - r, H));
    s.lineTo(...p(r, H)); s.quadraticCurveTo(...p(0, H), ...p(0, H - r));
    s.lineTo(...p(0, r)); s.quadraticCurveTo(...p(0, 0), ...p(r, 0));
    [[14.0, 2.5], [15.3, 50.7], [66.1, 7.6], [66.1, 35.5]].forEach(([x, y]) => {
      const h = new THREE.Path(); h.absarc(x + OX, y + OY, 1.6, 0, Math.PI * 2, true); s.holes.push(h);
    });
    return s;
  }

  /* Sérigraphie et pistes de cuivre dessinées sur une image (dessus de la carte) */
  function silkscreen(seed) {
    const S = 12;                                   // pixels par millimètre
    const c = document.createElement('canvas'); c.width = Math.round(W * S); c.height = Math.round(H * S);
    const g = c.getContext('2d');
    const X = x => x * S, Y = y => (H - y) * S;     // repère : origine en bas à gauche
    // Vernis
    const grad = g.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, '#0b8a92'); grad.addColorStop(1, '#076b73');
    g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
    // Pistes (cuivre sous le vernis : un teal plus clair)
    let rnd = seed * 9301 + 49297;
    const rand = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
    g.strokeStyle = 'rgba(80, 220, 220, .28)'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 46; i++) {
      g.lineWidth = (rand() < .25 ? 0.9 : 0.45) * S;
      let x = 4 + rand() * 60, y = 4 + rand() * 45;
      g.beginPath(); g.moveTo(X(x), Y(y));
      for (let k = 0; k < 3; k++) {
        const horiz = rand() < .5, len = 4 + rand() * 16;
        if (horiz) x = Math.min(64, Math.max(3, x + (rand() < .5 ? -len : len)));
        else y = Math.min(50, Math.max(3, y + (rand() < .5 ? -len : len)));
        // segments à 45° comme sur un vrai routage
        g.lineTo(X(x), Y(y));
      }
      g.stroke();
      g.fillStyle = 'rgba(210, 180, 90, .9)';
      g.beginPath(); g.arc(X(x), Y(y), 0.55 * S, 0, Math.PI * 2); g.fill();   // via
    }
    // Plan de masse hachuré près de l'alimentation
    g.fillStyle = 'rgba(80, 220, 220, .10)'; g.fillRect(X(2), Y(30), 20 * S, 15 * S);
    // Pastilles dorées des connecteurs
    const pads = (x0, y, n) => { for (let i = 0; i < n; i++) { g.fillStyle = '#d9b55b'; g.beginPath(); g.arc(X(x0 + i * P + P / 2), Y(y), 0.8 * S, 0, 7); g.fill(); } };
    pads(17.8, 50.8, 10); pads(45.7, 50.8, 8); pads(26.7, 2.5, 8); pads(49.5, 2.5, 6);
    // Anneaux des trous de fixation
    [[14.0, 2.5], [15.3, 50.7], [66.1, 7.6], [66.1, 35.5]].forEach(([x, y]) => {
      g.strokeStyle = '#d9b55b'; g.lineWidth = 0.9 * S; g.beginPath(); g.arc(X(x), Y(y), 2.3 * S, 0, 7); g.stroke();
    });
    // Textes blancs
    g.fillStyle = '#f2f7f7'; g.strokeStyle = '#f2f7f7'; g.textBaseline = 'middle';
    const txt = (t, x, y, size, opts = {}) => {
      g.save(); g.translate(X(x), Y(y)); if (opts.rot) g.rotate(opts.rot);
      g.font = `${opts.weight || 700} ${size * S}px ${opts.font || 'Arial, Helvetica, sans-serif'}`;
      g.textAlign = opts.align || 'left'; g.fillText(t, 0, 0); g.restore();
    };
    txt('DIGITAL (PWM~)', 38, 46.2, 1.5, { align: 'center' });
    const dig = ['AREF', 'GND', '13', '12', '~11', '~10', '~9', '8', '7', '~6', '~5', '4', '~3', '2', 'TX 1', 'RX 0'];
    dig.forEach((t, i) => txt(t, 17.8 + (i < 10 ? i : i + 1) * P + P / 2, 48.0, 0.95, { rot: -Math.PI / 2, align: 'right' }));
    ['IOREF', 'RESET', '3V3', '5V', 'GND', 'GND', 'VIN'].forEach((t, i) => txt(t, 26.7 + (i + 1) * P + P / 2, 4.6, 0.95, { rot: -Math.PI / 2 }));
    ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].forEach((t, i) => txt(t, 49.5 + i * P + P / 2, 4.6, 0.95, { rot: -Math.PI / 2 }));
    txt('POWER', 37, 8.6, 1.3, { align: 'center' }); txt('ANALOG IN', 57, 8.6, 1.3, { align: 'center' });
    txt('ON', 57.6, 33, 1.1); txt('L', 26.6, 41, 1.1); txt('TX', 26.6, 38.5, 1.1); txt('RX', 26.6, 36, 1.1);
    txt('RESET', 7.2, 43.2, 1.1, { align: 'center' }); txt('ICSP', 60.6, 28.5, 1.1, { rot: -Math.PI / 2, align: 'center' });
    // Logo du projet : un bouclier avec une coche, puis le nom de la carte
    g.save(); g.translate(X(40), Y(31)); g.scale(S / 10, S / 10);
    g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath();
    g.moveTo(0, -40); g.lineTo(32, -28); g.lineTo(32, 0); g.quadraticCurveTo(30, 30, 0, 44); g.quadraticCurveTo(-30, 30, -32, 0); g.lineTo(-32, -28); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(-14, 2); g.lineTo(-3, 13); g.lineTo(17, -10); g.stroke(); g.restore();
    txt('CYBERQUIZ', 46, 33.2, 3.4, { font: '"Arial Black", Arial, sans-serif', weight: 900 });
    txt('UNO · CQ-' + (328 + seed), 46.2, 29.2, 1.6, { weight: 600 });
    txt('BAC PRO CIEL', 46.2, 26.2, 1.3, { weight: 600 });
    txt('★ fait main, soudé avec soin ★', 4, 25, 0.95, { weight: 500 });
    // Contour des composants (empreintes)
    g.lineWidth = 0.25 * S; g.strokeStyle = 'rgba(242,247,247,.85)';
    g.strokeRect(X(28.6), Y(18.2), 36.4 * S, 8.8 * S);           // support du microcontrôleur
    g.strokeRect(X(3.4), Y(51.2), 7.6 * S, 7.6 * S);             // bouton reset
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.repeat.set(1 / W, 1 / H); tex.offset.set(-OX / W, -OY / H);   // coordonnées de la forme → image
    return tex;
  }

  /* Dessous de la carte : quelques textes et des pistes (non inversés quand la carte se retourne) */
  function bottomTexture() {
    const S = 8, c = document.createElement('canvas'); c.width = Math.round(W * S); c.height = Math.round(H * S);
    const g = c.getContext('2d');
    g.fillStyle = '#06656c'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = 'rgba(80,220,220,.25)'; g.lineWidth = 3;
    for (let i = 0; i < 30; i++) { g.beginPath(); g.moveTo(Math.random() * c.width, Math.random() * c.height); g.lineTo(Math.random() * c.width, Math.random() * c.height); g.stroke(); }
    g.save(); g.translate(c.width, 0); g.scale(-1, 1);              // vu de dessous : on inverse pour rester lisible
    g.fillStyle = '#f2f7f7'; g.font = `700 ${4 * S}px Arial`; g.fillText('CyberQuiz', 6 * S, 22 * S);
    g.font = `500 ${1.8 * S}px Arial`; g.fillText('Apprendre à se protéger, une carte à la fois.', 6 * S, 28 * S);
    g.restore();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.set(1 / W, 1 / H); tex.offset.set(-OX / W, -OY / H);
    return tex;
  }

  /* Petit texte gravé sur le dessus d'une puce */
  function chipTexture(lines, w, h) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
    const g = c.getContext('2d');
    g.fillStyle = '#16171b'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 0; i < 400; i++) g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
    g.fillStyle = 'rgba(210,215,225,.62)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => { g.font = `${i ? 500 : 700} ${c.height * (i ? .16 : .22)}px Arial`; g.fillText(l, c.width / 2, c.height * (0.32 + i * 0.26)); });
    g.beginPath(); g.arc(c.width * 0.05, c.height * 0.5, c.height * 0.12, -Math.PI / 2, Math.PI / 2); g.fillStyle = '#0b0b0e'; g.fill();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  /* Dessus d'un connecteur femelle : rangée de trous carrés */
  function headerTexture(n) {
    const c = document.createElement('canvas'); c.width = 64 * n; c.height = 64;
    const g = c.getContext('2d'); g.fillStyle = '#17181c'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < n; i++) { g.fillStyle = '#050506'; g.fillRect(i * 64 + 20, 20, 24, 24); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(i * 64 + 20, 20, 24, 3); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }

  /* Halo lumineux pour les LED */
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  /* Matériaux partagés */
  const M = {
    pcbSide: new THREE.MeshStandardMaterial({ color: 0x0a6f76, roughness: 0.6 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xd7dbe0, metalness: 1, roughness: 0.28 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 1, roughness: 0.4 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.55 }),
    hole: new THREE.MeshStandardMaterial({ color: 0x030304, roughness: 1 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe3be62, metalness: 1, roughness: 0.25 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd1342f, roughness: 0.45 }),
    capTop: new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.9, roughness: 0.35 }),
    capSleeve: new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.5 }),
    smdBeige: new THREE.MeshStandardMaterial({ color: 0xb59a74, roughness: 0.6 }),
    smdBlack: new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.5 })
  };
  const outlineShape = outline();
  const pcbGeom = new THREE.ExtrudeGeometry(outlineShape, { depth: T, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 1, curveSegments: 8 });
  const faceGeom = new THREE.ShapeGeometry(outlineShape, 8);
  const bottomTex = bottomTexture();
  const headerTex = { 10: headerTexture(10), 8: headerTexture(8), 6: headerTexture(6) };
  const chipTex = chipTexture(['CQ328P-PU', '2648  AU  ★'], 35.6, 7.6);
  const chip2Tex = chipTexture(['CQ16U2', '·'], 5, 5);

  /* Boîte posée sur le circuit : x, y = coin bas-gauche en mm ; d = hauteur */
  function box(g, w, h, d, mat, x, y, z = T) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x + w / 2 + OX, y + h / 2 + OY, z + d / 2);
    g.add(m); return m;
  }
  function cyl(g, r, d, mat, x, y, z = T, seg = 20) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, seg), mat);
    m.rotation.x = Math.PI / 2; m.position.set(x + OX, y + OY, z + d / 2); g.add(m); return m;
  }
  // Boîte dont seule la face du dessus porte une image
  function topTextured(tex, base) {
    const top = base.clone(); top.map = tex; top.color = new THREE.Color(0xffffff);
    return [base, base, base, base, top, base];
  }

  // Deux sérigraphies seulement, partagées par toutes les cartes (démarrage plus rapide)
  const silkCache = {};
  const silkFor = seed => silkCache[seed % 2] || (silkCache[seed % 2] = new THREE.MeshStandardMaterial({ map: silkscreen(seed % 2 + 1), roughness: 0.42, metalness: 0.05 }));
  const bottomMat = new THREE.MeshStandardMaterial({ map: null, roughness: 0.5, side: THREE.BackSide });

  function makeBoard(seed) {
    const g = new THREE.Group();
    // Circuit imprimé
    const pcb = new THREE.Mesh(pcbGeom, [M.pcbSide, M.pcbSide]); g.add(pcb);
    const top = new THREE.Mesh(faceGeom, silkFor(seed));
    top.position.z = T + 0.16; g.add(top);
    if (!bottomMat.map) bottomMat.map = bottomTex;
    const bottom = new THREE.Mesh(faceGeom, bottomMat);
    bottom.position.z = -0.16; g.add(bottom);

    // Prise USB-B (dépasse du bord gauche)
    box(g, 16, 12, 10.9, M.metal, -6.4, 31.6);
    box(g, 0.6, 8.4, 7.2, M.hole, -6.7, 33.4, T + 1.8);
    box(g, 0.7, 4.6, 2.6, M.plastic, -6.5, 35.3, T + 4.1);
    // Prise d'alimentation (jack)
    box(g, 14, 9, 11, M.plastic, -1.9, 3.3);
    const jackHole = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.8, 24), M.hole);
    jackHole.rotation.z = Math.PI / 2; jackHole.position.set(-2.1 + OX, 7.8 + OY, T + 6.2); g.add(jackHole);
    // Condensateurs chimiques
    [[17.5, 6.5], [24.2, 6.5]].forEach(([x, y]) => {
      cyl(g, 3.1, 6.2, M.capSleeve, x, y);
      cyl(g, 3.05, 0.25, M.capTop, x, y, T + 6.2);
    });
    // Régulateur de tension (avec sa languette métallique)
    box(g, 6.6, 3.6, 1.7, M.plastic, 4.0, 18.5);
    box(g, 3.2, 2.2, 0.3, M.darkMetal, 5.7, 22.1);
    // Bouton reset
    box(g, 6, 6, 1.6, M.darkMetal, 4.2, 44.6);
    cyl(g, 1.7, 1.4, M.red, 7.2, 47.6, T + 1.6);
    // Quartz
    const xt = box(g, 11, 4.6, 3.6, M.metal, 30.5, 22.2); xt.geometry = new THREE.CapsuleGeometry(2.3, 6.4, 4, 12); xt.rotation.z = Math.PI / 2; xt.scale.set(1, 1, 0.78);
    // Petit microcontrôleur USB (posé en biais)
    const q = box(g, 5, 5, 0.9, topTextured(chip2Tex, M.smdBlack), 17, 33.5); q.rotation.z = Math.PI / 4;
    // Support + microcontrôleur principal (DIP 28 broches)
    box(g, 36.4, 8.8, 1.4, M.plastic, 28.6, 9.4);
    box(g, 35.6, 7.6, 3.6, topTextured(chipTex, M.plastic), 29.0, 10.0, T + 1.4);
    const pinGeo = new THREE.BoxGeometry(0.5, 1.6, 2.4);
    const pins = new THREE.InstancedMesh(pinGeo, M.darkMetal, 28); const tmp = new THREE.Object3D(); let k = 0;
    for (let i = 0; i < 14; i++) for (const yy of [9.6, 17.8]) {
      tmp.position.set(29.0 + 1.2 + i * P + OX, yy + OY, T + 2.8); tmp.updateMatrix(); pins.setMatrixAt(k++, tmp.matrix);
    }
    g.add(pins);
    // Connecteurs femelles avec leurs trous
    const header = (x, y, n) => box(g, n * P, P, 8.5, topTextured(headerTex[n], M.plastic), x, y - P / 2);
    header(17.8, 50.8, 10); header(45.7, 50.8, 8); header(26.7, 2.5, 8); header(49.5, 2.5, 6);
    // Connecteur ICSP (picots dorés)
    box(g, 5.1, 7.6, 2.5, M.plastic, 61.6, 24.6);
    const icsp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.64, 0.64, 6), M.gold, 6); k = 0;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { tmp.position.set(62.9 + i * P + OX, 25.9 + j * P + OY, T + 3); tmp.updateMatrix(); icsp.setMatrixAt(k++, tmp.matrix); }
    g.add(icsp);
    // Petits composants montés en surface (résistances, condensateurs)
    let s = seed * 7 + 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const spots = [[12, 27], [14, 30], [21, 27], [26, 30], [27, 33], [31, 30], [36, 30], [44, 22], [48, 22], [52, 22], [56, 22],
      [58, 30], [52, 36], [47, 38], [42, 40], [36, 42], [12, 37], [13, 40], [33, 37], [60, 15], [24, 18], [9, 14], [27, 23], [11, 22]];
    const smdB = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.8, 0.5), M.smdBlack, spots.length);
    const smdC = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.8, 0.6), M.smdBeige, spots.length);
    spots.forEach(([x, y], i) => {
      tmp.position.set(x + OX, y + OY, T + 0.3); tmp.rotation.set(0, 0, r() < 0.5 ? 0 : Math.PI / 2); tmp.updateMatrix();
      (i % 2 ? smdB : smdC).setMatrixAt(i, tmp.matrix);
      // l'autre série reçoit une taille nulle (invisible)
      tmp.scale.setScalar(0); tmp.updateMatrix(); (i % 2 ? smdC : smdB).setMatrixAt(i, tmp.matrix); tmp.scale.setScalar(1);
    });
    g.add(smdB, smdC);

    // LED : ON (verte, fixe), L (orange), TX et RX (jaunes, clignotent)
    const leds = [];
    [['on', 55.4, 32.6, 0x39ff7a], ['l', 23.6, 40.6, 0xffa52e], ['tx', 23.6, 38.1, 0xffe14a], ['rx', 23.6, 35.6, 0xffe14a]].forEach(([id, x, y, col]) => {
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.15, roughness: 0.3 });
      const led = box(g, 1.6, 0.9, 0.6, mat, x, y);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      glow.scale.set(7, 7, 1); glow.position.copy(led.position); glow.position.z += 0.8; g.add(glow);
      leds.push({ id, mat, glow, level: id === 'on' ? 1 : 0 });
    });
    g.userData.leds = leds;
    return g;
  }

  /* ============================================================
     MISE EN SCÈNE : les cartes traversent l'écran
     ============================================================ */
  const small = innerWidth < 700;
  const COUNT = isQuizPage ? 2 : (small ? 3 : 5);
  const boards = [];
  for (let i = 0; i < COUNT; i++) {
    const b = makeBoard(i + 1);
    b.userData.spin = new THREE.Vector3((Math.random() - .5) * .12, (Math.random() - .5) * .18, (Math.random() - .5) * .08);
    b.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    b.userData.boost = 0; b.userData.boot = 0;
    scene.add(b); boards.push(b);
  }
  canvas.style.setProperty('--decor-op', isQuizPage ? '0.5' : (isIntro ? '0.85' : '0.72'));

  /* Vue de contrôle : decor3d.js?…  ou adresse de page avec #decor-test → une seule carte, immobile, au centre */
  const TEST = location.hash === '#decor-test';

  // Largeur / hauteur visibles à une profondeur donnée
  const viewAt = z => { const d = camera.position.z - z, h = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d; return { w: h * camera.aspect, h }; };
  function place(b, i, initial) {
    const z = -420 + (i / Math.max(1, COUNT - 1)) * 300 + (Math.random() - .5) * 60;   // profondeurs étagées
    const v = viewAt(z);
    const sc = small ? 0.8 : 0.95 + Math.random() * 0.45;
    b.scale.setScalar(sc);
    b.userData.z = z;
    b.userData.half = v.w / 2 + 70 * sc;
    b.userData.speed = (v.w + 140 * sc) / (34 + Math.random() * 22);                      // traverse en 34 à 56 s
    // au-dessus ou en dessous du centre, pour ne pas passer pile derrière les grands titres
    b.userData.baseY = (Math.random() < .5 ? -1 : 1) * (0.16 + Math.random() * 0.26) * v.h;
    b.userData.phase = Math.random() * 6.28;
    b.position.set(initial ? -b.userData.half + Math.random() * 2 * b.userData.half : -b.userData.half, b.userData.baseY, z);
  }

  /* ── Taille de la toile ── */
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.25 : 1.6));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  boards.forEach((b, i) => place(b, i, true));

  /* Continuité entre les pages : on mémorise où en sont les cartes en quittant la page,
     et la page suivante les reprend au même endroit (au lieu d'en tirer de nouvelles). */
  const STATE = 'cq_decor_state';
  let restored = false;
  try {
    const st = JSON.parse(sessionStorage.getItem(STATE) || 'null');
    const elapsed = st ? (Date.now() - st.t) / 1000 : 99;
    if (st && elapsed < 20 && !TEST) {
      st.boards.slice(0, COUNT).forEach((d, i) => {
        const b = boards[i], u = b.userData;
        b.scale.setScalar(d.sc); u.z = d.z; u.speed = d.speed; u.baseY = d.baseY; u.phase = d.phase;
        u.half = viewAt(d.z).w / 2 + 70 * d.sc;
        b.position.set(Math.min(d.x + d.speed * elapsed, u.half), d.baseY, d.z);
        b.rotation.set(d.rx, d.ry, d.rz); u.spin.set(d.vx, d.vy, d.vz);
      });
      restored = true;
    }
  } catch { /* stockage indisponible : nouvelles positions */ }
  addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem(STATE, JSON.stringify({ t: Date.now(), boards: boards.map(b => ({
        x: b.position.x, z: b.userData.z, sc: b.scale.x, speed: b.userData.speed, baseY: b.userData.baseY, phase: b.userData.phase,
        rx: b.rotation.x, ry: b.rotation.y, rz: b.rotation.z, vx: b.userData.spin.x, vy: b.userData.spin.y, vz: b.userData.spin.z })) }));
    } catch { /* ignoré */ }
  });
  if (TEST) {
    boards.forEach((b, i) => { b.visible = i === 0; });
    const b = boards[0]; b.position.set(0, 0, 120); b.scale.setScalar(2.2); b.rotation.set(-0.85, 0.25, 0.12);
    b.userData.speed = 0; b.userData.spin.set(0, 0, 0); b.userData.baseY = 0; b.userData.phase = 0;
  }
  addEventListener('resize', () => { resize(); boards.forEach(b => { const v = viewAt(b.userData.z); b.userData.half = v.w / 2 + 70 * b.scale.x; }); renderOnce(); });

  /* ── Parallaxe : souris et défilement ── */
  const mouse = new THREE.Vector2(0, 0), target = new THREE.Vector2(0, 0);
  addEventListener('pointermove', e => {
    target.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  }, { passive: true });

  /* ── Interaction : survol et clic sur une carte (zones vides de la page seulement) ── */
  const ray = new THREE.Raycaster();
  const INTERACTIVE = 'a, button, input, select, textarea, label, [role="button"], [tabindex], .quiz-card, .answer-btn, .sim, .dash-card, .portal, .featured, .set-card, .achv, .cl-version, .cl-latest, .ab-card, .modal, .wn-card, .snd-panel, .navbar, .nav-links';
  let hovered = null, lastPick = 0;
  function pick(x, y) {
    ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
    const hit = ray.intersectObjects(boards, true)[0];
    if (!hit) return null;
    let o = hit.object; while (o.parent && !boards.includes(o)) o = o.parent;
    return o;
  }
  const blocked = el => !!(el && el.closest && el.closest(INTERACTIVE));
  addEventListener('pointermove', e => {
    const now = performance.now(); if (now - lastPick < 90 || e.pointerType !== 'mouse') return; lastPick = now;
    const b = blocked(e.target) ? null : pick(e.clientX, e.clientY);
    if (b !== hovered) { hovered = b; document.body.style.cursor = b ? 'pointer' : ''; }
  }, { passive: true });
  addEventListener('click', e => {
    if (blocked(e.target)) return;
    const b = pick(e.clientX, e.clientY); if (!b) return;
    b.userData.boost = 1; b.userData.boot = 2.2;
    try { window.CyberSon && window.CyberSon.play('boot'); } catch { /* son facultatif */ }
    if (reduced()) renderOnce();
  });

  /* ── Animation ── */
  let last = performance.now(), running = false, raf = 0;
  const clock = { t: 0 };
  function step(dt) {
    clock.t += dt;
    mouse.lerp(target, Math.min(1, dt * 2));
    camera.position.x = mouse.x * 18; camera.position.y = mouse.y * 12 - scrollY * 0.02;
    camera.lookAt(0, -scrollY * 0.02, -80);
    boards.forEach((b, i) => {
      const u = b.userData;
      const boost = 1 + u.boost * 9; u.boost = Math.max(0, u.boost - dt * 0.6);
      b.position.x += u.speed * dt;
      b.position.y = u.baseY + (TEST ? 0 : Math.sin(clock.t * 0.45 + u.phase) * 6 + scrollY * (0.03 + i * 0.02));
      b.rotation.x += u.spin.x * dt * boost; b.rotation.y += u.spin.y * dt * boost; b.rotation.z += u.spin.z * dt;
      if (b === hovered) { b.rotation.y += dt * 0.6; }
      if (b.position.x > u.half) place(b, i, false);
      // LED : ON fixe, TX/RX clignotent au hasard, L pulse ; au « démarrage » tout clignote vite
      u.boot = Math.max(0, u.boot - dt);
      u.leds.forEach(l => {
        if (l.id === 'on') l.level = 1;
        else if (u.boot > 0) l.level = (Math.sin(clock.t * 28 + l.id.length * 2) > 0) ? 1 : 0.1;
        else if (l.id === 'l') l.level = 0.5 + 0.5 * Math.sin(clock.t * 2.2 + u.phase);
        else if (Math.random() < dt * 6) l.level = Math.random() < 0.5 ? 1 : 0;
        l.mat.emissiveIntensity = 0.15 + l.level * 2.4;
        l.glow.material.opacity = l.level * 0.85;
      });
    });
  }
  function renderOnce() { renderer.render(scene, camera); }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt); renderOnce();
  }
  function play() {
    if (running || document.hidden) return;
    if (reduced()) { step(0); renderOnce(); return; }    // image fixe
    running = true; last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function pause() { running = false; cancelAnimationFrame(raf); }
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  // Suit les changements de l'option « Animations réduites » et du thème
  new MutationObserver(() => {
    canvas.classList.toggle('is-light', isLight());
    if (reduced()) { pause(); step(0); renderOnce(); } else play();
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  canvas.classList.toggle('is-light', isLight());
  if (restored) canvas.classList.add('is-quick');
  // Les shaders sont préparés avant la première image (pas d'à-coup), puis la toile apparaît en fondu.
  performance.mark('decor-built');
  const ready = () => { performance.mark('decor-ready'); step(0); renderOnce(); requestAnimationFrame(() => canvas.classList.add('is-ready')); play(); };
  (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve()).then(ready, ready);
}

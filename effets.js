/* ============================================================
   CyberQuiz — Effets d'interface (effets.js)
   ▸ Les cartes s'inclinent légèrement et s'éclairent sous la souris.
   ▸ Les éléments apparaissent en douceur quand on fait défiler la page.
   ▸ Le grand titre de l'accueil se « déchiffre » à l'ouverture.
   ▸ Un halo de lumière suit discrètement la souris sur le fond.
   Tout est désactivé avec l'option « Animations réduites ».
   Pour retirer ces effets : supprimer <script src="effets.js" defer></script>.
   ============================================================ */
(function () {
  'use strict';
  const root = document.documentElement;
  const reduced = () => root.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ── 1. Cartes : lumière qui suit la souris + légère inclinaison 3D ── */
  const SPOT = 'a.quiz-card, .portal, .featured, .dash-card, .achv, .ab-card, .set-card, .cl-latest, .summary-item, div.quiz-card.soon';
  const TILT = 'a.quiz-card, .portal, .featured, .achv.unlocked';
  if (finePointer) {
    let current = null;
    document.addEventListener('pointermove', e => {
      if (reduced()) return;
      const card = e.target.closest && e.target.closest(SPOT);
      if (current && current !== card) leave(current);
      if (!card) { current = null; return; }
      current = card;
      const r = card.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      card.classList.add('fx-spot');
      card.style.setProperty('--mx', x + 'px'); card.style.setProperty('--my', y + 'px');
      if (card.matches(TILT)) {
        const rx = (0.5 - y / r.height) * 5, ry = (x / r.width - 0.5) * 6;
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(1.015)`;
      }
    }, { passive: true });
    function leave(card) {
      card.classList.remove('fx-spot');
      if (card.matches(TILT)) card.style.transform = '';
    }
    document.addEventListener('pointerleave', () => { if (current) leave(current); current = null; });
  }

  /* ── 2. Apparition au défilement ── */
  const REVEAL = 'a.quiz-card, div.quiz-card.soon, .portal, .dash-card, .section-label, .achv, .cat-title, .cl-version, .cl-road-card, .set-card, .ab-card, .ab-section h2, .summary-item, .info-card, .ab-cta';
  function setupReveal() {
    if (reduced() || !('IntersectionObserver' in window)) return;
    const items = [...document.querySelectorAll(REVEAL)].filter(el => el.getBoundingClientRect().top > innerHeight * 0.92);
    if (!items.length) return;
    const io = new IntersectionObserver(entries => {
      let i = 0;
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const el = en.target;
        el.style.setProperty('--fx-d', (i++ * 70) + 'ms');
        el.classList.add('fx-in');
        io.unobserve(el);
        setTimeout(() => { el.classList.remove('fx-reveal', 'fx-in'); el.style.removeProperty('--fx-d'); }, 1400);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(el => { el.classList.add('fx-reveal'); io.observe(el); });
  }

  /* ── 3. Titre qui se déchiffre (une fois par visite) ── */
  function decrypt() {
    const h = document.querySelector('.hero-compact .hero-title');
    if (!h || reduced() || h.children.length) return;
    try { if (sessionStorage.getItem('cq_decrypt')) return; sessionStorage.setItem('cq_decrypt', '1'); } catch { /* ignoré */ }
    const final = h.textContent, glyphs = '01<>/{}[]#$%&*+=?ABCDEF';
    h.setAttribute('aria-label', final);
    const t0 = performance.now(), dur = 1100;
    (function frame(now) {
      const p = Math.min(1, (now - t0) / dur);
      const shown = Math.floor(p * final.length);
      h.textContent = final.split('').map((c, i) => i < shown ? c : glyphs[Math.floor(Math.random() * glyphs.length)]).join('');
      if (p < 1) requestAnimationFrame(frame); else { h.textContent = final; h.removeAttribute('aria-label'); }
    })(t0);
  }

  /* ── 4. Halo qui suit la souris sur le fond ── */
  function cursorGlow() {
    if (!finePointer) return;
    const glow = document.createElement('div');
    glow.className = 'fx-glow'; glow.setAttribute('aria-hidden', 'true');
    document.body.prepend(glow);
    let x = innerWidth / 2, y = innerHeight / 3, tx = x, ty = y, raf = 0;
    addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; if (!raf && !reduced()) raf = requestAnimationFrame(move); }, { passive: true });
    function move() {
      x += (tx - x) * 0.12; y += (ty - y) * 0.12;
      glow.style.transform = `translate3d(${x - 300}px, ${y - 300}px, 0)`;
      raf = (Math.abs(tx - x) + Math.abs(ty - y) > 0.5) ? requestAnimationFrame(move) : 0;
    }
  }

  function init() { setupReveal(); decrypt(); cursorGlow(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

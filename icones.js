/* ============================================================
   CyberQuiz — Icônes (icones.js)
   Remplace automatiquement les emoji du site par des icônes
   dessinées (jeu « Phosphor », style duotone, licence MIT),
   rangées dans assets/icons.svg : même style partout, couleurs
   du thème, rendu net à toutes les tailles.

   ▸ Rien à changer dans les pages : on peut continuer à écrire
     « 🏆 Succès » dans le HTML ou les scripts, l'emoji est remplacé
     à l'affichage (y compris dans les contenus ajoutés plus tard).
   ▸ Ajouter un emoji : l'ajouter dans la liste ICONES ci-dessous,
     avec le nom d'une icône présente dans assets/icons.svg.
   ▸ Garder un emoji à un endroit : attribut data-emoji sur l'élément.
   ▸ Retirer le système : supprimer <script src="icones.js" defer></script>.
   ============================================================ */
(function () {
  'use strict';
  const SPRITE = 'assets/icons.svg';

  // nom de l'icône : emoji qu'elle remplace
  const ICONES = {
    'arrow-right': '➡',
    'arrows-clockwise': '🔄',
    'arrows-split': '🔀',
    'book': '📕',
    'book-bookmark': '📗',
    'book-open-text': '📘',
    'books': '📚',
    'broadcast': '📡',
    'broom': '🧹',
    'bug': '🐛',
    'calendar-blank': '📅',
    'chart-bar': '📊',
    'check-circle': '✅',
    'circle-half': '🌓',
    'clipboard-text': '📋',
    'clock-counter-clockwise': '🕘',
    'cloud': '☁',
    'compass': '🧭',
    'confetti': '🎉',
    'cursor-click': '🖱',
    'desktop': '🖥',
    'detective': '🕵',
    'device-mobile': '📱',
    'diamond': '💎',
    'dot-green': '🟢',
    'dot-red': '🔴',
    'dot-yellow': '🟡',
    'envelope': '📧',
    'envelope-simple': '📬',
    'file-text': '📄',
    'file-zip': '🗜',
    'fire': '🔥',
    'fire-truck': '🚒',
    'fish-simple': '🎣',
    'flag': '🚩',
    'flask': '🧪',
    'floppy-disk': '💾',
    'folders': '🗂',
    'game-controller': '🎮',
    'gear-six': '⚙',
    'globe': '🌐',
    'globe-hemisphere-west': '🌍',
    'graduation-cap': '🎓',
    'hand-palm': '✋',
    'handshake': '🤝',
    'headphones': '🎧',
    'house': '🏠',
    'image': '🖼',
    'key': '🔑',
    'laptop': '💻',
    'lightbulb': '💡',
    'lightning': '⚡',
    'link': '🔗',
    'lock-key': '🔐',
    'lock-simple': '🔒',
    'magnifying-glass': '🔍',
    'moon-stars': '🌙',
    'music-notes': '🎵',
    'note-pencil': '📝',
    'package': '📦',
    'paperclip': '📎',
    'pause': '⏸',
    'pencil-simple': '✏',
    'plug': '🔌',
    'printer': '🖨',
    'puzzle-piece': '🧩',
    'question': '❓❔',
    'radio-button': '🔘',
    'repeat': '🔁',
    'robot': '🤖',
    'rocket-launch': '🚀',
    'scroll': '📜',
    'shield-check': '🛡',
    'sparkle': '✨',
    'speaker-high': '🔊',
    'speaker-slash': '🔇',
    'star': '⭐',
    'sun': '☀',
    'target': '🎯',
    'television': '📺',
    'trash': '🗑',
    'tray-arrow-down': '📥',
    'trend-up': '📈',
    'trophy': '🏆',
    'user': '🧑',
    'users-three': '👥',
    'wall': '🧱',
    'warning': '⚠',
    'wifi-high': '📶',
    'wifi-slash': '📴',
    'wrench': '🛠',
    'x-circle': '❌',
  };

  const byEmoji = new Map();
  for (const [name, list] of Object.entries(ICONES)) for (const e of Array.from(list)) byEmoji.set(e, name);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const keys = [...byEmoji.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
  const RE = new RegExp('(' + keys + ')\uFE0F?', 'gu');
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'TITLE', 'CODE', 'PRE', 'NOSCRIPT']);

  function icon(name) {
    const span = document.createElement('span');
    span.className = 'ic ic-' + name;
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = '<svg viewBox="0 0 256 256" focusable="false"><use href="' + SPRITE + '#i-' + name + '"/></svg>';
    return span;
  }

  function convert(node) {
    const text = node.nodeValue;
    RE.lastIndex = 0;
    if (!text || !RE.test(text)) return;
    const parent = node.parentNode;
    if (!parent || SKIP.has(parent.nodeName) || parent.closest('svg, [data-emoji], [contenteditable]')) return;
    RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0, m;
    while ((m = RE.exec(text))) {
      if (m.index > last) frag.append(text.slice(last, m.index));
      frag.append(icon(byEmoji.get(m[1])));
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.append(text.slice(last));
    parent.replaceChild(frag, node);
  }

  function scan(rootNode) {
    if (rootNode.nodeType === 3) { convert(rootNode); return; }
    if (rootNode.nodeType !== 1 || SKIP.has(rootNode.nodeName)) return;
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
    const found = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) found.push(n);
    found.forEach(convert);
  }

  function run() {
    scan(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') convert(m.target);
        else m.addedNodes.forEach(scan);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) run(); else document.addEventListener('DOMContentLoaded', run);
})();

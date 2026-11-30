/* Crunchy Squishy — interactive toy engine */
(function () {
  'use strict';

  var HOLD_FULL = 330;   // ms to full press
  var HOLD_HALF = 170;   // ms to half depth (creak)
  var TAP_MAX = 260;     // ms under which = light tap

  function dumplingSVG() {
    return '' +
      '<svg viewBox="0 0 200 200" aria-hidden="true">' +
        '<ellipse cx="100" cy="158" rx="70" ry="16" fill="#c99a5e"/>' +
        '<path d="M32 158 Q100 190 168 158 L166 168 Q100 200 34 168 Z" fill="#d9ad6d"/>' +
        '<path d="M32 158 Q100 190 168 158" fill="none" stroke="#b8823f" stroke-width="3"/>' +
        '<line x1="47" y1="163" x2="153" y2="163" stroke="#c4914f" stroke-width="2"/>' +
        '<line x1="41" y1="170" x2="159" y2="170" stroke="#c4914f" stroke-width="2"/>' +
        '<ellipse cx="100" cy="106" rx="60" ry="46" fill="#f3e6c8"/>' +
        '<path d="M100 60 Q62 66 46 100 Q58 152 100 152 Q142 152 154 100 Q138 66 100 60 Z" fill="#f8eed8"/>' +
        '<path d="M100 62 Q86 96 76 132" fill="none" stroke="#dcbc8c" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M100 62 Q100 100 100 138" fill="none" stroke="#dcbc8c" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M100 62 Q114 96 124 132" fill="none" stroke="#dcbc8c" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M100 62 Q74 92 58 118" fill="none" stroke="#dcbc8c" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M100 62 Q126 92 142 118" fill="none" stroke="#dcbc8c" stroke-width="2.4" stroke-linecap="round"/>' +
        '<ellipse cx="70" cy="114" rx="9" ry="6" fill="#f2c9a8" opacity=".75"/>' +
        '<ellipse cx="130" cy="114" rx="9" ry="6" fill="#f2c9a8" opacity=".75"/>' +
        '<circle cx="84" cy="102" r="3.4" fill="#3a2c22"/>' +
        '<circle cx="116" cy="102" r="3.4" fill="#3a2c22"/>' +
        '<path d="M93 110 Q100 115 107 110" fill="none" stroke="#3a2c22" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>';
  }

  function soapSVG() {
    return '' +
      '<svg viewBox="0 0 200 200" aria-hidden="true">' +
        '<g transform="rotate(-11 100 100)">' +
          '<rect x="40" y="72" width="120" height="56" rx="16" fill="#c3dff1"/>' +
          '<rect x="40" y="72" width="120" height="56" rx="16" fill="#d8ecf9"/>' +
          '<rect x="46" y="78" width="108" height="18" rx="9" fill="#ffffff" opacity=".6"/>' +
          '<circle cx="66" cy="102" r="7" fill="#ffffff" opacity=".85"/>' +
          '<circle cx="88" cy="95" r="4" fill="#ffffff" opacity=".7"/>' +
          '<circle cx="132" cy="100" r="5" fill="#ffffff" opacity=".7"/>' +
          '<path d="M40 96 Q100 120 160 96" fill="none" stroke="#9fc4de" stroke-width="3" stroke-linecap="round"/>' +
        '</g>' +
      '</svg>';
  }

  function crackLines() {
    var segs = [[-62, -28], [24, -56], [-32, 46], [58, 26], [72, -34], [-46, -60], [12, 60], [-20, 30], [46, -12]];
    var s = '';
    for (var i = 0; i < segs.length; i++) {
      s += '<line x1="100" y1="104" x2="' + (100 + segs[i][0]) + '" y2="' + (104 + segs[i][1]) + '" stroke="#5a4634" stroke-width="2.4" stroke-linecap="round"/>';
    }
    s += '<line x1="80" y1="90" x2="70" y2="78" stroke="#5a4634" stroke-width="1.6"/>';
    s += '<line x1="130" y1="82" x2="142" y2="70" stroke="#5a4634" stroke-width="1.6"/>';
    s += '<line x1="120" y1="116" x2="134" y2="124" stroke="#5a4634" stroke-width="1.6"/>';
    return s;
  }

  function waxSVG(shell, core, kind) {
    var shape = '';
    if (kind === 'egg') {
      shape = '<ellipse cx="100" cy="108" rx="52" ry="66" fill="' + shell + '"/>';
    } else if (kind === 'potato') {
      shape = '<path d="M44 112 Q44 68 100 60 Q156 68 156 112 Q156 152 100 160 Q44 152 44 112 Z" fill="' + shell + '"/>';
    } else if (kind === 'bun') {
      shape = '<circle cx="100" cy="106" r="56" fill="' + shell + '"/>' +
        '<path d="M62 66 Q82 76 100 66 Q118 76 138 66" fill="none" stroke="rgba(0,0,0,.12)" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M50 84 Q100 100 150 84" fill="none" stroke="rgba(0,0,0,.10)" stroke-width="3"/>';
    } else if (kind === 'brick') {
      shape = '<rect x="48" y="72" width="104" height="64" rx="14" fill="' + shell + '"/>' +
        '<rect x="52" y="76" width="96" height="18" rx="8" fill="#ffffff" opacity=".5"/>';
    } else { // oreo
      shape = '<circle cx="100" cy="106" r="54" fill="' + shell + '"/>' +
        '<rect x="48" y="99" width="104" height="12" rx="6" fill="' + core + '"/>' +
        '<circle cx="72" cy="80" r="5" fill="rgba(255,255,255,.18)"/>' +
        '<circle cx="120" cy="78" r="4" fill="rgba(255,255,255,.18)"/>';
    }
    return '' +
      '<svg viewBox="0 0 200 200" aria-hidden="true">' +
        shape +
        '<ellipse cx="72" cy="78" rx="20" ry="11" fill="#ffffff" opacity=".35" transform="rotate(-24 72 78)"/>' +
        '<g class="core" style="opacity:0"><ellipse cx="100" cy="118" rx="36" ry="28" fill="' + core + '"/></g>' +
        '<g class="cracks" style="opacity:0">' + crackLines() + '</g>' +
      '</svg>';
  }

  var TOYS = {
    dumpling: { mode: 'bead', label: 'dumpling', shell: '#f3e6c8', accent: '#e3c99a', svg: dumplingSVG() },
    soap: { mode: 'bead', label: 'soap', shell: '#c3dff1', accent: '#a9cfe6', svg: soapSVG() },
    'goose-egg': { mode: 'wax', label: 'Goose Egg', shell: '#f4efe2', svg: waxSVG('#f4efe2', '#fff7c9', 'egg') },
    'sweet-potato': { mode: 'wax', label: 'Sweet Potato', shell: '#9a6fb5', svg: waxSVG('#9a6fb5', '#ffd98a', 'potato') },
    'pineapple-bun': { mode: 'wax', label: 'Pineapple Bun', shell: '#f2c14e', svg: waxSVG('#f2c14e', '#fff3c4', 'bun') },
    'milk-brick': { mode: 'wax', label: 'Milk Brick', shell: '#eef3f6', svg: waxSVG('#eef3f6', '#ffffff', 'brick') },
    'oreo': { mode: 'wax', label: 'Oreo', shell: '#3a2c22', svg: waxSVG('#3a2c22', '#efe8dc', 'oreo') }
  };

  function vibrate(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
  }

  function createToy(stageEl, key) {
    var cfg = TOYS[key];
    if (!cfg || !stageEl) return null;

    stageEl.innerHTML = '';
    stageEl.classList.add('toy-stage');

    var shardLayer = document.createElement('div');
    shardLayer.className = 'shard-layer';

    var toy = document.createElement('div');
    toy.className = 'toy';
    toy.setAttribute('role', 'button');
    toy.setAttribute('aria-label', 'Squeezable ' + cfg.label + ' toy');
    toy.tabIndex = 0;
    toy.innerHTML = cfg.svg;

    stageEl.appendChild(toy);
    stageEl.appendChild(shardLayer);

    var counterEl = document.querySelector('[data-count="' + key + '"]');
    var freshBtn = document.querySelector('[data-fresh-btn="' + key + '"]');
    var count = 0;
    var cracked = false;
    var downAt = 0;
    var fired = false;
    var halfDone = false;
    var fullTimer = null, halfTimer = null;

    function bump() {
      count += 1;
      if (counterEl) counterEl.textContent = String(count);
    }

    function spawnShards(n) {
      for (var i = 0; i < n; i++) {
        var s = document.createElement('span');
        s.className = 'shard';
        var sz = 5 + Math.random() * 7;
        s.style.width = sz + 'px';
        s.style.height = sz + 'px';
        s.style.background = cfg.shell;
        var ang = Math.random() * Math.PI * 2;
        var dist = 40 + Math.random() * 72;
        s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
        s.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(1) + 'px');
        s.style.setProperty('--r', (Math.random() * 360 - 180).toFixed(0) + 'deg');
        shardLayer.appendChild(s);
        (function (el) { setTimeout(function () { el.remove(); }, 600); })(s);
      }
    }

    function spawnPuffs(n) {
      for (var i = 0; i < n; i++) {
        var p = document.createElement('span');
        p.className = 'puff';
        var sz = 4 + Math.random() * 8;
        p.style.width = sz + 'px';
        p.style.height = sz + 'px';
        p.style.background = cfg.accent || cfg.shell;
        var ang = Math.random() * Math.PI * 2;
        var dist = 24 + Math.random() * 44;
        p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
        p.style.setProperty('--dy', ((Math.sin(ang) * dist) - 18).toFixed(1) + 'px');
        shardLayer.appendChild(p);
        (function (el) { setTimeout(function () { el.remove(); }, 480); })(p);
      }
    }

    function wiggle() {
      toy.classList.remove('tapping');
      void toy.offsetWidth;
      toy.classList.add('tapping');
    }

    function doWaxCrack() {
      if (fired) return;
      fired = true;
      toy.classList.add('cracked');
      toy.classList.remove('pressing');
      CrunchyAudio.crack();
      spawnShards(15);
      vibrate(40);
      bump();
      if (freshBtn) freshBtn.disabled = false;
    }

    function down(e) {
      if (e.cancelable) e.preventDefault();
      CrunchyAudio.ensureCtx();
      if (cfg.mode === 'wax' && cracked) return;
      downAt = Date.now();
      fired = false;
      halfDone = false;
      toy.classList.add('pressing');
      clearTimeout(fullTimer); clearTimeout(halfTimer);
      fullTimer = setTimeout(function () {
        if (cfg.mode === 'wax' && !cracked && !fired) doWaxCrack();
      }, HOLD_FULL);
      halfTimer = setTimeout(function () {
        if (toy.classList.contains('pressing') && !halfDone) { halfDone = true; CrunchyAudio.creak(); }
      }, HOLD_HALF);
    }

    function up(e) {
      if (e && e.cancelable) e.preventDefault();
      var dur = Date.now() - downAt;
      clearTimeout(fullTimer); clearTimeout(halfTimer);
      toy.classList.remove('pressing');

      if (cfg.mode === 'wax') {
        if (cracked) return;
        if (fired) { cracked = true; return; }
        if (dur < TAP_MAX) { CrunchyAudio.tap(); wiggle(); return; }
        if (dur >= HOLD_FULL) { doWaxCrack(); cracked = true; return; }
        return; // partial press: creak only, rebounds quietly
      }

      // bead mode (reusable)
      if (dur < TAP_MAX) {
        CrunchyAudio.tap();
        wiggle();
      } else {
        CrunchyAudio.crunch();
        spawnPuffs(8);
        bump();
        toy.classList.remove('pop');
        void toy.offsetWidth;
        toy.classList.add('pop');
      }
    }

    toy.addEventListener('pointerdown', down);
    toy.addEventListener('pointerup', up);
    toy.addEventListener('pointerleave', function (e) { if (toy.classList.contains('pressing')) up(e); });
    toy.addEventListener('pointercancel', function (e) { if (toy.classList.contains('pressing')) up(e); });
    toy.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    if (freshBtn) {
      freshBtn.addEventListener('click', function () {
        cracked = false; fired = false;
        toy.classList.remove('cracked');
        freshBtn.disabled = true;
      });
    }

    return {
      reset: function () {
        cracked = false; fired = false;
        toy.classList.remove('cracked', 'pressing');
        if (freshBtn) freshBtn.disabled = true;
      }
    };
  }

  window.CrunchyToy = { create: createToy, TOYS: TOYS };
})();

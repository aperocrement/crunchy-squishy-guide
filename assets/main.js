/* Crunchy Squishy — shared UI */
(function () {
  'use strict';

  function initToys() {
    var stages = document.querySelectorAll('[data-toy-2d]');
    for (var i = 0; i < stages.length; i++) {
      CrunchyToy.create(stages[i], stages[i].getAttribute('data-toy-2d'));
    }
  }

  function initToys3D() {
    if (!window.CrunchyToy3D) return;
    var stages = document.querySelectorAll('[data-toy3d]');
    for (var i = 0; i < stages.length; i++) {
      CrunchyToy3D.create(stages[i], stages[i].getAttribute('data-toy3d'));
    }
  }

  function initSoundBar() {
    var toggle = document.querySelector('[data-sound-toggle]');
    var volume = document.querySelector('[data-volume]');
    if (!toggle && !volume) return;

    function renderToggle() {
      if (!toggle) return;
      var on = CrunchyAudio.isEnabled();
      toggle.classList.toggle('off', !on);
      toggle.textContent = on ? '🔊' : '🔇';
      toggle.setAttribute('aria-pressed', String(on));
    }

    if (toggle) {
      toggle.addEventListener('click', function () {
        CrunchyAudio.ensureCtx();
        CrunchyAudio.setEnabled(!CrunchyAudio.isEnabled());
        renderToggle();
        try { localStorage.setItem('cs-sound', CrunchyAudio.isEnabled() ? '1' : '0'); } catch (e) {}
      });
    }
    if (volume) {
      volume.addEventListener('input', function () {
        var v = parseFloat(volume.value);
        CrunchyAudio.setVolume(v);
        try { localStorage.setItem('cs-volume', String(v)); } catch (e) {}
      });
    }

    try {
      var s = localStorage.getItem('cs-sound');
      if (s === '0') { CrunchyAudio.setEnabled(false); renderToggle(); }
      var v = localStorage.getItem('cs-volume');
      if (v !== null && volume) { volume.value = v; CrunchyAudio.setVolume(parseFloat(v)); }
    } catch (e) {}
  }

  function initHeadphonePrompt() {
    var shown = false;
    try { shown = localStorage.getItem('cs-hp') === '1'; } catch (e) {}
    if (shown) return;
    var toast = document.createElement('div');
    toast.className = 'headphone-toast';
    toast.innerHTML = '🎧 Best with headphones';
    var btn = document.createElement('button');
    btn.textContent = 'Got it';
    btn.addEventListener('click', function () {
      toast.remove();
      try { localStorage.setItem('cs-hp', '1'); } catch (e) {}
    });
    toast.appendChild(btn);
    document.body.appendChild(toast);
  }

  document.addEventListener('DOMContentLoaded', function () {
    initToys();
    initToys3D();
    initSoundBar();
    initHeadphonePrompt();
  });
})();

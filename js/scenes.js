/* ==========================================================
   分幕状态机：自动推进 / 手动切换 / 蒙版转场 / 进度点
   ========================================================== */
(function () {
  'use strict';
  window.XMAS = window.XMAS || {};
  var X = window.XMAS;
  var C = X.CONFIG;
  var ACTS = C.acts;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var body = document.body;

  var idx = -1;
  var autoTimer = 0;
  var busy = false;
  var started = false;
  var veil = null;
  var actLabel = null;
  var navBtns = [];
  var lastWheel = 0;
  var touchX = 0, touchY = 0;
  var suppressUntil = 0;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // 新加上的层先移除再重排，保证 CSS 动画重新播放
  function setFlag(cls, on) {
    var has = body.classList.contains(cls);
    if (on && !has) {
      body.classList.remove(cls);
      void body.offsetWidth;
      body.classList.add(cls);
    } else if (!on && has) {
      body.classList.remove(cls);
    }
  }

  function commit(i, opts) {
    opts = opts || {};
    idx = i;
    var act = ACTS[i];

    body.dataset.act = act.id;
    setFlag('tree-on', i >= 1);
    setFlag('frames-on', i >= 2);
    setFlag('wish-on', i >= 3);

    navBtns.forEach(function (b, j) {
      if (j === i) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    if (actLabel) actLabel.textContent = act.label;
    if (X.bg) X.bg.setAct(i);

    if (!opts.silent) {
      clearTimeout(autoTimer);
      if (!reduce && act.auto > 0) {
        autoTimer = setTimeout(function () { go(i + 1, {}); }, act.auto);
      }
    }
  }

  function go(i, opts) {
    opts = opts || {};
    i = clamp(i, 0, ACTS.length - 1);
    if (i === idx && !opts.force) return;
    if (busy && !opts.instant) return;

    clearTimeout(autoTimer);

    if (opts.instant || reduce || !veil) {
      commit(i, opts);
      return;
    }

    busy = true;
    veil.classList.add('on');
    setTimeout(function () {
      commit(i, opts);
      veil.classList.remove('on');
      setTimeout(function () { busy = false; }, 420);
    }, 240);
  }

  function next() {
    if (idx >= ACTS.length - 1) return;
    go(idx + 1, {});
  }

  function prev() {
    if (idx <= 0) return;
    go(idx - 1, {});
  }

  function start() {
    if (started) return;
    started = true;
    body.classList.add('live');
    idx = -1;
    go(0, { instant: true });
  }

  function replay() {
    clearTimeout(autoTimer);
    busy = false;
    idx = -1;
    body.classList.remove('live', 'tree-on', 'frames-on', 'wish-on');
    void body.offsetWidth;
    if (X.bg) X.bg.reset();
    if (X.photos) X.photos.placeFrames();
    body.classList.add('live');
    go(0, { instant: true, force: true });
  }

  function bind() {
    document.addEventListener('click', function (e) {
      if (busy) return;
      if (Date.now() < suppressUntil) return;
      var t = e.target;
      if (t && t.closest && t.closest('.frame,.replay,.acts,a,button,input,label')) return;
      next();
    });

    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('button,input,textarea,select')) return;
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      }
    });

    window.addEventListener('wheel', function (e) {
      if (busy) return;
      var now = Date.now();
      if (now - lastWheel < 550) return;
      if (Math.abs(e.deltaY) < 8) return;
      lastWheel = now;
      if (e.deltaY > 0) next(); else prev();
    }, { passive: true });

    window.addEventListener('touchstart', function (e) {
      if (!e.changedTouches || !e.changedTouches.length) return;
      touchX = e.changedTouches[0].clientX;
      touchY = e.changedTouches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touchX;
      var dy = e.changedTouches[0].clientY - touchY;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      suppressUntil = Date.now() + 420;
      if (dx < 0) next(); else prev();
    }, { passive: true });
  }

  function init() {
    veil = document.getElementById('veil');
    actLabel = document.getElementById('actLabel');
    navBtns = [].slice.call(document.querySelectorAll('.acts button'));

    navBtns.forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (busy) return;
        go(+b.dataset.go, {});
      });
    });

    bind();

    body.dataset.act = ACTS[0].id;
    navBtns.forEach(function (b, j) {
      if (j === 0) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    if (actLabel) actLabel.textContent = ACTS[0].label;
    if (X.bg) X.bg.setAct(0);
  }

  X.scenes = {
    init: init,
    start: start,
    go: go,
    next: next,
    prev: prev,
    replay: replay,
    isStarted: function () { return started; },
    current: function () { return idx; }
  };
})();

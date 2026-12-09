/* ==========================================================
   启动：标题拆分 / 延迟重基线 / 初始化 / resize / 重播
   ========================================================== */
(function () {
  'use strict';
  window.XMAS = window.XMAS || {};
  var X = window.XMAS;
  var C = X.CONFIG;

  var titleEl = document.getElementById('title');
  var replayBtn = document.getElementById('replay');

  // 标题逐字：延迟改为相对“序”幕
  function splitTitle() {
    if (!titleEl || titleEl.firstElementChild) return;
    var txt = titleEl.textContent;
    titleEl.textContent = '';
    for (var i = 0; i < txt.length; i++) {
      var s = document.createElement('span');
      s.textContent = txt.charAt(i) === ' ' ? '\u00A0' : txt.charAt(i);
      s.style.setProperty('--d', (i * C.titleStep).toFixed(2) + 's');
      titleEl.appendChild(s);
    }
  }

  // 把内联的绝对延迟改成本幕内相对延迟，并测量描线长度
  function rebaseDelays() {
    var draws = [].slice.call(document.querySelectorAll('svg.tree .draw'));
    draws.forEach(function (p) {
      var d = parseFloat(p.style.getPropertyValue('--d'));
      if (!isFinite(d)) d = 0;
      p.style.setProperty('--d', Math.max(0, d - C.treeBase).toFixed(2) + 's');
      var len = 600;
      try { len = p.getTotalLength(); } catch (e) {}
      p.style.setProperty('--len', Math.ceil(len) + 'px');
    });

    [].slice.call(document.querySelectorAll('.g-orn circle')).forEach(function (c, i) {
      c.style.setProperty('--d', (1.15 + i * 0.07).toFixed(2) + 's');
    });

    var star = document.querySelector('svg.tree .star');
    if (star) star.style.setProperty('--d', '1.12s');

    var orn = document.querySelector('.masthead .orn');
    var sub = document.querySelector('.masthead .sub');
    if (orn) orn.style.setProperty('--d', '.55s');
    if (sub) sub.style.setProperty('--d', '.70s');
  }

  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      X.bg.resize();
      X.photos.placeFrames();
      X.scenes.start();
    }, 160);
  });

  replayBtn.addEventListener('click', function () {
    X.scenes.replay();
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      X.bg.measure();
      X.photos.placeFrames();
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') X.scenes.start();
  });

  function boot() {
    splitTitle();
    rebaseDelays();
    X.photos.init();
    X.bg.init(document.getElementById('bg'));
    X.photos.placeFrames();
    X.scenes.init();
    requestAnimationFrame(function () { X.scenes.start(); });
  }

  boot();
})();

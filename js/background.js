/* ==========================================================
   背景画布：星星 / 地平线 / 星环 / 微尘 / 雪花
   ========================================================== */
(function () {
  'use strict';
  window.XMAS = window.XMAS || {};
  var X = window.XMAS;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TL = { stars: 0.15, starStep: 0.06, horizon: 0.65, halo: 1.05 };

  var canvas = null;
  var ctx = null;
  var W = 0, H = 0, DPR = 1;
  var deco = { stars: [], dust: [], flakes: [], horizon: [], halo: null, treeBox: null, groundY: 0 };
  var t0 = performance.now();
  var mood = 1;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  function buildDeco() {
    var i, n;

    deco.stars = [];
    n = Math.round(clamp(W * H / 26000, 14, 34));
    for (i = 0; i < n; i++) {
      deco.stars.push({
        x: rnd(W * 0.03, W * 0.97),
        y: rnd(H * 0.05, H * 0.72),
        r: rnd(0.7, 1.7),
        o: rnd(0.25, 0.6),
        ph: rnd(0, 6.28),
        at: TL.stars + i * TL.starStep,
        big: Math.random() > 0.86
      });
    }

    deco.dust = [];
    n = reduce ? 18 : Math.round(clamp(W / 26, 26, 70));
    for (i = 0; i < n; i++) {
      deco.dust.push({
        x: rnd(0, W), y: rnd(0, H),
        r: rnd(0.4, 1.4), vy: rnd(5, 20), vx: rnd(-4, 4),
        a: rnd(0.10, 0.26), ph: rnd(0, 6.28)
      });
    }

    deco.flakes = [];
    n = reduce ? 0 : Math.round(clamp(W / 190, 4, 10));
    for (i = 0; i < n; i++) {
      deco.flakes.push({
        x: rnd(0, W), y: rnd(-H * 0.2, H * 0.8),
        r: rnd(3.5, 7), vy: rnd(9, 20), vx: rnd(-3, 3),
        a: rnd(0.16, 0.3), ph: rnd(0, 6.28), rot: rnd(0, 6.28),
        at: 2.2 + i * 0.18
      });
    }

    // 地平线（与树根对齐，中间平、两侧微微起伏）
    var gy = deco.groundY || H * 0.775;
    deco.horizon = [];
    for (i = 0; i <= 56; i++) {
      var u = i / 56;
      var win = Math.min(1, Math.abs(u - 0.5) * 1.9);
      deco.horizon.push({
        x: u * (W + 20) - 10,
        y: gy + Math.sin(u * 8.3) * 3.5 * win
      });
    }
  }

  function measure() {
    var tree = document.querySelector('svg.tree');
    if (!tree) return;
    var r = tree.getBoundingClientRect();
    deco.treeBox = {
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      width: r.width, height: r.height
    };
    deco.groundY = r.top + r.height * (428 / 470);
    var starY = r.top + r.height * (14 / 470);
    deco.halo = { x: r.left + r.width * 0.5, y: starY, r: Math.min(r.width, r.height) * 0.17 };
  }

  function resize() {
    if (!canvas) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    measure();
    buildDeco();
  }

  function drawSparkle(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
    ctx.strokeStyle = 'rgba(160,136,92,.75)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  function strokePolyline(pts, progress, style, width) {
    if (progress <= 0) return;
    var n = Math.max(1, Math.floor(progress * (pts.length - 1)));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i <= n; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function render(now) {
    var el = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);

    // 星星
    for (var i = 0; i < deco.stars.length; i++) {
      var s = deco.stars[i];
      var a = smooth(clamp((el - s.at) / 0.7, 0, 1));
      if (a <= 0) continue;
      var tw = 0.6 + 0.4 * Math.sin(el * 0.9 + s.ph);
      ctx.globalAlpha = a * s.o * tw;
      if (s.big) {
        drawSparkle(s.x, s.y, s.r * 3.2);
        ctx.fillStyle = '#a08a5e';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.7, 0, 6.283); ctx.fill();
      } else {
        ctx.fillStyle = '#8c7d63';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 地平线
    strokePolyline(deco.horizon, smooth(clamp((el - TL.horizon) / 1.3, 0, 1)), 'rgba(120,110,92,.30)', 1);

    // 星星光环
    var hp = smooth(clamp((el - TL.halo) / 0.9, 0, 1));
    if (hp > 0 && deco.halo) {
      ctx.beginPath();
      ctx.arc(deco.halo.x, deco.halo.y, deco.halo.r * (0.82 + 0.18 * hp), 0, 6.283);
      ctx.strokeStyle = 'rgba(178,145,90,' + (0.16 * hp).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 微尘
    var da = smooth(clamp((el - 0.25) / 1.2, 0, 1));
    for (i = 0; i < deco.dust.length; i++) {
      var d = deco.dust[i];
      d.y += d.vy * 0.016;
      d.x += d.vx * 0.016 + Math.sin(el * 0.55 + d.ph) * 0.06;
      if (d.y - d.r > H) { d.y = -d.r; d.x = rnd(0, W); }
      if (d.x < -4) d.x = W + 4;
      if (d.x > W + 4) d.x = -4;
      ctx.globalAlpha = d.a * da;
      ctx.fillStyle = '#6f7883';
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.283); ctx.fill();
    }

    // 小雪花（愿幕略微增强）
    var fa, f, k, ang;
    for (i = 0; i < deco.flakes.length; i++) {
      f = deco.flakes[i];
      fa = smooth(clamp((el - f.at) / 1.0, 0, 1));
      if (fa <= 0) continue;
      f.y += f.vy * 0.016 * mood;
      f.x += f.vx * 0.016 + Math.sin(el * 0.6 + f.ph) * 0.12;
      f.rot += 0.004;
      if (f.y - f.r > H) { f.y = -f.r; f.x = rnd(0, W); }
      ctx.globalAlpha = Math.min(1, f.a * fa * mood);
      ctx.strokeStyle = '#77808c';
      ctx.lineWidth = 0.8;
      for (k = 0; k < 3; k++) {
        ang = f.rot + k * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(f.x - Math.cos(ang) * f.r, f.y - Math.sin(ang) * f.r);
        ctx.lineTo(f.x + Math.cos(ang) * f.r, f.y + Math.sin(ang) * f.r);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    requestAnimationFrame(render);
  }

  function init(el) {
    canvas = el;
    ctx = canvas.getContext('2d');
    if (!ctx) return;
    resize();
    requestAnimationFrame(render);
  }

  X.bg = {
    init: init,
    resize: resize,
    measure: measure,
    reset: function () { t0 = performance.now(); },
    setAct: function (i) { mood = i >= 3 ? 1.35 : 1; },
    getTreeBox: function () { return deco.treeBox; }
  };
})();

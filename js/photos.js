/* ==========================================================
   照片：动态建框 / 预加载 / 选图与拖拽 / N 个圆框布局
   ========================================================== */
(function () {
  'use strict';
  window.XMAS = window.XMAS || {};
  var X = window.XMAS;
  var C = X.CONFIG;

  var root = document.getElementById('frames');
  var tpl = document.getElementById('frame-tpl');
  var frameEls = [];
  var target = null;
  var bound = false;

  var picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.multiple = true;
  picker.style.display = 'none';
  document.body.appendChild(picker);

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pad(n) { var s = String(n); return s.length < 2 ? '0' + s : s; }

  function entries() {
    if (C.photos && C.photos.length) return C.photos.slice();
    var list = [];
    var count = Math.max(1, C.photoCount | 0);
    for (var i = 1; i <= count; i++) list.push(C.photoPath + pad(i) + '.' + C.photoExt);
    return list;
  }

  function bindImg(fig, url, isBlob) {
    var img = fig.querySelector('img');
    if (!img) return;
    if (fig._blob && fig._blob !== url) {
      try { URL.revokeObjectURL(fig._blob); } catch (e) {}
    }
    fig._blob = isBlob ? url : null;
    fig.classList.remove('has-img', 'is-missing');
    img.onload = function () {
      fig.classList.add('has-img');
      fig.classList.remove('is-missing');
    };
    img.onerror = function () {
      fig.classList.remove('has-img');
      fig.classList.add('is-missing');
    };
    img.removeAttribute('src');
    img.src = url;
    if (img.complete && img.naturalWidth) {
      fig.classList.add('has-img');
      fig.classList.remove('is-missing');
    }
  }

  function firstEmpty() {
    for (var i = 0; i < frameEls.length; i++) {
      if (!frameEls[i].classList.contains('has-img')) return i;
    }
    return 0;
  }

  function assignFiles(files, start) {
    var imgs = [];
    for (var i = 0; i < files.length; i++) {
      if (files[i] && /^image\//.test(files[i].type)) imgs.push(files[i]);
    }
    if (!imgs.length || !frameEls.length) return;
    for (var k = 0; k < imgs.length; k++) {
      bindImg(frameEls[(start + k) % frameEls.length], URL.createObjectURL(imgs[k]), true);
    }
  }

  function hasFiles(dt) {
    if (!dt) return false;
    for (var i = 0; i < (dt.types || []).length; i++) {
      if (dt.types[i] === 'Files') return true;
    }
    return false;
  }

  function decorate(el, i, x, y, size) {
    el.style.width = size + 'px';
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
    el.style.setProperty('--rot', rnd(-7, 7).toFixed(1) + 'deg');
    el.style.setProperty('--fx', Math.round(rnd(-1, 1) * 130) + 'px');
    el.style.setProperty('--fy', Math.round(rnd(-1, 1) * 130) + 'px');
    el.style.setProperty('--bob', (-rnd(0, 9)).toFixed(2) + 's');
    el.style.setProperty('--d', (i * C.frameStep).toFixed(2) + 's');
  }

  function placeScatter(box, W, H, headBottom, footTop, size) {
    var placed = [];
    var safeL = box.left - 12, safeR = box.right + 12;
    var safeTop = box.top - 8, safeBottom = box.bottom + 8;

    function clash(rect, gap) {
      for (var i = 0; i < placed.length; i++) {
        var p = placed[i];
        if (!(rect.r + gap < p.l || rect.l > p.r + gap || rect.b + gap < p.t || rect.t > p.b + gap)) return true;
      }
      return false;
    }

    var sides = [];
    for (var i = 0; i < frameEls.length; i++) sides.push(i % 2 === 0 ? -1 : 1);
    for (var k = sides.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var tmp = sides[k]; sides[k] = sides[j]; sides[j] = tmp;
    }

    var total = { '-1': 0, '1': 0 }, used = { '-1': 0, '1': 0 };
    sides.forEach(function (s) { total[s]++; });

    frameEls.forEach(function (el, idx) {
      var side = sides[idx];
      var frac = total[side] <= 1 ? 0.5 : (used[side] / (total[side] - 1));
      used[side] += 1;

      var yLo = Math.max(headBottom, safeTop - size * 0.18);
      var yHi = Math.min(footTop, safeBottom + size * 0.18) - size;
      if (yHi < yLo) yHi = yLo + 1;

      var best = null, n, x, y, rect;
      for (n = 0; n < 240 && !best; n++) {
        if (side < 0) x = rnd(12, Math.max(12, safeL - size - 10));
        else x = rnd(Math.min(W - size - 12, safeR + 10), W - size - 12);
        if (!isFinite(x) || x < 8) continue;
        y = yLo + (yHi - yLo) * clamp(frac + rnd(-0.18, 0.18), 0, 1);
        rect = { l: x, t: y, r: x + size, b: y + size };
        if (clash(rect, 20)) continue;
        best = { x: x, y: y };
      }
      for (n = 0; n < 240 && !best; n++) {
        x = rnd(10, Math.max(10, W - size - 10));
        y = rnd(headBottom, Math.max(headBottom + 8, footTop - size));
        rect = { l: x, t: y, r: x + size, b: y + size };
        if (rect.r > safeL && rect.l < safeR && rect.b > safeTop && rect.t < safeBottom) continue;
        if (clash(rect, 20)) continue;
        best = { x: x, y: y };
      }
      if (!best) {
        var cols = Math.max(1, Math.floor(W / (size + 16)));
        best = {
          x: Math.min(W - size - 8, 10 + (idx % cols) * (size + 16)),
          y: Math.min(footTop - size, headBottom + Math.floor(idx / cols) * (size + 18))
        };
      }

      placed.push({ l: best.x, t: best.y, r: best.x + size, b: best.y + size });
      decorate(el, idx, best.x, best.y, size);
    });
  }

  function hitTree(rect, box, gap) {
    return rect.r > box.left - gap && rect.l < box.right + gap &&
           rect.b > box.top - gap && rect.t < box.bottom + gap;
  }

  function hitPlaced(rect, placed, gap) {
    for (var i = 0; i < placed.length; i++) {
      var p = placed[i];
      if (!(rect.r + gap < p.l || rect.l > p.r + gap || rect.b + gap < p.t || rect.t > p.b + gap)) return true;
    }
    return false;
  }

  function placeRing(box, W, H, headBottom, footTop, size) {
    var cx = (box.left + box.right) / 2;
    var cy = (box.top + box.bottom) / 2;
    var treeW = box.right - box.left;
    var gap = Math.max(10, size * 0.32);
    var minY = Math.max(8, headBottom);
    var maxY = Math.max(minY + 8, footTop - size);

    var rxOut = Math.max(treeW * 0.5 + size * 1.25, W * 0.26);
    var ryOut = Math.max(H * 0.30, size * 3.2);
    rxOut = Math.min(rxOut, W * 0.5 - size * 0.5 - 14);
    ryOut = Math.min(ryOut, H * 0.5 - size * 0.5 - 14);

    var rxIn = Math.max(treeW * 0.5 + size * 0.7, rxOut * 0.62);
    var ryIn = Math.max(ryOut * 0.58, size * 2.4);

    var GOLD = Math.PI * (3 - Math.sqrt(5));
    var placed = [];

    function rectOf(x, y) {
      return { l: x, t: y, r: x + size, b: y + size };
    }

    frameEls.forEach(function (el, i) {
      var inner = i % 2 === 0;
      var rx = inner ? rxIn : rxOut;
      var ry = inner ? ryIn : ryOut;
      var best = null;

      // 在椭圆上换个角度 / 半径反复试探，直到不压树也不压已放置的框
      for (var a = 0; a < 160 && !best; a++) {
        var ang = (i + a * 0.23) * GOLD;
        var k = 1 + (a % 7) * 0.035;
        var x = cx + Math.cos(ang) * rx * k - size / 2;
        var y = cy + Math.sin(ang) * ry * k - size / 2;
        x = clamp(x, 10, Math.max(10, W - size - 10));
        y = clamp(y, minY, maxY);
        var rect = rectOf(x, y);
        if (hitTree(rect, box, gap)) continue;
        if (hitPlaced(rect, placed, gap)) continue;
        best = rect;
      }

      // 兜底：贴树两侧排成两列
      if (!best) {
        var leftSide = i % 2 === 0;
        var x2 = leftSide ? Math.max(8, box.left - size - gap) : Math.min(W - size - 8, box.right + gap);
        var perCol = Math.max(1, Math.ceil(frameEls.length / 2));
        var slot = Math.floor(i / 2);
        var t = perCol <= 1 ? 0.5 : (slot / (perCol - 1));
        var y2 = minY + t * (maxY - minY);
        best = rectOf(clamp(x2, 8, W - size - 8), clamp(y2, minY, maxY));
      }

      placed.push(best);
      decorate(el, i, best.l, best.t, size);
    });
  }

  function placeFrames() {
    if (!frameEls.length) return;
    var api = X.bg;
    var box = api && api.getTreeBox ? api.getTreeBox() : null;
    if (!box) return;

    var N = frameEls.length;
    var W = window.innerWidth;
    var H = window.innerHeight;
    var headBottom = document.querySelector('.masthead').getBoundingClientRect().bottom + 8;
    var footTop = document.querySelector('.foot').getBoundingClientRect().top - 10;

    var scatter = N <= 6;
    var minS = scatter ? (W < 640 ? 46 : 58) : (W < 640 ? 26 : 38);
    var maxS = scatter ? 124 : 104;
    var ratio = scatter
      ? rnd(0.085, 0.125)
      : (N >= 16 ? rnd(0.042, 0.062) : rnd(0.05, 0.075));
    var size = Math.round(clamp(Math.min(W, H) * ratio, minS, maxS));

    if (scatter) placeScatter(box, W, H, headBottom, footTop, size);
    else placeRing(box, W, H, headBottom, footTop, size);
  }

  function bindEvents() {
    if (bound) return;
    bound = true;

    picker.addEventListener('change', function () {
      if (picker.files && picker.files.length) {
        assignFiles(picker.files, target ? (+target.dataset.i) : firstEmpty());
      }
      picker.value = '';
      target = null;
    });

    root.addEventListener('click', function (e) {
      var fig = e.target.closest ? e.target.closest('.frame') : null;
      if (!fig) return;
      e.preventDefault();
      e.stopPropagation();
      target = fig;
      picker.click();
    });

    window.addEventListener('dragover', function (e) {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      document.body.classList.add('dragging');
    });
    window.addEventListener('dragleave', function (e) {
      if (e.relatedTarget) return;
      document.body.classList.remove('dragging');
    });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      document.body.classList.remove('dragging');
      var fig = e.target.closest ? e.target.closest('.frame') : null;
      assignFiles(e.dataTransfer.files, fig ? (+fig.dataset.i) : firstEmpty());
    });
  }

  function init() {
    var urls = entries();
    root.innerHTML = '';
    frameEls = [];

    urls.forEach(function (url, i) {
      var fig = tpl.content.firstElementChild.cloneNode(true);
      fig.dataset.i = i;
      fig.querySelector('figcaption').textContent = pad(i + 1);
      root.appendChild(fig);
      frameEls.push(fig);
      bindImg(fig, url, false);
    });

    bindEvents();
  }

  X.photos = {
    init: init,
    placeFrames: placeFrames,
    setImage: function (fig, url, isBlob) { bindImg(fig, url, isBlob); },
    firstEmpty: firstEmpty,
    count: function () { return frameEls.length; }
  };
})();

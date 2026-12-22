(function () {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var stacked = window.matchMedia('(max-width: 820px), (prefers-reduced-motion: reduce)');
  var css = getComputedStyle(document.documentElement);
  var $ = function (selector) { return document.querySelector(selector); };
  var all = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };
  var clamp01 = function (v) { return Math.max(0, Math.min(1, v)); };
  var ease = function (t) { t = clamp01(t); return t * t * (3 - 2 * t); };
  var color = function (name) { return css.getPropertyValue(name).trim(); };

  function shape(tag, attrs, parent) {
    var node = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    parent.appendChild(node);
    return node;
  }

  // Повторяемый «случай»: рисунок одинаков при каждой загрузке
  function seeded(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  }

  // Сужающийся сук: контур вокруг ломаной points, толщина от from до to
  function limb(points, from, to) {
    var left = [], right = [];
    points.forEach(function (p, i) {
      var a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      var length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      var half = (from + (to - from) * Math.pow(i / (points.length - 1), 0.8)) / 2;
      var nx = -(b[1] - a[1]) / length * half, ny = (b[0] - a[0]) / length * half;
      left.push((p[0] + nx).toFixed(1) + ' ' + (p[1] + ny).toFixed(1));
      right.unshift((p[0] - nx).toFixed(1) + ' ' + (p[1] - ny).toFixed(1));
    });
    return 'M' + left.concat(right).join('L') + 'Z';
  }

  /* ---------- первый экран ---------- */

  // На узком экране текст лежит поверх кроны, а сухая ветка свисает поверх текста
  var narrow = window.matchMedia('(max-width: 820px)').matches;
  Reveal.mount($('#tree'), {
    before: { lg: 'assets/c/tree-before.webp', sm: 'assets/c/tree-before-sm.webp' },
    after: { lg: 'assets/c/tree-after.webp', sm: 'assets/c/tree-after-sm.webp' },
    mode: 'edge',
    fit: 'contain',
    radius: 0.05,
    start: 0,
    area: $('.hero'),
    toggle: $('#toggle'),
    shade: 'rgba(66, 48, 22, 0.3)', // запущенная листва тусклее и суше
    front: narrow ? { el: $('#tree-branch'), before: 'assets/c/branch-before.webp', after: 'assets/c/branch-after.webp' } : null
  });

  /* ---------- спуск по дереву ---------- */

  // Всё рисуется в координатах вырезанного кадра 1720 × 1820
  var WORLD_W = 1720, WORLD_H = 1820;
  var CUT = 1558, GROUND = 1634, TRUNK_X = 893, TRUNK_HALF = 49;
  // камера: центр кадра и сколько единиц должно поместиться по ширине и высоте
  var FRAMES = [
    { x: 760, y: 610, w: 1180, h: 1240 },
    { x: 893, y: 1440, w: 520, h: 560 },
    { x: 893, y: 1690, w: 560, h: 470 }
  ];
  var pictures = {};

  // дёрн с травинками; ниже него земля и корни
  var turf = new Path2D((function () {
    var random = seeded(19), d = 'M-3000 ' + GROUND;
    for (var x = -3000; x < 5000; x += 5 + random() * 9) {
      var h = random() < 0.16 ? 10 + random() * 14 : 2 + random() * 7;
      d += 'L' + x.toFixed(1) + ' ' + (GROUND + 3) + 'L' + (x + random() * 6).toFixed(1) + ' ' + (GROUND - h).toFixed(1);
    }
    for (x = 5000; x > -3000; x -= 14) d += 'L' + x + ' ' + (GROUND + 10 + 3 * Math.sin(x / 19) + random() * 4).toFixed(1);
    return d + 'Z';
  })());

  var roots = (function () {
    var random = seeded(31), parts = [];
    function grow(x, y, angle, length, width, children) {
      var points = [], steps = 30, turn = (random() - 0.5) * 0.02, phase = random() * 6;
      for (var i = 0; i <= steps; i++) {
        points.push([x, y]);
        if (children && i && i % (children > 1 ? 8 : 11) === 0) {
          var side = random() < 0.5 ? 1 : -1;
          grow(x, y, angle + side * (0.45 + random() * 0.35), length * (0.62 - i / steps * 0.3), width * (0.62 - i / steps * 0.35), children - 1);
        }
        angle += turn + 0.075 * Math.sin(i * 0.62 + phase) + (random() - 0.5) * 0.08;
        // под самой травой корень уходит вниз, а не наружу
        if (y < GROUND + 26 && i > 3) angle += (Math.PI / 2 - angle) * 0.12;
        x += Math.cos(angle) * length / steps;
        y += Math.sin(angle) * length / steps;
      }
      parts.push(new Path2D(limb(points, width, 1.4)));
    }
    // шейка корня под дёрном
    var neck = new Path2D();
    neck.ellipse(TRUNK_X, GROUND, 80, 64, 0, 0, Math.PI);
    parts.push(neck);
    [[-56, 18, 2.8, 250, 26], [-44, 28, 2.42, 250, 28], [-20, 40, 1.98, 215, 30], [8, 44, 1.5, 225, 28], [30, 38, 1.06, 220, 28], [46, 28, 0.7, 250, 28], [56, 18, 0.34, 240, 26]].forEach(function (r) {
      grow(TRUNK_X + r[0], GROUND + r[1], r[2], r[3], r[4], 2);
    });
    return parts;
  })();

  // Сверху вниз по кроне идёт волнистая граница: выше неё дерево уже обрезано
  function drawTree(ctx, wipe) {
    var y = -80 + wipe * 1980, line = '';
    for (var x = 2000; x >= -200; x -= 40) line += 'L' + x + ' ' + (y + 26 * Math.sin(x / 90) + 14 * Math.sin(x / 37)).toFixed(1);
    if (wipe < 1) {
      ctx.save();
      ctx.clip(new Path2D('M-200 2100H2000' + line + 'Z'));
      ctx.drawImage(pictures.before, 0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }
    ctx.save();
    ctx.clip(new Path2D('M-200 -200H2000' + line + 'Z'));
    ctx.drawImage(pictures.after, 0, 0, WORLD_W, WORLD_H);
    // ствол и нижние сучья крупнее остального кадра, поэтому у них своя картинка
    ctx.clearRect(640, 1130, 500, 570);
    ctx.drawImage(pictures.trunk, 590, 1080, 600, 620);
    ctx.restore();
  }

  function drawStump(ctx) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, CUT, WORLD_W, 300);
    ctx.clip();
    ctx.drawImage(pictures.trunk, 590, 1080, 600, 620);
    ctx.restore();
    ctx.lineWidth = 1.2;
    [1, 0.8, 0.6, 0.41, 0.24, 0.09].forEach(function (k, i) {
      ctx.beginPath();
      ctx.ellipse(TRUNK_X + (1 - k) * 6, CUT + 1, TRUNK_HALF * k, 11 * k, 0, 0, Math.PI * 2);
      if (!i) { ctx.fillStyle = color('--bark-400'); ctx.fill(); }
      ctx.strokeStyle = i ? '#8a6540' : '#3d3020';
      ctx.stroke();
    });
  }

  // p: 0 крона, 1 ствол, 2 пень
  function drawFrame(canvas, p) {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || !pictures.trunk) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    var i = p < 1 ? 0 : 1, t = ease((p - i - 0.2) / 0.6);
    var a = FRAMES[i], b = FRAMES[i + 1];
    var zoom = function (f) { return Math.max(w / f.w, h / f.h); };
    var za = zoom(a), zb = zoom(b), scale = za * Math.pow(zb / za, t);
    // центр кадра сдвигается вместе с масштабом, поэтому наезд идёт без рывка
    var mix = Math.abs(za - zb) < 0.001 ? t : (1 / za - 1 / scale) / (1 / za - 1 / zb);
    var cx = a.x + (b.x - a.x) * mix, cy = a.y + (b.y - a.y) * mix;

    var ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, (w / 2 - cx * scale) * dpr, (h / 2 - cy * scale) * dpr);

    var wipe = clamp01((p + 0.45) / 0.9);
    var saw = ease((p - 0.6) / 0.4);
    var fall = clamp01((p - 1.2) / 0.55);

    if (fall > 0) drawStump(ctx);
    if (fall < 1) {
      ctx.save();
      if (fall > 0) {
        ctx.globalAlpha = 1 - ease((fall - 0.7) / 0.3);
        ctx.translate(TRUNK_X + TRUNK_HALF, CUT);
        ctx.rotate(fall * fall * 1.5);
        ctx.translate(-TRUNK_X - TRUNK_HALF, -CUT);
        ctx.beginPath();
        ctx.rect(-200, -200, 2200, CUT + 200);
        ctx.clip();
      }
      drawTree(ctx, wipe);
      ctx.restore();
    }

    ctx.fillStyle = color('--moss-600');
    ctx.fillRect(-3000, GROUND, 8000, 1600);
    ctx.fillStyle = color('--forest-950');
    roots.forEach(function (root) { ctx.fill(root); });
    ctx.fillStyle = color('--moss-600');
    ctx.fill(turf);

    // линия реза: светлая на стволе, тёмная рядом с ним
    for (var x = -128; fall === 0 && x < -128 + 256 * saw; x += 24) {
      ctx.fillStyle = color(Math.abs(x + 8) < TRUNK_HALF + 4 ? '--snow' : '--forest-950');
      ctx.fillRect(TRUNK_X + x, CUT - 2.5, 16, 5);
    }
  }

  var descent = $('.descent'), stage = $('#stage'), articles = all('.descent article'), strip = $('.strip');
  function paintDescent() {
    if (stacked.matches) {
      all('[data-frame]').forEach(function (canvas) { drawFrame(canvas, Number(canvas.dataset.frame)); });
      return;
    }
    var rect = descent.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    var step = articles[1].offsetTop - articles[0].offsetTop;
    drawFrame(stage, Math.max(-0.45, Math.min(2, (strip.offsetHeight - rect.top) / step)));
  }

  function loadPicture(name, src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { pictures[name] = img; resolve(); };
      img.onerror = function () { reject(new Error(src)); };
      img.src = src;
    });
  }
  var small = window.matchMedia('(max-width: 700px)').matches;
  Promise.all([
    loadPicture('before', small ? 'assets/c/tree-before-sm.webp' : 'assets/c/tree-before.webp'),
    loadPicture('after', small ? 'assets/c/tree-after-sm.webp' : 'assets/c/tree-after.webp'),
    loadPicture('trunk', 'assets/c/trunk.webp')
  ]).then(paintDescent).catch(function (error) { console.error(error); });

  var queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; paintDescent(); });
  }
  window.addEventListener('scroll', function () { if (!stacked.matches) queue(); }, { passive: true });
  window.addEventListener('resize', queue);
  stacked.addEventListener('change', queue);

  /* ---------- отрывные полоски с номером ---------- */

  (function drawTabs(box) {
    var count = window.innerWidth < 700 ? 8 : window.innerWidth < 1100 ? 14 : 20;
    var torn = [2, 5, 11, 12, 17];
    for (var i = 0; i < count; i++) {
      var tab = document.createElement('i');
      if (torn.indexOf(i) >= 0) tab.className = 'is-torn';
      else {
        var number = tab.appendChild(document.createElement('span'));
        number.textContent = SITE.phone;
        number.classList.toggle('stub', SITE.phoneIsStub);
      }
      box.appendChild(tab);
    }
  })($('#tabs'));

  /* ---------- «Przed / Po» ---------- */

  var compare = $('#compare'), range = compare.querySelector('input');
  function paintCompare() {
    compare.style.setProperty('--at', range.value + '%');
    range.setAttribute('aria-valuetext', 'Przed: ' + range.value + '%');
  }
  range.addEventListener('input', paintCompare);
  paintCompare();

  var picks = all('#works-list button');
  picks.forEach(function (button) {
    button.addEventListener('click', function () {
      picks.forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); });
      $('#work-name').firstElementChild.textContent = 'Realizacja ' + button.textContent + ':';
      range.value = 50;
      paintCompare();
    });
  });

  /* ---------- пила ---------- */

  (function drawSaw(svg) {
    var teeth = '', count = 30;
    for (var i = 0; i < count; i++) {
      // полотно чуть изогнуто, зубья идут по нижнему краю
      var t = i / count, x = 500 - t * 480, y = 236 - 60 * Math.sin(t * 1.9) - t * 34;
      teeth += 'L' + x.toFixed(1) + ' ' + y.toFixed(1) + 'L' + (x - 11).toFixed(1) + ' ' + (y + 17).toFixed(1);
    }
    shape('path', { class: 'blade', d: 'M520 140C380 50 180 30 14 96' + 'L8 128' + teeth.match(/L[^L]+/g).reverse().join('') + 'L520 236Z' }, svg);
    shape('path', { class: 'grip', d: 'M486 128C560 118 616 140 660 176C700 208 744 222 752 262C758 296 728 316 700 300C672 284 660 262 624 254C580 246 540 262 490 250C470 246 466 134 486 128Z' }, svg);
    shape('circle', { class: 'rivet', cx: 516, cy: 170, r: 9 }, svg);
    shape('circle', { class: 'rivet', cx: 520, cy: 218, r: 9 }, svg);
  })($('#saw'));

  /* ---------- ветка и бирки ---------- */

  var branchY = function (x) { return 150 + 34 * Math.sin(x / 230 + 0.6) + 9 * Math.sin(x / 61) - x * 0.035; };
  (function drawBranch(svg) {
    var random = seeded(53), points = [];
    for (var x = -40; x <= 1380; x += 20) points.push([x, branchY(x)]);

    function leaf(x, y, angle, size) {
      shape('path', {
        class: 'leaf' + (random() < 0.4 ? ' leaf--alt' : ''),
        d: 'M0 0C14 -28 52 -34 96 0C52 28 16 24 0 0Z',
        transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + angle.toFixed(0) + ') scale(' + size.toFixed(2) + ')'
      }, svg);
    }
    [150, 330, 560, 760, 960, 1150].forEach(function (from, n) {
      var up = n % 3 === 2 ? 1 : -1, reach = 150 - n * 9, twig = [], y0 = branchY(from);
      for (var i = 0; i <= 12; i++) twig.push([from + i / 12 * reach, y0 + up * Math.pow(i / 12, 0.75) * reach * 0.6 + 4 * Math.sin(i)]);
      for (i = 3; i <= 12; i += 2) leaf(twig[i][0], twig[i][1], up * 30 + (i % 4 === 1 ? 1 : -1) * (35 + random() * 25), 0.6 + random() * 0.4);
      leaf(twig[12][0], twig[12][1], up * 24, 1);
      shape('path', { class: 'wood', d: limb(twig, 13 - n, 3) }, svg);
    });
    [-46, 8, 52].forEach(function (angle) { leaf(1378, branchY(1378), angle, 0.95); });
    shape('path', { class: 'wood', d: limb(points, 40, 5) }, svg);
  })($('#branch'));

  // верёвка начинается точно на ветке или на нижнем крае предыдущей бирки
  var tags = all('.tag'), branchSvg = $('#branch');
  function hangTags() {
    var box = branchSvg.getBoundingClientRect(), scale = box.width / 1440;
    tags.forEach(function (tag, i) {
      var rect = tag.getBoundingClientRect();
      var hung = getComputedStyle(tag).getPropertyValue('--hung').trim() === '1';
      var from = hung ? box.top + branchY((rect.left + rect.width / 2 - box.left) / scale) * scale : tags[i - 1].getBoundingClientRect().bottom;
      tag.style.setProperty('--rope', Math.max(24, rect.top - from).toFixed(1) + 'px');
    });
  }
  window.addEventListener('resize', hangTags);
  document.fonts.ready.then(hangTags);
  hangTags();
  tags.forEach(function (tag) {
    tag.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse') tag.classList.add('is-swinging'); });
    tag.addEventListener('animationend', function () { tag.classList.remove('is-swinging'); });
  });
})();

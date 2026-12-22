(function () {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var narrow = window.matchMedia('(max-width: 820px)');
  var phone = window.matchMedia('(max-width: 640px)'); // ветка растёт вниз
  var $ = function (selector) { return document.querySelector(selector); };
  var all = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };
  var clamp01 = function (v) { return Math.max(0, Math.min(1, v)); };

  function shape(tag, attrs, parent) {
    var node = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    parent.appendChild(node);
    return node;
  }

  // Повторяемый «случай», чтобы рисунок не менялся от загрузки к загрузке
  function seeded(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  }

  /* ---------- дерево ---------- */

  var portrait = window.matchMedia('(max-aspect-ratio: 1/1), (max-width: 820px)').matches;
  Reveal.mount($('#tree'), {
    before: { lg: 'assets/tree-before-cut.webp', sm: 'assets/tree-before-cut-sm.webp' },
    after: { lg: 'assets/tree-after-cut.webp', sm: 'assets/tree-after-cut-sm.webp' },
    mode: 'spot',
    fit: 'contain',
    radius: portrait ? 0.24 : 0.19,
    area: $('.hero'),
    toggle: $('#toggle'),
    shade: 'rgba(6, 30, 26, 0.38)',
    front: portrait
      ? { el: $('#tree-front'), before: 'assets/front-before-tall.webp', after: 'assets/front-after-tall.webp' }
      : { el: $('#tree-front'), before: 'assets/front-before.webp', after: 'assets/front-after.webp' }
  });

  /* ---------- шапка ---------- */

  var top = $('.top');
  function paintTop() { top.classList.toggle('is-solid', window.scrollY > window.innerHeight * 0.6); }

  /* ---------- услуги ---------- */

  var panels = all('.panel').map(function (el) { return { el: el, title: el.querySelector('h3'), button: el.querySelector('button') }; });
  function openPanel(panel) {
    panels.forEach(function (item) {
      item.el.classList.toggle('is-open', item === panel);
      item.button.setAttribute('aria-expanded', String(item === panel));
    });
  }
  panels.forEach(function (panel) {
    panel.el.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse' && !narrow.matches) openPanel(panel); });
    panel.button.addEventListener('click', function () { openPanel(panel); });
    panel.button.addEventListener('focus', function (event) { if (event.target.matches(':focus-visible')) openPanel(panel); });
  });
  // на узком экране все описания открыты, поэтому заголовок остаётся просто текстом
  function placeTitles() {
    panels.forEach(function (panel) {
      var from = narrow.matches ? panel.button : panel.title;
      var to = narrow.matches ? panel.title : panel.button;
      if (panel.title.contains(panel.button) !== narrow.matches) return;
      while (from.firstChild) to.appendChild(from.firstChild);
      if (narrow.matches) panel.button.remove();
      else panel.title.appendChild(panel.button);
    });
  }
  narrow.addEventListener('change', placeTitles);
  placeTitles();

  /* ---------- годовые кольца ---------- */

  var rings = [];
  (function drawRings(svg) {
    var random = seeded(77);
    var RING_COUNT = 24, OUTER = 440;

    // общий изгиб ствола растёт к коре, у каждого кольца есть и своё дрожание
    function ringPath(radius, rough, phase) {
      var share = radius / OUTER, points = [], steps = 240;
      for (var i = 0; i < steps; i++) {
        var a = i / steps * Math.PI * 2;
        var bend = 0.05 * Math.sin(a + 0.6) + 0.035 * Math.sin(2 * a + 2.1) + 0.022 * Math.sin(3 * a + 4) + 0.013 * Math.sin(5 * a + 1.2);
        var own = rough * (Math.sin(a * 9 + phase) * 0.5 + Math.sin(a * 17 + phase * 2.3) * 0.3 + Math.sin(a * 31 + phase * 3.7) * 0.2);
        var r = radius * (1 + bend * share) + own;
        points.push((Math.cos(a) * r - 26 * (1 - share)).toFixed(1) + ' ' + (Math.sin(a) * r + 14 * (1 - share)).toFixed(1));
      }
      return 'M' + points.join('L') + 'Z';
    }

    shape('path', { d: ringPath(OUTER + 34, 11, 2), class: 'bark' }, svg);
    shape('path', { d: ringPath(OUTER + 6, 4, 5), class: 'wood' }, svg);

    var widths = [], sum = 0;
    for (var i = 0; i < RING_COUNT; i++) {
      // хорошие и сухие годы: ширина колец ходит волной и сужается к коре
      var w = (1.25 - i / RING_COUNT * 0.6) * (0.55 + 0.45 * Math.sin(i * 0.9) + random() * 0.8);
      widths.push(Math.max(0.35, w));
      sum += widths[i];
    }
    var radius = 128, step = (OUTER - 128) / sum;
    for (i = 0; i < RING_COUNT; i++) {
      radius += widths[i] * step;
      rings.push(shape('path', {
        d: ringPath(radius, 1 + radius / 150, random() * 6),
        pathLength: 1,
        'stroke-dasharray': 1,
        'stroke-width': (1.4 + random() * 2.6).toFixed(1),
        'stroke-opacity': (0.5 + random() * 0.45).toFixed(2)
      }, svg));
    }

    // трещины усыхания: узкие клинья от коры к сердцевине
    [[0.62, 235, 9], [2.75, 330, 5], [5.1, 300, 6]].forEach(function (c) {
      var a = c[0], from = OUTER + 12, mid = (from + c[1]) / 2;
      var at = function (r, off) { return (Math.cos(a) * r - Math.sin(a) * off).toFixed(1) + ' ' + (Math.sin(a) * r + Math.cos(a) * off).toFixed(1); };
      shape('path', { class: 'crack', d: 'M' + at(from, -c[2]) + 'L' + at(mid, -c[2] * 0.7 + 5) + 'L' + at(c[1], 0) + 'L' + at(mid + 14, c[2] * 0.5 + 5) + 'L' + at(from, c[2]) + 'Z' }, svg);
    });

    var center = shape('text', { x: -20, y: 28 }, svg);
    center.textContent = 'Koluszki';
    [[268, 'ring-text-1'], [388, 'ring-text-2']].forEach(function (item, i) {
      var r = item[0];
      shape('path', { id: item[1], d: 'M' + (-r) + ' 0A' + r + ' ' + r + ' 0 0 1 ' + r + ' 0', stroke: 'none', style: 'stroke:none' }, svg);
      // первым проходом надпись расчищает место среди колец
      ['ring-label ring-label--gap', 'ring-label'].forEach(function (name) {
        var label = shape('text', { class: name }, svg);
        shape('textPath', { href: '#' + item[1], startOffset: i ? '40%' : '56%' }, label).textContent = '[lista miejscowości]';
      });
    });
  })($('#rings'));

  /* ---------- ветка ---------- */

  var branch = [];
  function drawBranch() {
    var svg = $('#branch'), vertical = phone.matches, random = seeded(41);
    svg.textContent = '';
    branch = [];
    svg.setAttribute('viewBox', vertical ? '0 0 260 1000' : '0 0 1320 300');

    // ветка рисуется вдоль оси x; на телефоне она растёт сверху вниз
    var length = vertical ? 1000 : 1320, middle = vertical ? 135 : 190;
    var map = function (x, y) { return vertical ? [y, x] : [x, y]; };
    var line = function (t) { return [t * length * 0.95, middle + 26 * Math.sin(t * 5.2) - 40 * t + 9 * Math.sin(t * 17)]; };

    function wood(points, from, to, start, end) {
      for (var i = 1; i < points.length; i++) {
        var k = i / (points.length - 1), a = map.apply(null, points[i - 1]), b = map.apply(null, points[i]);
        var node = shape('path', { class: 'wood', d: 'M' + a.map(Math.round) + 'L' + b.map(Math.round), 'stroke-width': (from + (to - from) * k).toFixed(1) }, svg);
        branch.push({ node: node, at: start + (end - start) * k });
      }
    }
    function leaf(x, y, angle, size, at) {
      var p = map(x, y), g = shape('g', {}, svg);
      if (vertical) angle = 90 - angle;
      shape('path', { class: 'leaf ' + ['', 'leaf--light', 'leaf--dark'][branch.length % 3], d: 'M0 0C14 -26 50 -32 92 0C50 26 16 22 0 0Z' }, g);
      shape('path', { class: 'vein', d: 'M8 0Q44 -5 78 -1M30 -2L44 -15M46 -3L58 -14M32 -2L46 10M50 -3L61 7' }, g);
      branch.push({ node: g, at: at, leaf: 'translate(' + Math.round(p[0]) + ' ' + Math.round(p[1]) + ') rotate(' + Math.round(angle) + ') scale(', size: size });
    }

    var main = [];
    for (var i = 0; i <= 60; i++) main.push(line(i / 60));
    wood(main, 24, 4, 0, 0.92);

    [0.13, 0.46, 0.8].forEach(function (t, n) {
      [-1, 1].forEach(function (side) {
        var p = line(t + (side > 0 ? 0.045 : 0)), twig = [], reach = (side < 0 ? 120 : 74) - n * 8;
        for (var i = 0; i <= 12; i++) twig.push([p[0] + i / 12 * reach, p[1] + side * Math.pow(i / 12, 0.8) * reach * 0.62 + 5 * Math.sin(i)]);
        wood(twig, 9 - n * 1.5, 2.5, t, t + 0.08);
        for (i = 3; i <= 12; i += 2) {
          var side2 = i % 4 === 1 ? 1 : -1;
          leaf(twig[i][0], twig[i][1], side * 32 + side2 * (38 + random() * 22), 0.62 + random() * 0.32, t + 0.05 + i * 0.008);
        }
        leaf(twig[12][0], twig[12][1], side * 22, 0.95, t + 0.15);
      });
    });
    leaf(line(1)[0], line(1)[1], -8, 0.9, 0.95);
    leaf(line(0.97)[0], line(0.97)[1], -52, 0.7, 0.93);
    leaf(line(0.96)[0], line(0.96)[1], 44, 0.7, 0.93);
  }

  /* ---------- рисунок следует за прокруткой ---------- */

  // 0, когда верх элемента входит снизу; 1, когда его центр поднялся к середине экрана
  function progress(el) {
    if (reduced.matches) return 1;
    var rect = el.getBoundingClientRect(), view = window.innerHeight;
    return clamp01((view * 0.95 - rect.top) / (view * 0.45 + rect.height / 2));
  }

  function paint() {
    paintTop();
    var p = progress($('#rings'));
    rings.forEach(function (ring, i) {
      ring.setAttribute('stroke-dashoffset', (1 - clamp01(p * 1.7 - i / rings.length * 0.7)).toFixed(3));
    });
    p = progress($('#branch')) * 1.15;
    branch.forEach(function (part) {
      if (part.leaf) part.node.setAttribute('transform', part.leaf + (clamp01((p - part.at) / 0.08) * part.size).toFixed(3) + ')');
      else part.node.style.visibility = p >= part.at ? 'visible' : 'hidden';
    });
  }

  var queued = false;
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; paint(); });
  }
  phone.addEventListener('change', function () { drawBranch(); queue(); });
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  drawBranch();
  paint();

  /* ---------- лента работ ---------- */

  var ribbon = $('#ribbon');
  var arrows = all('[data-scroll]');
  function paintArrows() {
    arrows[0].disabled = ribbon.scrollLeft < 8;
    arrows[1].disabled = ribbon.scrollLeft > ribbon.scrollWidth - ribbon.clientWidth - 8;
  }
  arrows.forEach(function (button) {
    button.addEventListener('click', function () {
      ribbon.scrollBy({ left: Number(button.dataset.scroll) * ribbon.clientWidth * 0.7, behavior: reduced.matches ? 'auto' : 'smooth' });
    });
  });
  ribbon.addEventListener('scroll', paintArrows, { passive: true });
  window.addEventListener('resize', paintArrows);
  paintArrows();

  /* ---------- номер во всю ширину: на телефоне в две строки ---------- */

  var digits = SITE.phone.split(' ');
  var half = Math.ceil(digits.length / 2);
  $('#giant').innerHTML = '<span class="giant__number"><span></span> <span></span></span>';
  [digits.slice(0, half), digits.slice(half)].forEach(function (part, i) {
    $('.giant__number').children[i].textContent = part.join('\u00a0');
  });
  $('.giant__number').classList.toggle('stub', SITE.phoneIsStub);
})();

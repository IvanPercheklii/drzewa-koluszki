(function () {
  'use strict';

  var $ = function (selector) { return document.querySelector(selector); };
  var all = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };

  /* ---------- дерево: кисть ---------- */

  Reveal.mount($('#tree'), {
    before: { lg: 'assets/b/day-before.webp', sm: 'assets/b/day-before-sm.webp' },
    after: { lg: 'assets/b/day-after.webp', sm: 'assets/b/day-after-sm.webp' },
    mode: 'brush',
    fit: 'cover',
    focus: window.matchMedia('(max-width: 700px)').matches ? [0.5, 0] : [1, 0],
    radius: window.matchMedia('(max-width: 1000px)').matches ? 64 : 120,
    area: $('#stage'),
    toggle: $('#toggle'),
    front: {
      el: $('#tree-crown'),
      before: { lg: 'assets/b/crown-before.webp', sm: 'assets/b/crown-before-sm.webp' },
      after: { lg: 'assets/b/crown-after.webp', sm: 'assets/b/crown-after-sm.webp' }
    }
  });

  /* ---------- шапка ---------- */

  var top = $('.top');
  function paintTop() { top.classList.toggle('is-solid', window.scrollY > 24); }
  window.addEventListener('scroll', paintTop, { passive: true });
  paintTop();

  /* ---------- услуги: фото рядом со строкой ---------- */

  var rows = all('#services li');
  function showService(row) {
    if (row.classList.contains('is-active')) return;
    rows.forEach(function (item) {
      item.classList.toggle('was-active', item.classList.contains('is-active'));
      item.classList.toggle('is-active', item === row);
      item.querySelector('button').setAttribute('aria-pressed', String(item === row));
    });
  }
  rows.forEach(function (row) {
    row.addEventListener('pointerenter', function (event) { if (event.pointerType === 'mouse') showService(row); });
    row.querySelector('button').addEventListener('click', function () { showService(row); });
    row.querySelector('button').addEventListener('focus', function () { showService(row); });
  });

  /* ---------- точки на дереве ---------- */

  var ANSWERS = {
    top: { text: 'Złamany konar może spaść. Odetniemy go.', image: 'assets/b/spot-top.webp' },
    dry: { text: 'Suche gałęzie? Usuniemy je i\u00a0uporządkujemy koronę.', image: 'assets/b/spot-dry.webp' },
    root: { text: 'Drzewo ma zniknąć? Zetniemy je i\u00a0usuniemy pień.', image: 'assets/b/spot-root.webp' }
  };
  var spots = all('.spot');
  var loupe = $('.loupe');

  // Линия от точки к увеличенному фрагменту
  function drawLine() {
    var base = $('.check').getBoundingClientRect();
    var from = $('.spot[aria-pressed="true"]').getBoundingClientRect();
    var to = loupe.getBoundingClientRect();
    var x1 = from.right - base.left, y1 = from.top + from.height / 2 - base.top;
    var x2 = to.left - base.left, y2 = Math.max(to.top + 60, Math.min(to.bottom - 60, from.top + from.height / 2)) - base.top;
    var bend = x2 - Math.min(80, (x2 - x1) / 2);
    $('.check__line path').setAttribute('d', 'M' + x1 + ' ' + y1 + 'C' + bend + ' ' + y1 + ' ' + bend + ' ' + y2 + ' ' + x2 + ' ' + y2);
  }

  spots.forEach(function (spot) {
    spot.addEventListener('click', function () {
      var answer = ANSWERS[spot.dataset.spot];
      spots.forEach(function (item) { item.setAttribute('aria-pressed', String(item === spot)); });
      $('#answer').textContent = answer.text;
      loupe.querySelector('img').src = answer.image;
      drawLine();
    });
  });
  new ResizeObserver(drawLine).observe($('.check'));
})();

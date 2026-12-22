/*
  Проявление дерева «до» → «после» на canvas.

  Reveal.mount(el, {
    before, after,        путь или {lg, sm}: sm берётся на экране до 700px
    mode,                 'spot' пятно света со следом | 'brush' кисть, след остаётся | 'edge' живая кромка
    fit, focus,           'cover' | 'contain' и точка [x, y] в долях, как object-position
    radius,               радиус пятна или кисти; для edge половина ширины мягкой кромки. До 1: доля ширины картинки, больше: px
    area,                 элемент, который ловит указатель (по умолчанию el)
    toggle,               кнопка «Przed / Po»: aria-pressed и клик обслуживаются здесь
    shade,                цвет rgba(), которым притемняется «до»
    demo,                 false отключает показ эффекта при первом появлении
    start,                edge: начальное положение кромки 0…1
    front: {el, before, after}   второй слой из того же кадра с той же маской (листва поверх текста)
  }) → {setAfter(bool), destroy()}

  Внутри el может лежать <img> как запасной вариант: он скрывается, когда canvas готов.
  На el выставляются --reveal-x, --reveal-y (0…1) и --reveal-on (0…1).
*/
(function () {
  'use strict';

  var MASK_WIDTH = 420;
  var TRAIL_MS = 1100;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ease = function (t) { return t * t * (3 - 2 * t); };

  function makeCanvas(w, h) {
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    return canvas;
  }

  function load(source) {
    var small = window.matchMedia('(max-width: 700px)').matches;
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Reveal: ' + img.src)); };
      img.src = typeof source === 'string' ? source : (small && source.sm) || source.lg;
    });
  }

  function softDot() {
    var dot = makeCanvas(128, 128);
    var ctx = dot.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (var i = 0; i <= 10; i++) g.addColorStop(i / 10, 'rgba(0,0,0,' + (1 - ease(clamp((i / 10 - 0.35) / 0.65, 0, 1))) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return dot;
  }

  function mount(el, options) {
    var mode = options.mode || 'spot';
    var focus = options.focus || [0.5, 0.5];
    var area = options.area || el;
    var toggle = options.toggle || null;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    var layers = [{ el: el, before: options.before, after: options.after, shade: options.shade }];
    if (options.front) layers.push({ el: options.front.el, before: options.front.before, after: options.front.after, shade: options.shade });

    var dot = softDot();
    var mask = makeCanvas(1, 1);
    var maskCtx = mask.getContext('2d');
    var box = { w: 0, h: 0 };          // размер el в css px
    var frame = null;                  // где лежит картинка внутри el
    var trail = [];                    // spot: {x, y, t}; координаты в долях картинки
    var strokes = [];                  // brush: мазки, чтобы пережить resize
    var pointer = null;                // последняя точка указателя
    var brush = null;                  // сглаженная точка
    var edge = { x: options.start === undefined ? 0.08 : options.start, target: 0 };
    edge.target = edge.x;
    var level = 0, levelTarget = 0;    // общее «после» от кнопки
    var demo = null;                   // показ эффекта без указателя
    var demoDone = options.demo === false;
    var ready = false, visible = false, destroyed = false, raf = 0, last = 0;

    layers.forEach(function (layer) {
      layer.canvas = makeCanvas(1, 1);
      layer.canvas.setAttribute('aria-hidden', 'true');
      layer.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;max-width:none;pointer-events:none';
      layer.ctx = layer.canvas.getContext('2d');
      if (getComputedStyle(layer.el).position === 'static') layer.el.style.position = 'relative';
      layer.el.appendChild(layer.canvas);
    });

    /* ---------- размеры ---------- */

    function layout() {
      if (!ready) return;
      box.w = el.clientWidth;
      box.h = el.clientHeight;
      if (!box.w || !box.h) return;
      var img = layers[0].imgBefore;
      var scale = Math[options.fit === 'contain' ? 'min' : 'max'](box.w / img.naturalWidth, box.h / img.naturalHeight);
      frame = { w: img.naturalWidth * scale, h: img.naturalHeight * scale };
      frame.x = (box.w - frame.w) * focus[0];
      frame.y = (box.h - frame.h) * focus[1];
      // больше пикселей, чем в исходнике, рисовать незачем
      var dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, 1 / scale));
      layers.forEach(function (layer) {
        layer.canvas.width = Math.round(box.w * dpr);
        layer.canvas.height = Math.round(box.h * dpr);
        layer.scratch = makeCanvas(layer.canvas.width, layer.canvas.height);
        layer.sBefore = prescale(layer, layer.imgBefore, dpr, layer.shade);
        layer.sAfter = prescale(layer, layer.imgAfter, dpr);
      });
      mask.width = MASK_WIDTH;
      mask.height = Math.max(1, Math.round(MASK_WIDTH * frame.h / frame.w));
      strokes.forEach(stamp);
      render(performance.now()); // смена размера очистила canvas: рисуем до показа кадра
      wake();
    }

    function prescale(layer, img, dpr, shade) {
      var c = makeCanvas(layer.canvas.width, layer.canvas.height);
      var ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, frame.x * dpr, frame.y * dpr, frame.w * dpr, frame.h * dpr);
      if (shade) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, c.width, c.height);
      }
      return c;
    }

    function radius() {
      var r = options.radius === undefined ? 0.16 : options.radius;
      return r <= 1 ? r : r / frame.w;
    }

    /* ---------- маска ---------- */

    function stamp(p) {
      var r = radius() * mask.width * p.k;
      maskCtx.globalAlpha = p.a;
      maskCtx.drawImage(dot, p.x * mask.width - r, p.y * mask.height - r, r * 2, r * 2);
      maskCtx.globalAlpha = 1;
    }

    function drawSpot(now) {
      maskCtx.clearRect(0, 0, mask.width, mask.height);
      trail = trail.filter(function (p) { return now - p.t < TRAIL_MS; });
      trail.forEach(function (p) {
        var life = 1 - (now - p.t) / TRAIL_MS;
        stamp({ x: p.x, y: p.y, k: 0.45 + 0.55 * ease(life), a: 0.55 * ease(life) });
      });
      if (brush && brush.on > 0.01) stamp({ x: brush.x, y: brush.y, k: 1, a: brush.on });
    }

    // Край не прямой: каждая строка маски сдвинута суммой медленных волн
    function drawEdge(now) {
      var w = mask.width, h = mask.height, soft = Math.max(0.02, radius()) * w, t = reduced.matches ? 0 : now / 1000;
      maskCtx.clearRect(0, 0, w, h);
      var g = maskCtx.createLinearGradient(-soft, 0, soft, 0);
      for (var i = 0; i <= 8; i++) g.addColorStop(i / 8, 'rgba(0,0,0,' + (1 - ease(i / 8)) + ')');
      maskCtx.fillStyle = g;
      // у самых краёв волна гаснет, чтобы «до» и «после» показывались целиком
      var x = -soft + edge.x * (w + soft * 2);
      var amp = w * 0.055 * clamp(Math.min(edge.x, 1 - edge.x) * 8, 0, 1);
      for (var y = 0; y < h; y += 2) {
        var v = y / h;
        var wave = Math.sin(v * 7 + t * 0.9) + 0.55 * Math.sin(v * 17 - t * 1.3) + 0.3 * Math.sin(v * 41 + t * 1.7);
        var cx = x + wave * amp;
        maskCtx.setTransform(1, 0, 0, 1, cx, 0);
        maskCtx.fillRect(-cx - 1, y, w + 2, 2);
      }
      maskCtx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /* ---------- кадр ---------- */

    function compose(layer) {
      var ctx = layer.ctx, c = layer.canvas, s = layer.scratch.getContext('2d');
      var k = c.width / box.w;
      var m = [frame.x * k, frame.y * k, frame.w * k, frame.h * k];
      ctx.globalCompositeOperation = 'copy';
      ctx.globalAlpha = 1;
      ctx.drawImage(layer.sBefore, 0, 0);
      // «до» убираем ровно там, где появится «после»: сухие сучья за контуром кроны тоже исчезают
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(mask, m[0], m[1], m[2], m[3]);
      if (level > 0) { ctx.globalAlpha = level; ctx.fillRect(0, 0, c.width, c.height); ctx.globalAlpha = 1; }
      s.globalCompositeOperation = 'copy';
      s.drawImage(mask, m[0], m[1], m[2], m[3]);
      s.globalCompositeOperation = 'source-over';
      if (level > 0) { s.globalAlpha = level; s.fillRect(0, 0, c.width, c.height); s.globalAlpha = 1; }
      s.globalCompositeOperation = 'source-in';
      s.drawImage(layer.sAfter, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(layer.scratch, 0, 0);
    }

    function render(now) {
      if (mode === 'spot') drawSpot(now);
      if (mode === 'edge') drawEdge(now);
      layers.forEach(compose);
    }

    function step(now) {
      raf = 0;
      if (destroyed || !frame) return;
      var dt = last ? Math.min(50, now - last) : 16; // первый кадр после сна тоже двигает кисть
      last = now;
      var follow = 1 - Math.exp(-dt / 70);
      var busy = false;

      if (demo) runDemo(now);

      if (pointer) {
        if (!brush) brush = { x: pointer.x, y: pointer.y, on: 0 };
        var px = brush.x, py = brush.y;
        brush.x += (pointer.x - px) * follow;
        brush.y += (pointer.y - py) * follow;
        brush.on += (1 - brush.on) * follow;
        var moved = Math.hypot(brush.x - px, brush.y - py);
        if (mode === 'spot' && moved > 0.0008) trail.push({ x: brush.x, y: brush.y, t: now });
        if (mode === 'brush') paintLine(px, py, moved);
        busy = busy || moved > 0.0002 || brush.on < 0.99;
      } else if (brush) {
        brush.on *= 1 - follow * 0.35;
        if (brush.on < 0.01) brush = null;
        busy = true;
      }

      if (mode === 'edge') {
        var gap = edge.target - edge.x;
        edge.x += reduced.matches ? gap : gap * (1 - Math.exp(-dt / 160));
        busy = busy || !reduced.matches; // кромка дышит, пока видна
      }

      if (level !== levelTarget) {
        var d = dt / 600;
        level = reduced.matches ? levelTarget : levelTarget > level ? Math.min(1, level + d) : Math.max(0, level - d);
        busy = true;
      }

      render(now);
      busy = busy || trail.length > 0;
      var at = mode === 'edge' ? { x: edge.x, y: 0.5 } : brush;
      if (at) {
        el.style.setProperty('--reveal-x', at.x.toFixed(4));
        el.style.setProperty('--reveal-y', at.y.toFixed(4));
      }
      el.style.setProperty('--reveal-on', Math.max(level, mode === 'edge' ? edge.x : brush ? brush.on : 0).toFixed(3));

      if (busy || demo) wake();
      else last = 0;
    }

    function wake() {
      if (!raf && visible && ready && !destroyed) raf = requestAnimationFrame(step);
    }

    function paintLine(px, py, moved) {
      var count = Math.max(1, Math.ceil(moved / (radius() * 0.2)));
      if (moved < 0.0005 && strokes.length) return;
      for (var i = 1; i <= count; i++) {
        var p = { x: px + (brush.x - px) * i / count, y: py + (brush.y - py) * i / count, k: 1, a: 0.5 };
        strokes.push(p);
        stamp(p);
      }
      if (strokes.length > 4000) strokes.splice(0, 1000);
    }

    /* ---------- показ без указателя ---------- */

    function runDemo(now) {
      if (!demo.t0) demo.t0 = now;
      var t = (now - demo.t0) / demo.ms;
      if (t < 0) return;
      if (t >= 1) { demo = null; pointer = null; return; }
      if (mode === 'edge') {
        edge.target = t < 0.55 ? 0.72 : 0.42;
      } else if (mode === 'brush') {
        pointer = { x: 0.3 + 0.4 * ease(t), y: 0.42 + 0.12 * Math.sin(t * 9) };
      } else {
        pointer = { x: 0.14 + 0.72 * ease(t), y: 0.42 - 0.2 * Math.sin(t * Math.PI * 1.6) };
      }
    }

    function startDemo() {
      if (demoDone || !visible || !ready || reduced.matches) return;
      demoDone = true;
      demo = { ms: mode === 'edge' ? 2400 : 3600, t0: performance.now() + 700 };
      wake();
    }

    /* ---------- указатель ---------- */

    function toImage(event) {
      var rect = el.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) * box.w / rect.width - frame.x) / frame.w,
        y: ((event.clientY - rect.top) * box.h / rect.height - frame.y) / frame.h
      };
    }

    function onMove(event) {
      if (!frame || reduced.matches) return;
      demo = null;
      demoDone = true;
      var p = toImage(event);
      if (mode === 'edge') {
        edge.target = clamp(p.x, 0, 1);
      } else {
        // палец касается сразу в новом месте, без перелёта от прежнего
        if (event.type === 'pointerdown' && event.pointerType !== 'mouse') brush = { x: p.x, y: p.y, on: brush ? brush.on : 0 };
        pointer = p;
      }
      wake();
    }

    function onEnd(event) {
      if (event.type === 'pointerup' && event.pointerType === 'mouse') return;
      if (demo) return;
      pointer = null;
      wake();
    }

    function setAfter(value) {
      levelTarget = value ? 1 : 0;
      demo = null;
      demoDone = true;
      pointer = null;
      if (!value) {
        trail = [];
        strokes = [];
        brush = null;
        maskCtx.clearRect(0, 0, mask.width, mask.height);
        if (mode === 'edge') edge.target = 0;
      }
      if (toggle) toggle.setAttribute('aria-pressed', String(!!value));
      wake();
    }

    function onToggle() { setAfter(levelTarget !== 1); }

    var moveEvents = ['pointerdown', 'pointermove'];
    var endEvents = ['pointerup', 'pointercancel', 'pointerleave'];
    moveEvents.forEach(function (type) { area.addEventListener(type, onMove, { passive: true }); });
    endEvents.forEach(function (type) { area.addEventListener(type, onEnd, { passive: true }); });
    // вертикальный жест остаётся прокруткой страницы, горизонтальный проявляет дерево
    area.style.touchAction = 'pan-y pinch-zoom';
    if (toggle) {
      toggle.setAttribute('aria-pressed', 'false');
      toggle.addEventListener('click', onToggle);
    }

    var resizer = new ResizeObserver(layout);
    var watcher = new IntersectionObserver(function (entries) {
      visible = entries[entries.length - 1].isIntersecting;
      last = 0;
      if (visible) { startDemo(); wake(); }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    });

    Promise.all(layers.map(function (layer) {
      return Promise.all([load(layer.before), load(layer.after)]).then(function (pair) {
        layer.imgBefore = pair[0];
        layer.imgAfter = pair[1];
      });
    })).then(function () {
      if (destroyed) return;
      ready = true;
      resizer.observe(el);
      watcher.observe(el);
      layout();
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          var img = el.querySelector('img');
          if (img && !destroyed) img.style.opacity = '0';
        });
      });
      startDemo();
    }).catch(function (error) { console.error(error); }); // остаётся запасной <img>

    return {
      setAfter: setAfter,
      destroy: function () {
        destroyed = true;
        cancelAnimationFrame(raf);
        resizer.disconnect();
        watcher.disconnect();
        moveEvents.forEach(function (type) { area.removeEventListener(type, onMove); });
        endEvents.forEach(function (type) { area.removeEventListener(type, onEnd); });
        area.style.touchAction = '';
        if (toggle) toggle.removeEventListener('click', onToggle);
        layers.forEach(function (layer) { layer.canvas.remove(); });
        var img = el.querySelector('img');
        if (img) img.style.opacity = '';
      }
    };
  }

  window.Reveal = { mount: mount };
})();

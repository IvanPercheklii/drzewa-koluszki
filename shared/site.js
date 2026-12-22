(function () {
  'use strict';

  // Факты фирмы. Меняются только здесь.
  var SITE = {
    name: '[Nazwa firmy]',
    phone: '+48 000 000 000'
  };

  var ICON_PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h3.6l1.9 5-2.4 1.6a13 13 0 0 0 6.3 6.3l1.6-2.4 5 1.9V19a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 3 5.2 2 2 0 0 1 5 3Z"/></svg>';
  var ICON_PHOTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h3.5L9 4.5h6L16.5 7H20a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 7Z"/><circle cx="12" cy="12.7" r="3.6"/></svg>';
  var VARIANTS = ['a', 'b', 'c'];
  var SECTIONS = ['uslugi', 'realizacje', 'kontakt'];

  var phoneText = SITE.phone.replace(/ /g, '\u00a0');
  // пока вместо номера нули, звонить некуда: ссылка ведёт к разделу контакта
  SITE.phoneIsStub = /^(48)?0+$/.test(SITE.phone.replace(/\D/g, ''));
  var callHref = SITE.phoneIsStub ? '#kontakt' : 'tel:' + SITE.phone.replace(/[^\d+]/g, '');

  function each(selector, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), fn);
  }

  function fillFacts() {
    each('[data-name]', function (el) {
      el.textContent = SITE.name;
      if (SITE.name.charAt(0) === '[') el.classList.add('stub');
    });
    each('[data-phone]', function (el) {
      el.textContent = phoneText;
      if (SITE.phoneIsStub) el.classList.add('stub');
    });
    each('a[data-call]', function (el) {
      el.setAttribute('href', callHref);
      if (el.classList.contains('btn-call')) {
        el.innerHTML = ICON_PHONE + '<span class="btn-call__text"><span>Zadzwoń</span> <span class="btn-call__phone' + (SITE.phoneIsStub ? ' stub' : '') + '">' + phoneText + '</span></span>';
      }
    });
    each('.stub-photo', function (el) {
      el.innerHTML = ICON_PHOTO + '<span>Tu będzie zdjęcie realizacji</span>';
    });
  }

  // [data-fit]: последний вложенный элемент (номер) занимает всю ширину блока
  function fitNumbers() {
    each('[data-fit]', function (el) {
      el.style.fontSize = '';
      var size = parseFloat(getComputedStyle(el).fontSize);
      var width = el.lastElementChild.getBoundingClientRect().width;
      el.style.fontSize = (size * 0.99 * el.clientWidth / width).toFixed(1) + 'px';
    });
  }

  function bindFit() {
    fitNumbers();
    window.addEventListener('resize', fitNumbers);
    // с загрузкой шрифта ширина меняется ещё раз
    each('[data-fit]', function (el) {
      var css = getComputedStyle(el);
      document.fonts.load(css.fontWeight + ' 100px ' + css.fontFamily, SITE.phone).then(fitNumbers);
    });
  }

  // Последний раздел, верх которого уже прошёл середину экрана
  function currentSection() {
    var current = '';
    SECTIONS.map(function (id) { return document.getElementById(id); })
      .filter(Boolean)
      .sort(function (a, b) { return a.getBoundingClientRect().top - b.getBoundingClientRect().top; })
      .forEach(function (el) {
        if (el.getBoundingClientRect().top < window.innerHeight / 2) current = '#' + el.id;
      });
    return current;
  }

  function drawSwitcher() {
    if (!document.body) return;
    var active = (/([abc])\.html$/.exec(location.pathname) || [])[1];
    var nav = document.createElement('nav');
    nav.className = 'switcher';
    nav.setAttribute('aria-label', 'Wersja projektu');
    VARIANTS.forEach(function (variant, i) {
      var link = document.createElement('a');
      link.href = variant + '.html';
      link.textContent = variant.toUpperCase();
      link.title = 'Wersja ' + variant.toUpperCase() + ' (klawisz ' + (i + 1) + ')';
      link.setAttribute('aria-label', 'Wersja ' + variant.toUpperCase());
      if (variant === active) link.setAttribute('aria-current', 'page');
      ['pointerdown', 'focus', 'click'].forEach(function (type) {
        link.addEventListener(type, function () { link.href = variant + '.html' + currentSection(); });
      });
      nav.appendChild(link);
    });
    document.body.appendChild(nav);

    document.addEventListener('keydown', function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest && event.target.closest('input, textarea, select, [contenteditable]')) return;
      var variant = VARIANTS[Number(event.key) - 1];
      if (variant && variant !== active) location.href = variant + '.html' + currentSection();
    });
  }

  // 'ok' | 'empty' | 'invalid': девять цифр, код Польши необязателен
  function checkPhone(value) {
    var text = String(value).trim();
    if (!text) return 'empty';
    if (!/^[+\d\s().-]+$/.test(text)) return 'invalid';
    var digits = text.replace(/\D/g, '').replace(/^(00)?48(?=\d{9}$)/, '');
    return /^[1-9]\d{8}$/.test(digits) ? 'ok' : 'invalid';
  }

  // form[data-callback] > input[type=tel] + [data-form-message]
  function bindForm(form) {
    var input = form.querySelector('input[type="tel"]');
    var message = form.querySelector('[data-form-message]');
    var ERRORS = {
      empty: 'Wpisz numer telefonu, żebyśmy mogli oddzwonić.',
      invalid: 'Sprawdź numer. Powinien mieć 9 cyfr, na przykład 600\u00a0700\u00a0800.'
    };
    form.noValidate = true;
    message.setAttribute('role', 'status');
    if (!message.id) message.id = 'callback-message';
    input.setAttribute('aria-describedby', message.id);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var result = checkPhone(input.value);
      message.dataset.state = result === 'ok' ? 'info' : 'error';
      if (result === 'ok') {
        input.removeAttribute('aria-invalid');
        message.textContent = 'Formularz nie jest jeszcze podłączony i numer nie został wysłany. Prosimy o telefon: ';
        var link = document.createElement('a');
        link.href = callHref;
        link.textContent = phoneText;
        if (SITE.phoneIsStub) link.classList.add('stub');
        message.appendChild(link);
      } else {
        input.setAttribute('aria-invalid', 'true');
        message.textContent = ERRORS[result];
        input.focus();
      }
    });
    input.addEventListener('input', function () {
      if (message.dataset.state !== 'error') return;
      input.removeAttribute('aria-invalid');
      message.textContent = '';
    });
  }

  function init() {
    fillFacts();
    bindFit();
    drawSwitcher();
    each('form[data-callback]', bindForm);
  }

  SITE.checkPhone = checkPhone;
  window.SITE = SITE;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

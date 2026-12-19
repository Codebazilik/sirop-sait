/* ============================================================
   Sirop Coffeehouse — интерактив сайта
   Меню и предзаказ, бонусная карта, бронирование, отзывы,
   лайтбокс, мобильное меню. Все данные — в localStorage.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Утилиты ---------- */
  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

  const KEYS = {
    cart: 'sirop_cart_v1',
    card: 'sirop_card_v1',
    bookings: 'sirop_bookings_v1',
    orders: 'sirop_orders_v1',
    feedback: 'sirop_feedback_v1'
  };

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch (e) {}
    }
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rub = (n) => Math.round(n).toLocaleString('ru-RU') + ' \u20BD';
  const pad2 = (n) => String(n).padStart(2, '0');

  function plural(n, one, few, many) {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }

  /* Московское время (Новомосковск, UTC+3) независимо от часового пояса гостя */
  function mskNow() {
    const n = new Date();
    return new Date(n.getTime() + (n.getTimezoneOffset() + 180) * 60000);
  }
  function isoDate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function formatDateHuman(iso) {
    const d = new Date(iso + 'T12:00:00');
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' });
  }
  function formatDateShort(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  }
  function waLink(text) {
    return 'https://wa.me/79531830281?text=' + encodeURIComponent(text);
  }

  /* Маска телефона */
  function formatPhone(value) {
    let d = String(value).replace(/\D/g, '');
    if (!d) return '';
    if (d[0] === '8') d = '7' + d.slice(1);
    if (d[0] !== '7') d = '7' + d;
    d = d.slice(0, 11);
    let out = '+7';
    if (d.length > 1) out += ' (' + d.slice(1, 4);
    if (d.length >= 5) out += ') ' + d.slice(4, 7);
    if (d.length >= 8) out += '-' + d.slice(7, 9);
    if (d.length >= 10) out += '-' + d.slice(9, 11);
    return out;
  }
  function attachPhoneMask(input) {
    input.addEventListener('input', () => {
      const digits = input.value.replace(/\D/g, '');
      if (!digits) { input.value = ''; return; }
      input.value = formatPhone(input.value);
    });
    input.addEventListener('focus', () => {
      if (!input.value) input.value = '+7 (';
    });
    input.addEventListener('blur', () => {
      if (input.value.replace(/\D/g, '').length <= 1) input.value = '';
    });
  }
  const phoneValid = (v) => v.replace(/\D/g, '').length === 11;

  /* Ошибки полей */
  function markInvalid(input, message) {
    const field = input.closest('.field');
    if (!field) return;
    field.classList.add('has-error');
    const err = field.querySelector('.field__error');
    if (err) err.textContent = message;
  }
  function markValid(input) {
    const field = input.closest('.field');
    if (field) field.classList.remove('has-error');
  }
  function setConsentError(checkbox, errEl, show, message) {
    if (!errEl) return;
    errEl.textContent = show ? message : '';
    errEl.classList.toggle('is-visible', show);
    const wrap = checkbox.closest('.check');
    if (wrap) wrap.classList.toggle('is-error', show);
  }

  /* Тост */
  let toastTimer = null;
  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg><span>' + esc(message) + '</span>';
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
  }

  /* Блокировка прокрутки при открытых оверлеях */
  function syncBodyScroll() {
    const open = $('#mobileMenu').classList.contains('is-open') ||
      $('#cartDrawer').classList.contains('is-open') ||
      $('#lightbox').classList.contains('is-open');
    document.body.classList.toggle('no-scroll', open);
  }

  /* ============================================================
     МЕНЮ
     ============================================================ */
  const CATEGORIES = [
    { id: 'hits', title: 'Хиты' },
    { id: 'coffee', title: 'Кофе' },
    { id: 'author', title: 'Авторский кофе' },
    { id: 'cold', title: 'Холодные' },
    { id: 'nocoffee', title: 'Не кофе' },
    { id: 'tea', title: 'Чай' },
    { id: 'lemonades', title: 'Лимонады' },
    { id: 'smoothie', title: 'Смузи' },
    { id: 'breakfast', title: 'Завтраки' },
    { id: 'sandwiches', title: 'Сэндвичи' },
    { id: 'desserts', title: 'Десерты' },
    { id: 'water', title: 'Вода' }
  ];
  const CAT_TITLES = {};
  CATEGORIES.forEach((c) => { CAT_TITLES[c.id] = c.title; });

  const ITEMS = [
    /* --- Кофе --- */
    { id: 'espresso', cat: 'coffee', name: 'Эспрессо / Доппио', variants: [{ label: 'Эспрессо · 30 мл', price: 139 }, { label: 'Доппио · 60 мл', price: 169 }] },
    { id: 'americano', cat: 'coffee', name: 'Американо', variants: [{ label: '300 мл', price: 199 }] },
    { id: 'flat', cat: 'coffee', name: 'Флэт / сливочный', popular: true, variants: [{ label: 'Флэт · 200 мл', price: 239 }, { label: 'Сливочный · 200 мл', price: 299 }] },
    { id: 'cappuccino', cat: 'coffee', name: 'Капучино', popular: true, img: 'images/cappuccino-wheat.jpg', variants: [{ label: '300 мл', price: 239 }, { label: '400 мл', price: 259 }] },
    { id: 'latte', cat: 'coffee', name: 'Латте', variants: [{ label: '300 мл', price: 269 }, { label: '400 мл', price: 299 }] },
    { id: 'raf', cat: 'coffee', name: 'Раф', variants: [{ label: '300 мл', price: 289 }, { label: '400 мл', price: 329 }] },
    { id: 'glace', cat: 'coffee', name: 'Гляссе', note: 'с мороженым', variants: [{ label: '300 мл', price: 289 }, { label: '400 мл', price: 329 }] },
    { id: 'mokkachino', cat: 'coffee', name: 'Моккачино', tags: ['new'], variants: [{ label: '300 мл', price: 329 }] },
    { id: 'filter', cat: 'coffee', name: 'Привычный фильтр', variants: [{ label: '300 мл', price: 189 }] },
    { id: 'syrup', cat: 'coffee', name: 'Сироп', variants: [{ label: '30 мл', price: 59 }] },
    { id: 'alt-milk', cat: 'coffee', name: 'Альтернативное молоко', variants: [{ label: '100 мл', price: 99 }] },

    /* --- Авторский кофе --- */
    { id: 'capp-pear', cat: 'author', name: 'Капучино Пряная груша', variants: [{ label: '400 мл', price: 339 }] },
    { id: 'raf-cheese', cat: 'author', name: 'Раф Чиз', variants: [{ label: '400 мл', price: 399 }] },
    { id: 'raf-banana', cat: 'author', name: 'Раф банановое суфле', popular: true, variants: [{ label: '400 мл', price: 399 }] },
    { id: 'raf-citrus', cat: 'author', name: 'Раф цитрусовый', variants: [{ label: '400 мл', price: 339 }] },
    { id: 'raf-halva', cat: 'author', name: 'Раф с халвой', popular: true, variants: [{ label: '400 мл', price: 339 }] },
    { id: 'raf-peanut', cat: 'author', name: 'Раф с арахисовой пастой', variants: [{ label: '400 мл', price: 339 }] },
    { id: 'raf-lavender', cat: 'author', name: 'Раф лавандовый', popular: true, variants: [{ label: '400 мл', price: 399 }] },
    { id: 'raf-peach', cat: 'author', name: 'Раф персиковый кранч', tags: ['new'], variants: [{ label: '400 мл', price: 399 }] },
    { id: 'latte-raffaello', cat: 'author', name: 'Латте Raffaello', variants: [{ label: '400 мл', price: 399 }] },
    { id: 'capp-mexico', cat: 'author', name: 'Капучино по-мексикански', tags: ['spicy'], variants: [{ label: '300 мл', price: 289 }, { label: '400 мл', price: 339 }] },
    { id: 'spicy-coffee', cat: 'author', name: 'Пряный кофе', tags: ['spicy'], variants: [{ label: '300 мл', price: 319 }, { label: '400 мл', price: 339 }] },
    { id: 'raspberry-mascarpone', cat: 'author', name: 'Малина-Маскарпоне', tags: ['new'], variants: [{ label: '300 мл', price: 399 }] },
    { id: 'cacao-mushroom', cat: 'author', name: 'Какао с белыми грибами', tags: ['new'], variants: [{ label: '300 мл', price: 319 }] },
    { id: 'raf-pistachio', cat: 'author', name: 'Раф фисташковый пломбир', tags: ['new'], variants: [{ label: '300 мл', price: 399 }] },
    { id: 'filter-cherry', cat: 'author', name: 'Фильтр-кофе Терпкая вишня', tags: ['new'], variants: [{ label: '300 мл', price: 289 }] },

    /* --- Холодные напитки --- */
    { id: 'ice-latte', cat: 'cold', name: 'Айс Латте', popular: true, variants: [{ label: '500 мл', price: 349 }] },
    { id: 'ice-matcha', cat: 'cold', name: 'Айс Матча', variants: [{ label: '500 мл', price: 349 }] },
    { id: 'espresso-tonic', cat: 'cold', name: 'Эспрессо Тоник', variants: [{ label: '500 мл', price: 349 }] },
    { id: 'bumble-fig', cat: 'cold', name: 'Бамбл — Фейхоа', variants: [{ label: '500 мл', price: 349 }] },

    /* --- Не кофе --- */
    { id: 'chicory', cat: 'nocoffee', name: 'Цикорий', variants: [{ label: '300 мл', price: 169 }] },
    { id: 'cacao', cat: 'nocoffee', name: 'Какао', variants: [{ label: '300 мл', price: 249 }, { label: '400 мл', price: 279 }] },
    { id: 'hot-chocolate', cat: 'nocoffee', name: 'Горячий шоколад', variants: [{ label: '160 мл', price: 259 }] },
    { id: 'matcha-latte', cat: 'nocoffee', name: 'Матча латте', variants: [{ label: '300 мл', price: 299 }] },

    /* --- Чай листовой --- */
    { id: 'black-tea', cat: 'tea', name: 'Чёрный чай в ассортименте', variants: [{ label: '500 мл', price: 259 }, { label: '850 мл', price: 349 }] },
    { id: 'green-tea', cat: 'tea', name: 'Зелёный чай в ассортименте', variants: [{ label: '500 мл', price: 259 }, { label: '850 мл', price: 349 }] },
    { id: 'rooibos', cat: 'tea', name: 'Ройбуш', variants: [{ label: '500 мл', price: 279 }, { label: '850 мл', price: 359 }] },

    /* --- Авторский чай --- */
    { id: 'tea-blackberry', cat: 'tea', name: 'Черничный мохито', tags: ['new'], variants: [{ label: '500 мл', price: 389 }, { label: '850 мл', price: 499 }] },
    { id: 'tea-autumn', cat: 'tea', name: 'Осенний букет', tags: ['new'], variants: [{ label: '500 мл', price: 389 }, { label: '850 мл', price: 499 }] },
    { id: 'tea-seaberry', cat: 'tea', name: 'Облепиха Апельсин', tags: ['new'], variants: [{ label: '500 мл', price: 389 }, { label: '850 мл', price: 499 }] },
    { id: 'tea-pear', cat: 'tea', name: 'Груша Розмарин', variants: [{ label: '500 мл', price: 389 }, { label: '850 мл', price: 499 }] },
    { id: 'tea-cherry', cat: 'tea', name: 'Вишня Лемонграсс', tags: ['new'], variants: [{ label: '500 мл', price: 389 }, { label: '850 мл', price: 499 }] },
    { id: 'tea-strawberry', cat: 'tea', name: 'Клубника Барбарис', tags: ['new'], variants: [{ label: '500 мл', price: 389 }, { label: '850 мл', price: 499 }] },
    { id: 'tea-raspberry', cat: 'tea', name: 'Малина Эвкалипт', tags: ['new'], variants: [{ label: '500 мл', price: 389 }, { label: '850 мл', price: 499 }] },

    /* --- Лимонады TopGear --- */
    { id: 'lem-ferrari', cat: 'lemonades', name: 'Феррари', img: 'images/lemonade-ferrari.jpg', note: 'клубника · грейпфрут', variants: [{ label: '500 мл', price: 329 }] },
    { id: 'lem-lambo', cat: 'lemonades', name: 'Ламборджини', img: 'images/lemonade-lamborghini.jpg', note: 'тропический мохито', variants: [{ label: '500 мл', price: 329 }] },
    { id: 'lem-bentley', cat: 'lemonades', name: 'Бентли', img: 'images/lemonade-bentley.jpg', note: 'манго · маракуйя', variants: [{ label: '500 мл', price: 329 }] },
    { id: 'lem-corvette', cat: 'lemonades', name: 'Корвет', img: 'images/lemonade-corvette.jpg', note: 'груша · сладкий миндаль', variants: [{ label: '500 мл', price: 329 }] },
    { id: 'lem-bugatti', cat: 'lemonades', name: 'Бугатти', img: 'images/lemonade-bugatti.jpg', note: 'фруктовый чупа-чупс', variants: [{ label: '500 мл', price: 329 }] },
    { id: 'lem-aston', cat: 'lemonades', name: 'Астон Мартин', note: 'ананас · манго', variants: [{ label: '500 мл', price: 329 }] },
    { id: 'lem-porsche', cat: 'lemonades', name: 'Порше', img: 'images/lemonade-porsche.jpg', note: 'флауэр · пауэр', variants: [{ label: '500 мл', price: 329 }] },

    /* --- Смузи и милкшейки --- */
    { id: 'smoothie-strawberry', cat: 'smoothie', name: 'Клубника Мята Банан', variants: [{ label: '500 мл', price: 419 }] },
    { id: 'smoothie-raspberry', cat: 'smoothie', name: 'Малина Базилик', popular: true, variants: [{ label: '500 мл', price: 419 }] },
    { id: 'smoothie-currant', cat: 'smoothie', name: 'Черносмородиновое печенье', variants: [{ label: '500 мл', price: 419 }] },
    { id: 'smoothie-pina', cat: 'smoothie', name: 'Пина Колада', variants: [{ label: '500 мл', price: 419 }] },
    { id: 'milkshake', cat: 'smoothie', name: 'Милкшейк', tags: ['new'], variants: [{ label: '500 мл', price: 299 }] },

    /* --- Завтраки --- */
    { id: 'eggs', cat: 'breakfast', name: 'Яичница из 3-х яиц с зеленью', img: 'images/eggs.jpg', variants: [{ label: '250 г', price: 349 }] },
    { id: 'omelette', cat: 'breakfast', name: 'Омлет на пару с томатами и зеленью', img: 'images/omelette.jpg', variants: [{ label: '200 г', price: 349 }] },
    { id: 'granola', cat: 'breakfast', name: 'Йогурт с гранолой и ягодами', img: 'images/granola.jpg', variants: [{ label: '220 г', price: 289 }] },
    { id: 'open-syrnik', cat: 'breakfast', name: 'Открытый сырник с ягодами / с бананом', img: 'images/open-syrnik.jpg', variants: [{ label: '265 г', price: 449 }] },
    { id: 'syrniki', cat: 'breakfast', name: 'Сырники с джемом / сметаной / сгущёнкой', popular: true, img: 'images/syrniki.jpg', variants: [{ label: '2 шт', price: 289 }, { label: '3 шт', price: 339 }] },
    { id: 'toast-nutella', cat: 'breakfast', name: 'Тост Nutella и орехи', variants: [{ label: '2 шт', price: 229 }] },
    { id: 'toast-peanut', cat: 'breakfast', name: 'Тост Арахисовая паста и банан', variants: [{ label: '2 шт', price: 229 }] },

    /* --- Сэндвичи --- */
    { id: 'sandwich-caesar', cat: 'sandwiches', name: 'Цезарь', popular: true, variants: [{ label: '2 шт', price: 299 }] },
    { id: 'sandwich-ham', cat: 'sandwiches', name: 'С ветчиной и сыром', variants: [{ label: '2 шт', price: 299 }] },
    { id: 'sandwich-tuna', cat: 'sandwiches', name: 'С тунцом', popular: true, variants: [{ label: '2 шт', price: 339 }] },

    /* --- Десерты --- */
    { id: 'cake-chocolate', cat: 'desserts', name: 'Торт Тройной шоколад', img: 'images/cake-chocolate.jpg', variants: [{ label: '140 г', price: 299 }] },
    { id: 'tiramisu', cat: 'desserts', name: 'Тирамису', variants: [{ label: '115 г', price: 289 }] },
    { id: 'brownie', cat: 'desserts', name: 'Брауни с мороженым', img: 'images/brownie.jpg', variants: [{ label: '130 г', price: 289 }] },
    { id: 'biscuit', cat: 'desserts', name: 'Бисквитный с фисташкой', popular: true, variants: [{ label: '130 г', price: 299 }] },
    { id: 'ricotta', cat: 'desserts', name: 'Рикотта грушевая / фисташковая', variants: [{ label: '100 г', price: 289 }] },
    { id: 'profiteroles', cat: 'desserts', name: 'Профитроли', tags: ['new'], variants: [{ label: '140 г', price: 319 }] },
    { id: 'cheesecake-mango', cat: 'desserts', name: 'Чизкейк Манго маракуйя', tags: ['new'], variants: [{ label: '150 г', price: 289 }] },
    { id: 'cheesecake-ny', cat: 'desserts', name: 'Чизкейк Нью-Йорк', img: 'images/cheesecake-ny.jpg', variants: [{ label: '130 г', price: 319 }] },
    { id: 'cheesecake-caramel', cat: 'desserts', name: 'Чизкейк Карамельный с арахисом', variants: [{ label: '130 г', price: 289 }] },
    { id: 'cheesecake-pistachio', cat: 'desserts', name: 'Чизкейк Фисташковый', tags: ['new'], variants: [{ label: '150 г', price: 299 }] },
    { id: 'cheesecake-berry', cat: 'desserts', name: 'Чизкейк Черничный / малиновый', tags: ['new'], img: 'images/cheesecake-berry.jpg', variants: [{ label: '150 г', price: 289 }] },
    { id: 'cheesecake-lemon', cat: 'desserts', name: 'Чизкейк Лимонный', img: 'images/cheesecake-lemon.jpg', variants: [{ label: '150 г', price: 289 }] },
    { id: 'strudel', cat: 'desserts', name: 'Штрудель с мороженым', popular: true, variants: [{ label: '170 г', price: 289 }] },

    /* --- Вода --- */
    { id: 'aqua', cat: 'water', name: 'Аква минерале / Бон аква', variants: [{ label: '500 мл', price: 119 }] },
    { id: 'juice-rich', cat: 'water', name: 'Сок Rich', variants: [{ label: '200 мл', price: 189 }] },
    { id: 'cola', cat: 'water', name: 'Coca-Cola', variants: [{ label: '330 мл', price: 199 }] }
  ];

  const menuState = { cat: 'hits', query: '' };
  const menuGrid = $('#menuGrid');
  const menuTabs = $('#menuTabs');
  const menuCount = $('#menuCount');
  const menuEmpty = $('#menuEmpty');
  const menuSearch = $('#menuSearch');

  const normalize = (s) => String(s).toLowerCase().replace(/ё/g, 'е');

  function itemsFor(catId) {
    return catId === 'hits' ? ITEMS.filter((i) => i.popular) : ITEMS.filter((i) => i.cat === catId);
  }

  function renderTabs() {
    menuTabs.innerHTML = CATEGORIES.map((c) => {
      const active = c.id === menuState.cat;
      return '<button class="tab' + (active ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + active + '" data-cat="' + c.id + '">' +
        esc(c.title) + '<span class="tab__count">' + itemsFor(c.id).length + '</span></button>';
    }).join('');
  }

  function renderMenu() {
    const q = normalize(menuState.query.trim());
    let list;
    if (q) {
      list = ITEMS.filter((i) => normalize(i.name + ' ' + (i.note || '') + ' ' + CAT_TITLES[i.cat]).includes(q));
    } else {
      list = itemsFor(menuState.cat);
    }
    const showCat = !!q || menuState.cat === 'hits';

    if (!list.length) {
      menuGrid.innerHTML = '';
      menuGrid.hidden = true;
      menuEmpty.hidden = false;
    } else {
      menuEmpty.hidden = true;
      menuGrid.hidden = false;
      menuGrid.innerHTML = list.map((item) => menuCard(item, showCat)).join('');
    }

    const n = list.length;
    if (q) {
      menuCount.textContent = 'По запросу «' + menuState.query.trim() + '» найдено ' + n + ' ' + plural(n, 'позиция', 'позиции', 'позиций');
    } else {
      const title = menuState.cat === 'hits' ? 'Хиты гостей' : '«' + CAT_TITLES[menuState.cat] + '»';
      menuCount.textContent = title + ' · ' + n + ' ' + plural(n, 'позиция', 'позиции', 'позиций');
    }
  }

  function menuCard(item, showCat) {
    const tags = [];
    if (showCat) tags.push('<span class="tag tag--cat">' + esc(CAT_TITLES[item.cat]) + '</span>');
    if (item.popular) tags.push('<span class="tag tag--hit"><svg class="ic" aria-hidden="true"><use href="#i-heart"/></svg>Выбор гостей</span>');
    if ((item.tags || []).indexOf('new') !== -1) tags.push('<span class="tag tag--new">Новинка</span>');
    if ((item.tags || []).indexOf('spicy') !== -1) tags.push('<span class="tag tag--spicy">Пикантный</span>');

    const variants = item.variants.map((v, idx) => {
      const key = item.id + '__' + idx;
      return '<div class="variant">' +
        '<span class="variant__label">' + esc(v.label) + '</span>' +
        '<span class="variant__right">' +
          '<span class="variant__price">' + rub(v.price) + '</span>' +
          '<button class="variant__add" type="button" data-add="' + key + '" aria-label="Добавить: ' + esc(item.name) + ', ' + esc(v.label) + '">' +
            '<svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg>' +
          '</button>' +
        '</span>' +
      '</div>';
    }).join('');

    const DECOR_ICONS = { coffee: 'i-cup', author: 'i-sparkle', cold: 'i-sun', nocoffee: 'i-cup', tea: 'i-leaf', lemonades: 'i-sparkle', smoothie: 'i-cup', breakfast: 'i-sun', sandwiches: 'i-sun', desserts: 'i-heart', water: 'i-cup' };
    const media = item.img
      ? '<div class="menu-card__media"><img src="' + item.img + '" alt="' + esc(item.name) + '" loading="lazy" decoding="async"></div>'
      : '<div class="menu-card__media menu-card__media--decor" aria-hidden="true">' +
          '<span class="menu-card__decor-icon"><svg class="ic"><use href="#' + (DECOR_ICONS[item.cat] || 'i-cup') + '"/></svg></span>' +
          '<span class="menu-card__decor-text">Sirop coffeehouse</span>' +
        '</div>';

    return '<article class="menu-card">' +
      media +
      (tags.length ? '<div class="menu-card__tags">' + tags.join('') + '</div>' : '') +
      '<h3 class="menu-card__name">' + esc(item.name) + '</h3>' +
      (item.note ? '<p class="menu-card__note">' + esc(item.note) + '</p>' : '') +
      '<div class="menu-card__variants">' + variants + '</div>' +
      '</article>';
  }

  function setCategory(catId, scrollToMenu) {
    if (!CATEGORIES.some((c) => c.id === catId)) return;
    menuState.cat = catId;
    menuState.query = '';
    menuSearch.value = '';
    renderTabs();
    renderMenu();
    if (scrollToMenu) {
      const target = $('#menu');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  menuTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-cat]');
    if (!tab) return;
    menuState.cat = tab.dataset.cat;
    menuState.query = '';
    menuSearch.value = '';
    renderTabs();
    renderMenu();
  });

  menuGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    addToCart(btn.dataset.add);
    btn.classList.add('is-added');
    window.setTimeout(() => btn.classList.remove('is-added'), 700);
  });

  let searchTimer = null;
  menuSearch.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      menuState.query = menuSearch.value;
      renderMenu();
    }, 120);
  });
  menuSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuSearch.value) {
      menuSearch.value = '';
      menuState.query = '';
      renderMenu();
    }
  });
  $('#menuReset').addEventListener('click', () => {
    menuState.query = '';
    menuSearch.value = '';
    renderMenu();
    menuSearch.focus();
  });

  document.addEventListener('click', (e) => {
    const goto = e.target.closest('[data-goto-cat]');
    if (!goto) return;
    setCategory(goto.dataset.gotoCat, true);
  });

  /* ============================================================
     КОРЗИНА / ПРЕДЗАКАЗ
     ============================================================ */
  let cart = store.get(KEYS.cart, []);
  if (!Array.isArray(cart)) cart = [];
  cart = cart.filter((c) => c && typeof c.key === 'string' && typeof c.price === 'number' && c.qty > 0);

  const cartDrawer = $('#cartDrawer');
  const cartOverlay = $('#cartOverlay');
  const cartBtn = $('#cartBtn');
  const cartCountEl = $('#cartCount');
  const cartItemsEl = $('#cartItems');
  const cartEmptyEl = $('#cartEmpty');
  const cartContentEl = $('#cartContent');
  const cartSuccessEl = $('#cartSuccess');
  const cartSubtotalEl = $('#cartSubtotal');
  const cartBonusRow = $('#cartBonusRow');
  const cartBonusEl = $('#cartBonus');
  const checkoutForm = $('#checkoutForm');

  const cartTotal = () => cart.reduce((sum, c) => sum + c.price * c.qty, 0);
  const cartCount = () => cart.reduce((sum, c) => sum + c.qty, 0);
  const saveCart = () => store.set(KEYS.cart, cart);

  function updateCartBadge() {
    const n = cartCount();
    cartCountEl.textContent = String(n);
    cartCountEl.hidden = n === 0;
    cartBtn.setAttribute('aria-label', n > 0 ? 'Открыть предзаказ, позиций: ' + n : 'Открыть предзаказ');
  }

  function findVariant(key) {
    const parts = key.split('__');
    const item = ITEMS.find((i) => i.id === parts[0]);
    const v = item ? item.variants[Number(parts[1])] : null;
    return item && v ? { item: item, v: v, idx: Number(parts[1]) } : null;
  }

  function addToCart(key) {
    const found = findVariant(key);
    if (!found) return;
    const existing = cart.find((c) => c.key === key);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({
        key: key,
        itemId: found.item.id,
        cat: found.item.cat,
        name: found.item.name,
        variant: found.v.label,
        price: found.v.price,
        qty: 1,
        img: found.item.img || ''
      });
    }
    saveCart();
    updateCartBadge();
    renderCart();
    cartBtn.classList.remove('is-pulse');
    void cartBtn.offsetWidth;
    cartBtn.classList.add('is-pulse');
    showToast('«' + found.item.name + '» · ' + found.v.label + ' — в предзаказе');
  }

  function renderCart() {
    const empty = cart.length === 0;
    cartEmptyEl.hidden = !empty;
    cartContentEl.hidden = empty;
    cartSuccessEl.hidden = true;
    if (empty) {
      cartItemsEl.innerHTML = '';
      return;
    }

    cartItemsEl.innerHTML = cart.map((c) =>
      '<li class="cart-item">' +
        (c.img ? '<img class="cart-item__img" src="' + esc(c.img) + '" alt="" loading="lazy">' : '') +
        '<div class="cart-item__info">' +
          '<div class="cart-item__name">' + esc(c.name) + '</div>' +
          '<div class="cart-item__meta">' + esc(c.variant) + '</div>' +
          '<div class="cart-item__row">' +
            '<div class="qty">' +
              '<button type="button" data-cart-dec="' + esc(c.key) + '" aria-label="Уменьшить количество"><svg class="ic" aria-hidden="true"><use href="#i-minus"/></svg></button>' +
              '<span>' + c.qty + '</span>' +
              '<button type="button" data-cart-inc="' + esc(c.key) + '" aria-label="Увеличить количество"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg></button>' +
            '</div>' +
            '<span class="cart-item__price">' + rub(c.price * c.qty) + '</span>' +
          '</div>' +
        '</div>' +
        '<button class="cart-item__remove" type="button" data-cart-remove="' + esc(c.key) + '" aria-label="Удалить: ' + esc(c.name) + '"><svg class="ic" aria-hidden="true"><use href="#i-trash"/></svg></button>' +
      '</li>'
    ).join('');

    const total = cartTotal();
    cartSubtotalEl.textContent = rub(total);

    if (card && total > 0) {
      const bonus = Math.floor(total * 0.10);
      cartBonusRow.hidden = bonus <= 0;
      cartBonusEl.textContent = '+' + bonus + ' \u20BD';
    } else {
      cartBonusRow.hidden = true;
    }
  }

  cartItemsEl.addEventListener('click', (e) => {
    const inc = e.target.closest('[data-cart-inc]');
    const dec = e.target.closest('[data-cart-dec]');
    const rem = e.target.closest('[data-cart-remove]');
    if (inc) {
      const item = cart.find((c) => c.key === inc.dataset.cartInc);
      if (item) item.qty += 1;
    } else if (dec) {
      const item = cart.find((c) => c.key === dec.dataset.cartDec);
      if (item) {
        item.qty -= 1;
        if (item.qty <= 0) cart = cart.filter((c) => c.key !== item.key);
      }
    } else if (rem) {
      cart = cart.filter((c) => c.key !== rem.dataset.cartRemove);
    } else {
      return;
    }
    saveCart();
    updateCartBadge();
    renderCart();
  });

  function openCart() {
    renderCart();
    cartDrawer.classList.add('is-open');
    cartOverlay.classList.add('is-open');
    cartDrawer.setAttribute('aria-hidden', 'false');
    syncBodyScroll();
  }
  function closeCart() {
    cartDrawer.classList.remove('is-open');
    cartOverlay.classList.remove('is-open');
    cartDrawer.setAttribute('aria-hidden', 'true');
    syncBodyScroll();
    if (cart.length === 0) {
      cartSuccessEl.hidden = true;
      cartContentEl.hidden = true;
      cartEmptyEl.hidden = false;
    }
  }

  cartBtn.addEventListener('click', openCart);
  $('#cartClose').addEventListener('click', closeCart);
  cartOverlay.addEventListener('click', closeCart);
  $('#cartToMenu').addEventListener('click', () => {
    closeCart();
    const target = $('#menu');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const coMethod = $('#coMethod');
  const coTime = $('#coTime');
  const coTimeExact = $('#coTimeExact');
  const coAddress = $('#coAddress');
  const coName = $('#coName');
  const coPhone = $('#coPhone');
  const coComment = $('#coComment');
  const coConsent = $('#coConsent');
  const coConsentError = $('#coConsentError');

  coMethod.addEventListener('change', () => {
    const isDelivery = coMethod.value.indexOf('Доставка') !== -1;
    $('#coAddressField').hidden = !isDelivery;
    if (!isDelivery) markValid(coAddress);
  });
  coTime.addEventListener('change', () => {
    const exact = coTime.value === 'К определённому времени';
    $('#coTimeExactField').hidden = !exact;
    if (!exact) markValid(coTimeExact);
  });
  coConsent.addEventListener('change', () => {
    if (coConsent.checked) setConsentError(coConsent, coConsentError, false);
  });

  attachPhoneMask(coPhone);

  checkoutForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!cart.length) return;

    let ok = true;
    const name = coName.value.trim();
    if (name.length < 2) { markInvalid(coName, 'Укажите имя — минимум 2 буквы'); ok = false; } else markValid(coName);

    if (!phoneValid(coPhone.value)) { markInvalid(coPhone, 'Введите телефон полностью: +7 (___) ___-__-__'); ok = false; } else markValid(coPhone);

    const method = coMethod.value;
    const isDelivery = method.indexOf('Доставка') !== -1;
    let address = '';
    if (isDelivery) {
      address = coAddress.value.trim();
      if (address.length < 5) { markInvalid(coAddress, 'Укажите адрес доставки: улица, дом, квартира'); ok = false; } else markValid(coAddress);
    }

    let timeText = coTime.value;
    if (coTime.value === 'К определённому времени') {
      const t = coTimeExact.value;
      if (!t) {
        markInvalid(coTimeExact, 'Выберите время');
        ok = false;
      } else if (t < '08:00' || t > '22:30') {
        markInvalid(coTimeExact, 'Мы работаем с 08:00 до 23:00 — выберите время с 08:00 до 22:30');
        ok = false;
      } else {
        markValid(coTimeExact);
        timeText = 'К ' + t;
      }
    }

    if (!coConsent.checked) {
      setConsentError(coConsent, coConsentError, true, 'Нужно согласие на обработку персональных данных');
      ok = false;
    } else {
      setConsentError(coConsent, coConsentError, false);
    }

    if (!ok) {
      showToast('Проверьте выделенные поля');
      const firstError = checkoutForm.querySelector('.has-error input, .has-error select, .has-error textarea');
      if (firstError) firstError.focus();
      return;
    }

    const total = cartTotal();
    const orderNum = 'S-' + String(Math.floor(1000 + Math.random() * 9000));
    const bonuses = card ? Math.floor(total * 0.10) : 0;
    const items = cart.map((c) => ({ key: c.key, name: c.name, variant: c.variant, price: c.price, qty: c.qty }));
    const order = {
      number: orderNum,
      createdAt: new Date().toISOString(),
      items: items,
      total: total,
      method: method,
      time: timeText,
      address: address,
      comment: coComment.value.trim(),
      customer: { name: name, phone: coPhone.value },
      bonuses: bonuses
    };
    const orders = store.get(KEYS.orders, []);
    orders.unshift(order);
    store.set(KEYS.orders, orders);

    const waText = 'Здравствуйте! Хочу оформить предзаказ №' + orderNum + ' в Sirop:\n' +
      items.map((i) => '• ' + i.name + ' (' + i.variant + ') × ' + i.qty + ' — ' + rub(i.price * i.qty)).join('\n') +
      '\nИтого: ' + rub(total) +
      '\nСпособ: ' + method + (address ? ', ' + address : '') +
      '\nКогда: ' + timeText +
      '\nИмя: ' + name + ', телефон: ' + coPhone.value +
      (order.comment ? '\nКомментарий: ' + order.comment : '');

    if (bonuses > 0) addBonuses(bonuses, 'Предзаказ ' + orderNum);

    cart = [];
    saveCart();
    updateCartBadge();

    cartItemsEl.innerHTML = '';
    cartEmptyEl.hidden = true;
    cartContentEl.hidden = true;
    cartSuccessEl.hidden = false;
    cartSuccessEl.innerHTML =
      '<div class="success__icon"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg></div>' +
      '<h3>Предзаказ <span class="success__num">№' + esc(orderNum) + '</span> принят!</h3>' +
      '<p>Спасибо, ' + esc(name) + '! Заказ сохранён. Продублируйте его в WhatsApp — администратор подтвердит время и состав.</p>' +
      '<div class="success__details">' +
        '<ul>' + items.map((i) => '<li><span>' + esc(i.name) + ' · ' + esc(i.variant) + ' × ' + i.qty + '</span><strong>' + rub(i.price * i.qty) + '</strong></li>').join('') + '</ul>' +
        '<div><span>Итого</span><strong>' + rub(total) + '</strong></div>' +
        '<div><span>Получение</span><strong>' + esc(method) + (address ? ', ' + esc(address) : '') + '</strong></div>' +
        '<div><span>Когда</span><strong>' + esc(timeText) + '</strong></div>' +
        (bonuses > 0 ? '<div><span>Бонусы Sirop Club</span><strong>+' + bonuses + ' \u20BD</strong></div>' : '') +
      '</div>' +
      '<div class="success__actions">' +
        '<a class="btn btn--primary btn--block" href="' + waLink(waText) + '" target="_blank" rel="noopener"><svg class="ic" aria-hidden="true"><use href="#i-chat"/></svg> Продублировать в WhatsApp</a>' +
        '<button class="btn btn--outline btn--block" type="button" data-cart-close>Вернуться в меню</button>' +
      '</div>';

    checkoutForm.reset();
    $('#coAddressField').hidden = true;
    $('#coTimeExactField').hidden = true;
    coConsentError.classList.remove('is-visible');
    const checkWrap = coConsent.closest('.check');
    if (checkWrap) checkWrap.classList.remove('is-error');
    $$('.field', checkoutForm).forEach((f) => f.classList.remove('has-error'));

    showToast('Предзаказ №' + orderNum + ' сохранён');
    cartSuccessEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  cartSuccessEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-cart-close]')) {
      closeCart();
      const target = $('#menu');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  /* Очистка ошибок при вводе */
  document.addEventListener('input', (e) => {
    const field = e.target.closest && e.target.closest('.field');
    if (field) field.classList.remove('has-error');
  });
  document.addEventListener('change', (e) => {
    const field = e.target.closest && e.target.closest('.field');
    if (field) field.classList.remove('has-error');
  });


  /* ============================================================
     БОНУСНАЯ КАРТА SIROP CLUB
     ============================================================ */
  const LEVELS = [
    { id: 'guest', name: 'Гость', min: 0 },
    { id: 'connoisseur', name: 'Ценитель', min: 1000 },
    { id: 'ambassador', name: 'Амбассадор', min: 3000 }
  ];

  let card = store.get(KEYS.card, null);
  if (!card || typeof card !== 'object' || !card.number || typeof card.balance !== 'number') card = null;

  const clubCard = $('#clubCard');
  const clubLevelEl = $('#clubCardLevel');
  const clubNumberEl = $('#clubCardNumber');
  const clubNameEl = $('#clubCardName');
  const clubBalanceEl = $('#clubCardBalance');
  const loyaltyReg = $('#loyaltyReg');
  const loyaltyForm = $('#loyaltyForm');
  const loyaltyName = $('#loyaltyName');
  const loyaltyPhone = $('#loyaltyPhone');
  const loyaltyConsent = $('#loyaltyConsent');
  const loyaltyConsentError = $('#loyaltyConsentError');
  const loyaltyMember = $('#loyaltyMember');
  const memberLevelEl = $('#memberLevel');
  const memberBalanceEl = $('#memberBalance');
  const memberProgressEl = $('#memberProgress');
  const memberProgressWrap = $('#memberProgressWrap');
  const memberNextEl = $('#memberNext');
  const memberHistoryEl = $('#memberHistory');

  function levelFor(earned) {
    let current = LEVELS[0];
    LEVELS.forEach((l) => { if ((earned || 0) >= l.min) current = l; });
    return current;
  }

  function renderCard() {
    if (!card) {
      clubLevelEl.textContent = 'Гость';
      clubNumberEl.textContent = 'SIROP •••• ••••';
      clubNameEl.textContent = 'Ваше имя';
      clubBalanceEl.textContent = '0';
      loyaltyReg.hidden = false;
      loyaltyMember.hidden = true;
      return;
    }

    const earned = Number(card.earned) || 0;
    const level = levelFor(earned);
    const idx = LEVELS.indexOf(level);
    const next = LEVELS[idx + 1] || null;

    clubLevelEl.textContent = level.name;
    clubNumberEl.textContent = card.number;
    clubNameEl.textContent = card.name;
    clubBalanceEl.textContent = String(Math.round(card.balance));

    loyaltyReg.hidden = true;
    loyaltyMember.hidden = false;
    memberLevelEl.textContent = level.name;
    memberBalanceEl.textContent = String(Math.round(card.balance));

    let percent = 100;
    if (next) {
      percent = Math.max(0, Math.min(100, Math.round(((earned - level.min) / (next.min - level.min)) * 100)));
      const left = Math.max(0, Math.ceil(next.min - earned));
      memberNextEl.textContent = 'До уровня «' + next.name + '» осталось ' + left + ' ' + plural(left, 'бонус', 'бонуса', 'бонусов') + ' — это ' + rub(left * 10) + ' покупок с предзаказом.';
    } else {
      memberNextEl.textContent = 'Максимальный уровень достигнут — спасибо, что вы с Sirop!';
    }
    memberProgressEl.style.width = percent + '%';
    memberProgressWrap.setAttribute('aria-valuenow', String(percent));

    const history = Array.isArray(card.history) ? card.history : [];
    memberHistoryEl.innerHTML = history.length
      ? history.slice(0, 20).map((h) =>
          '<li><span>' + esc(h.label || 'Начисление') + (h.date ? ' · ' + esc(formatDateShort(h.date)) : '') + '</span><strong>+' + Math.round(h.amount) + ' \u20BD</strong></li>'
        ).join('')
      : '<li><span>Пока нет начислений</span><strong>+0 \u20BD</strong></li>';
  }

  function saveCard() {
    if (card) store.set(KEYS.card, card);
    else store.remove(KEYS.card);
  }

  function addBonuses(amount, label) {
    if (!card || amount <= 0) return;
    card.balance = (Number(card.balance) || 0) + amount;
    card.earned = (Number(card.earned) || 0) + amount;
    if (!Array.isArray(card.history)) card.history = [];
    card.history.unshift({ label: label, amount: amount, date: new Date().toISOString() });
    saveCard();
    renderCard();
  }

  attachPhoneMask(loyaltyPhone);
  loyaltyConsent.addEventListener('change', () => {
    if (loyaltyConsent.checked) setConsentError(loyaltyConsent, loyaltyConsentError, false);
  });

  loyaltyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    let ok = true;
    const name = loyaltyName.value.trim().replace(/\s+/g, ' ');
    if (name.length < 2) { markInvalid(loyaltyName, 'Укажите имя — минимум 2 буквы'); ok = false; } else markValid(loyaltyName);
    if (!phoneValid(loyaltyPhone.value)) { markInvalid(loyaltyPhone, 'Введите телефон полностью: +7 (___) ___-__-__'); ok = false; } else markValid(loyaltyPhone);
    if (!loyaltyConsent.checked) {
      setConsentError(loyaltyConsent, loyaltyConsentError, true, 'Нужно согласие на обработку персональных данных');
      ok = false;
    } else {
      setConsentError(loyaltyConsent, loyaltyConsentError, false);
    }
    if (!ok) {
      const first = loyaltyForm.querySelector('.has-error input');
      if (first) first.focus();
      return;
    }

    const digits = loyaltyPhone.value.replace(/\D/g, '');
    const number = 'SIROP ' + digits.slice(1, 5) + ' ' + digits.slice(5, 9);
    card = {
      number: number,
      name: name,
      phone: loyaltyPhone.value,
      balance: 100,
      earned: 0,
      createdAt: new Date().toISOString(),
      history: [{ label: 'Приветственные бонусы', amount: 100, date: new Date().toISOString() }]
    };
    saveCard();
    renderCard();
    loyaltyForm.reset();
    setConsentError(loyaltyConsent, loyaltyConsentError, false);
    showToast('Карта Sirop Club оформлена: +100 бонусов');
  });

  $('#loyaltyLogout').addEventListener('click', () => {
    card = null;
    saveCard();
    renderCard();
    showToast('Карта удалена из этого браузера');
    loyaltyName.focus();
  });

  /* ============================================================
     БРОНИРОВАНИЕ СТОЛИКА
     ============================================================ */
  const bookingForm = $('#bookingForm');
  const bookingSuccess = $('#bookingSuccess');
  const bookingsWrap = $('#bookingsWrap');
  const bookingsList = $('#bookingsList');
  const bkDate = $('#bkDate');
  const bkTime = $('#bkTime');
  const bkGuests = $('#bkGuests');
  const bkZone = $('#bkZone');
  const bkName = $('#bkName');
  const bkPhone = $('#bkPhone');
  const bkComment = $('#bkComment');
  const bkConsent = $('#bkConsent');
  const bkConsentError = $('#bkConsentError');

  function fillBookingTimes() {
    let html = '<option value="">Выберите время</option>';
    for (let minutes = 8 * 60; minutes <= 22 * 60; minutes += 30) {
      const t = pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
      html += '<option value="' + t + '">' + t + '</option>';
    }
    bkTime.innerHTML = html;
  }

  function resetBookingDate() {
    const today = isoDate(mskNow());
    bkDate.min = today;
    bkDate.value = today;
  }

  function guestLabel(value) {
    if (value === 'more') return 'Больше 10 гостей';
    const n = Number(value);
    return n + ' ' + plural(n, 'гость', 'гостя', 'гостей');
  }

  function getBookings() {
    const list = store.get(KEYS.bookings, []);
    return Array.isArray(list) ? list.filter((b) => b && b.id) : [];
  }

  function renderBookings() {
    const list = getBookings();
    bookingsWrap.hidden = list.length === 0;
    bookingsList.innerHTML = list.map((b) =>
      '<li class="booking-item">' +
        '<div>' +
          '<strong>' + esc(formatDateHuman(b.date)) + ' · ' + esc(b.time) + ' <span>· ' + esc(b.number) + '</span></strong>' +
          '<span>' + esc(guestLabel(b.guests)) + ' · ' + esc(b.zone || 'Любой зал') + '</span>' +
        '</div>' +
        '<button type="button" data-cancel-booking="' + esc(b.id) + '">Отменить</button>' +
      '</li>'
    ).join('');
  }

  fillBookingTimes();
  resetBookingDate();
  attachPhoneMask(bkPhone);
  renderBookings();

  bkConsent.addEventListener('change', () => {
    if (bkConsent.checked) setConsentError(bkConsent, bkConsentError, false);
  });

  bookingForm.addEventListener('submit', (e) => {
    e.preventDefault();
    let ok = true;
    const today = isoDate(mskNow());

    const date = bkDate.value;
    if (!date) { markInvalid(bkDate, 'Выберите дату'); ok = false; }
    else if (date < today) { markInvalid(bkDate, 'Нельзя выбрать прошедшую дату'); ok = false; }
    else if (date > isoDate(new Date(mskNow().getTime() + 90 * 86400000))) { markInvalid(bkDate, 'Бронируем не более чем на 3 месяца вперёд'); ok = false; }
    else markValid(bkDate);

    const time = bkTime.value;
    if (!time) { markInvalid(bkTime, 'Выберите время'); ok = false; }
    else {
      const now = mskNow();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const [hh, mm] = time.split(':').map(Number);
      if (date === today && hh * 60 + mm <= nowMin) {
        markInvalid(bkTime, 'Это время уже прошло — выберите более позднее');
        ok = false;
      } else markValid(bkTime);
    }

    const name = bkName.value.trim().replace(/\s+/g, ' ');
    if (name.length < 2) { markInvalid(bkName, 'Укажите имя — минимум 2 буквы'); ok = false; } else markValid(bkName);

    if (!phoneValid(bkPhone.value)) { markInvalid(bkPhone, 'Введите телефон полностью: +7 (___) ___-__-__'); ok = false; } else markValid(bkPhone);

    if (!bkConsent.checked) {
      setConsentError(bkConsent, bkConsentError, true, 'Нужно согласие на обработку персональных данных');
      ok = false;
    } else {
      setConsentError(bkConsent, bkConsentError, false);
    }

    if (!ok) {
      showToast('Проверьте выделенные поля');
      const first = bookingForm.querySelector('.has-error input, .has-error select');
      if (first) first.focus();
      return;
    }

    const booking = {
      id: 'b' + Date.now(),
      number: 'B-' + String(Math.floor(1000 + Math.random() * 9000)),
      date: date,
      time: time,
      guests: bkGuests.value,
      zone: bkZone.value,
      name: name,
      phone: bkPhone.value,
      comment: bkComment.value.trim(),
      createdAt: new Date().toISOString()
    };
    const list = getBookings();
    list.unshift(booking);
    store.set(KEYS.bookings, list);
    renderBookings();

    const waText = 'Здравствуйте! Хочу забронировать столик в Sirop (бронь ' + booking.number + '):\n' +
      '• Дата: ' + formatDateHuman(booking.date) + '\n' +
      '• Время: ' + booking.time + '\n' +
      '• Гостей: ' + guestLabel(booking.guests) + '\n' +
      '• Зона: ' + booking.zone + '\n' +
      '• Имя: ' + booking.name + ', телефон: ' + booking.phone +
      (booking.comment ? '\n• Комментарий: ' + booking.comment : '');

    bookingSuccess.innerHTML =
      '<div class="success__icon"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg></div>' +
      '<h3>Столик забронирован!</h3>' +
      '<p>' + esc(booking.name) + ', мы сохранили бронь <strong>' + esc(booking.number) + '</strong>. Администратор перезвонит по телефону ' + esc(booking.phone) + ', чтобы подтвердить её.</p>' +
      '<div class="success__details">' +
        '<div><span>Дата и время</span><strong>' + esc(formatDateHuman(booking.date)) + ', ' + esc(booking.time) + '</strong></div>' +
        '<div><span>Гостей</span><strong>' + esc(guestLabel(booking.guests)) + '</strong></div>' +
        '<div><span>Зона</span><strong>' + esc(booking.zone) + '</strong></div>' +
        (booking.comment ? '<div><span>Комментарий</span><strong>' + esc(booking.comment) + '</strong></div>' : '') +
      '</div>' +
      '<div class="success__actions">' +
        '<a class="btn btn--primary btn--block" href="' + waLink(waText) + '" target="_blank" rel="noopener"><svg class="ic" aria-hidden="true"><use href="#i-chat"/></svg> Продублировать в WhatsApp</a>' +
        '<button class="btn btn--outline btn--block" type="button" id="bookingAgain">Забронировать ещё</button>' +
      '</div>';

    bookingForm.hidden = true;
    bookingSuccess.hidden = false;
    bookingForm.reset();
    resetBookingDate();
    setConsentError(bkConsent, bkConsentError, false);
    $$('.field', bookingForm).forEach((f) => f.classList.remove('has-error'));
    showToast('Бронь ' + booking.number + ' сохранена');
    bookingSuccess.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  bookingSuccess.addEventListener('click', (e) => {
    if (e.target.closest('#bookingAgain')) {
      bookingSuccess.hidden = true;
      bookingForm.hidden = false;
      resetBookingDate();
      bkTime.value = '';
      bkGuests.value = '2';
      bkZone.value = 'Любой зал';
      bkName.focus();
    }
  });

  bookingsList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cancel-booking]');
    if (!btn) return;
    const id = btn.dataset.cancelBooking;
    const list = getBookings().filter((b) => b.id !== id);
    store.set(KEYS.bookings, list);
    renderBookings();
    showToast('Бронь отменена');
  });

  /* ============================================================
     ОБРАТНАЯ СВЯЗЬ
     ============================================================ */
  const feedbackForm = $('#feedbackForm');
  const feedbackSuccess = $('#feedbackSuccess');
  const fbName = $('#fbName');
  const fbContact = $('#fbContact');
  const fbTopic = $('#fbTopic');
  const fbMessage = $('#fbMessage');
  const fbConsent = $('#fbConsent');
  const fbConsentError = $('#fbConsentError');

  fbConsent.addEventListener('change', () => {
    if (fbConsent.checked) setConsentError(fbConsent, fbConsentError, false);
  });

  const contactIsValid = (value) => {
    const v = value.trim();
    if (!v) return false;
    if (v.indexOf('@') !== -1) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
    const digits = v.replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 11;
  };

  feedbackForm.addEventListener('submit', (e) => {
    e.preventDefault();
    let ok = true;
    const name = fbName.value.trim().replace(/\s+/g, ' ');
    if (name.length < 2) { markInvalid(fbName, 'Укажите имя — минимум 2 буквы'); ok = false; } else markValid(fbName);

    const contact = fbContact.value.trim();
    if (!contact) { markInvalid(fbContact, 'Оставьте телефон или email, чтобы мы могли ответить'); ok = false; }
    else if (!contactIsValid(contact)) { markInvalid(fbContact, 'Проверьте формат: телефон +7 (___) ___-__-__ или email вида name@mail.ru'); ok = false; }
    else markValid(fbContact);

    const message = fbMessage.value.trim();
    if (message.length < 10) { markInvalid(fbMessage, 'Расскажите чуть подробнее — минимум 10 символов'); ok = false; } else markValid(fbMessage);

    if (!fbConsent.checked) {
      setConsentError(fbConsent, fbConsentError, true, 'Нужно согласие на обработку персональных данных');
      ok = false;
    } else {
      setConsentError(fbConsent, fbConsentError, false);
    }

    if (!ok) {
      showToast('Проверьте выделенные поля');
      const first = feedbackForm.querySelector('.has-error input, .has-error textarea');
      if (first) first.focus();
      return;
    }

    const topic = fbTopic.value;
    const entries = store.get(KEYS.feedback, []);
    const list = Array.isArray(entries) ? entries : [];
    list.unshift({ name: name, contact: contact, topic: topic, message: message, createdAt: new Date().toISOString() });
    store.set(KEYS.feedback, list);

    const waText = 'Здравствуйте! Сообщение с сайта Sirop:\n' +
      '• Имя: ' + name + '\n' +
      '• Контакт: ' + contact + '\n' +
      '• Тема: ' + topic + '\n' +
      '• Сообщение: ' + message;

    feedbackSuccess.innerHTML =
      '<div class="success__icon"><svg class="ic" aria-hidden="true"><use href="#i-check"/></svg></div>' +
      '<h3>Спасибо, ' + esc(name) + '!</h3>' +
      '<p>Сообщение сохранено. Мы ответим на ' + esc(contact) + '. Чтобы получить ответ быстрее, продублируйте его в WhatsApp.</p>' +
      '<div class="success__details">' +
        '<div><span>Тема</span><strong>' + esc(topic) + '</strong></div>' +
        '<div><span>Контакт</span><strong>' + esc(contact) + '</strong></div>' +
      '</div>' +
      '<div class="success__actions">' +
        '<a class="btn btn--primary btn--block" href="' + waLink(waText) + '" target="_blank" rel="noopener"><svg class="ic" aria-hidden="true"><use href="#i-chat"/></svg> Продублировать в WhatsApp</a>' +
        '<button class="btn btn--outline btn--block" type="button" id="feedbackAgain">Написать ещё</button>' +
      '</div>';

    feedbackForm.hidden = true;
    feedbackSuccess.hidden = false;
    feedbackForm.reset();
    setConsentError(fbConsent, fbConsentError, false);
    $$('.field', feedbackForm).forEach((f) => f.classList.remove('has-error'));
    showToast('Сообщение отправлено — спасибо!');
    feedbackSuccess.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  feedbackSuccess.addEventListener('click', (e) => {
    if (e.target.closest('#feedbackAgain')) {
      feedbackSuccess.hidden = true;
      feedbackForm.hidden = false;
      fbName.focus();
    }
  });

  /* ============================================================
     HERO: кнопка предзаказа
     ============================================================ */
  const heroPreorder = $('[data-open-cart]');
  if (heroPreorder) heroPreorder.addEventListener('click', openCart);

  /* ============================================================
     ОТЗЫВЫ — ПРОКРУТКА
     ============================================================ */
  const reviewsTrack = $('#reviewsTrack');
  const revPrev = $('#revPrev');
  const revNext = $('#revNext');

  function reviewStep() {
    const first = reviewsTrack.querySelector('.review');
    if (!first) return 340;
    const gap = parseFloat(getComputedStyle(reviewsTrack).columnGap || getComputedStyle(reviewsTrack).gap) || 18;
    return first.getBoundingClientRect().width + gap;
  }
  function updateReviewNav() {
    const max = reviewsTrack.scrollWidth - reviewsTrack.clientWidth - 4;
    revPrev.disabled = reviewsTrack.scrollLeft <= 4;
    revNext.disabled = reviewsTrack.scrollLeft >= max;
  }
  revPrev.addEventListener('click', () => reviewsTrack.scrollBy({ left: -reviewStep(), behavior: 'smooth' }));
  revNext.addEventListener('click', () => reviewsTrack.scrollBy({ left: reviewStep(), behavior: 'smooth' }));
  let revScrollTimer = null;
  reviewsTrack.addEventListener('scroll', () => {
    window.clearTimeout(revScrollTimer);
    revScrollTimer = window.setTimeout(updateReviewNav, 90);
  }, { passive: true });
  window.addEventListener('resize', updateReviewNav);
  updateReviewNav();

  /* ============================================================
     СТАТУС «ОТКРЫТО / ЗАКРЫТО» (Москва, UTC+3)
     ============================================================ */
  const openStatus = $('#openStatus');
  function renderOpenStatus() {
    const now = mskNow();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const isOpen = minutes >= 8 * 60 && minutes < 23 * 60;
    openStatus.classList.toggle('is-closed', !isOpen);
    openStatus.innerHTML = '<span class="status-badge__dot"></span><span>' +
      (isOpen ? 'Сейчас открыто · до 23:00' : 'Сейчас закрыто · откроемся в 08:00') + '</span>';
  }
  renderOpenStatus();
  window.setInterval(renderOpenStatus, 60000);

  /* ============================================================
     МОБИЛЬНОЕ МЕНЮ
     ============================================================ */
  const burger = $('#burger');
  const mobileMenu = $('#mobileMenu');

  function openMobileMenu() {
    mobileMenu.classList.add('is-open');
    mobileMenu.setAttribute('aria-hidden', 'false');
    burger.classList.add('is-active');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Закрыть меню');
    syncBodyScroll();
  }
  function closeMobileMenu() {
    if (!mobileMenu.classList.contains('is-open')) return;
    mobileMenu.classList.remove('is-open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    burger.classList.remove('is-active');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Открыть меню');
    syncBodyScroll();
  }
  burger.addEventListener('click', () => {
    if (mobileMenu.classList.contains('is-open')) closeMobileMenu();
    else openMobileMenu();
  });
  mobileMenu.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (link) {
      closeMobileMenu();
      return;
    }
    if (e.target.closest('[data-close-menu]')) closeMobileMenu();
  });

  /* ============================================================
     ШАПКА ПРИ СКРОЛЛЕ + REVEAL + ГОД
     ============================================================ */
  const header = $('#header');
  function onScrollHeader() {
    header.classList.toggle('is-scrolled', window.scrollY > 56);
  }
  window.addEventListener('scroll', onScrollHeader, { passive: true });
  onScrollHeader();

  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(mskNow().getFullYear());

  const revealEls = $$('[data-reveal]');
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window) || reducedMotion) {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* ============================================================
     ЛАЙТБОКС
     ============================================================ */
  const lightbox = $('#lightbox');
  const lbImg = $('#lbImg');
  const lbCaption = $('#lbCaption');
  let lbGroup = [];
  let lbIndex = 0;

  function lbShow(index) {
    if (!lbGroup.length) return;
    lbIndex = (index + lbGroup.length) % lbGroup.length;
    const el = lbGroup[lbIndex];
    const src = el.dataset.src || (el.querySelector('img') && el.querySelector('img').getAttribute('src'));
    const caption = el.dataset.caption || '';
    const imgEl = el.querySelector('img');
    lbImg.src = src;
    lbImg.alt = caption || (imgEl ? imgEl.alt : '');
    lbCaption.textContent = caption + (lbGroup.length > 1 ? ' · ' + (lbIndex + 1) + ' из ' + lbGroup.length : '');
    const multi = lbGroup.length > 1;
    $('#lbPrev').hidden = !multi;
    $('#lbNext').hidden = !multi;
  }

  function openLightbox(el) {
    const groupName = el.dataset.lightbox || 'gallery';
    const all = $$('[data-lightbox="' + groupName + '"]');
    const seen = {};
    lbGroup = [];
    all.forEach((node) => {
      const src = node.dataset.src || '';
      if (src && seen[src]) return;
      if (src) seen[src] = true;
      lbGroup.push(node);
    });
    const targetSrc = el.dataset.src || '';
    lbIndex = Math.max(0, lbGroup.findIndex((node) => (node.dataset.src || '') === targetSrc));
    lbShow(lbIndex);
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    syncBodyScroll();
  }
  function closeLightbox() {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    syncBodyScroll();
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-lightbox]');
    if (trigger) {
      e.preventDefault();
      openLightbox(trigger);
    }
  });
  $('#lbClose').addEventListener('click', closeLightbox);
  $('#lbPrev').addEventListener('click', () => lbShow(lbIndex - 1));
  $('#lbNext').addEventListener('click', () => lbShow(lbIndex + 1));
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  /* ============================================================
     КЛАВИАТУРА
     ============================================================ */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (lightbox.classList.contains('is-open')) closeLightbox();
      else if (cartDrawer.classList.contains('is-open')) closeCart();
      else if (mobileMenu.classList.contains('is-open')) closeMobileMenu();
    } else if (lightbox.classList.contains('is-open')) {
      if (e.key === 'ArrowLeft') lbShow(lbIndex - 1);
      if (e.key === 'ArrowRight') lbShow(lbIndex + 1);
    }
  });

  /* ============================================================
     ИНИЦИАЛИЗАЦИЯ
     ============================================================ */
  $$('input[data-phone]').forEach((input) => {
    if (input !== loyaltyPhone && input !== bkPhone && input !== coPhone) attachPhoneMask(input);
  });

  renderTabs();
  renderMenu();
  updateCartBadge();
  renderCard();
})();

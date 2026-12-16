/* ===== SMH: общий скрипт сайта (шапка, меню, подвал, время Самары, строки рейсов, объявления) ===== */
(function () {
  const SMH = (window.SMH = {});
  const $ = (s, r) => (r || document).querySelector(s);
  SMH.$ = $;

  // ---------- Время: Самара, UTC+4 ----------
  const TZ = 4;
  SMH.TZ = TZ;
  SMH.TZ_LABEL = 'UTC+' + TZ;
  SMH.TERMINAL = 'B';   // терминал для всех рейсов
  SMH.now = () => new Date(Date.now() + TZ * 3600000);              // читать только getUTC*
  const p2 = n => String(n).padStart(2, '0');
  SMH.p2 = p2;
  SMH.parse = s => {
    const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
    return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`) : null;
  };
  SMH.hhmm = d => (d ? `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` : '—');
  SMH.tm = s => SMH.hhmm(SMH.parse(s));
  SMH.dstr = d => d.toISOString().slice(0, 10);
  SMH.addDays = (ds, n) => SMH.dstr(new Date(new Date(ds + 'T00:00:00Z').getTime() + n * 86400000));
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  SMH.WD = WD;
  SMH.longDate = ds => { const d = new Date(ds + 'T00:00:00Z'); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
  SMH.dateWeek = d => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${WD[d.getUTCDay()]}`;
  SMH.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Опрос сервера: по таймеру (сейчас раз в 3 минуты) и только пока вкладка открыта (экономит базу данных) ----------
  SMH.every = function (fn, ms) {
    let timer = null;
    const start = () => { if (!timer) timer = setInterval(fn, ms); };
    const stop = () => { clearInterval(timer); timer = null; };
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else { fn(); start(); } });
    if (!document.hidden) start();
  };

  // ---------- Данные ----------
  SMH.airlines = [];
  SMH.loadAirlines = async () => { try { SMH.airlines = await (await fetch('/api/airlines')).json(); } catch (e) { SMH.airlines = []; } };
  SMH.logoOf = name => { const a = SMH.airlines.find(x => (x.name || '').toLowerCase() === String(name || '').toLowerCase()); return a && a.logo ? a.logo : ''; };
  SMH.initials = n => (n || 'A').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  SMH.airlineIcon = name => {
    const l = SMH.logoOf(name);
    return l ? `<img class="alogo" src="${SMH.esc(l)}" alt="" onerror="this.outerHTML='<span class=aav>${SMH.esc(SMH.initials(name))}</span>'">`
             : `<span class="aav">${SMH.esc(SMH.initials(name))}</span>`;
  };
  SMH.fetchFlights = async type => (await fetch(`/api/flights?type=${type}&showDeparted=true`)).json();

  // ---------- Иконки ----------
  const KIND_ICON = {
    ok: 'fa-regular fa-clock', delay: 'fa-solid fa-chair', checkin: 'fa-solid fa-suitcase-rolling', checkin_done: 'fa-solid fa-suitcase-rolling',
    boarding: 'fa-solid fa-person-walking', boarding_done: 'fa-solid fa-plane-departure', departed: 'fa-solid fa-plane-departure', cancel: 'fa-solid fa-ban',
    suspended: 'fa-solid fa-circle-pause', feeding: 'fa-solid fa-utensils', early: 'fa-solid fa-forward', landed: 'fa-solid fa-plane-arrival',
  };
  SMH.kindIcon = k => KIND_ICON[k] || KIND_ICON.ok;

  const PLANE = '<i class="fa-solid fa-plane-departure" aria-hidden="true"></i>';
  const PLANE_LAND = '<i class="fa-solid fa-plane-arrival" aria-hidden="true"></i>';
  SMH.PLANE = PLANE; SMH.PLANE_LAND = PLANE_LAND;

  const LOGO = `<svg viewBox="0 0 128 40" role="img" aria-label="SMH"><path class="l-sw" d="M2 30C10 14 28 6 50 11 32 12 17 19 9 32z"/><path class="l-sw" opacity=".55" d="M14 33C20 23 31 17 45 15 34 19 25 25 20 34z"/><text class="l-txt" x="54" y="31" font-family="Montserrat,Arial,sans-serif" font-size="27" font-weight="800" font-style="italic" letter-spacing="-.5">SMH</text></svg>`;
  SMH.LOGO = LOGO;

  // ---------- Часы ----------
  SMH.clockSVG = () => `<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="29" fill="#e6eaf3"/><g stroke="#fff" stroke-width="1.4">${Array.from({ length: 12 }, (_, i) => `<line x1="30" y1="4.5" x2="30" y2="${i % 3 ? 7.5 : 9.5}" transform="rotate(${i * 30} 30 30)"/>`).join('')}</g><line id="ck-h" x1="30" y1="30" x2="30" y2="16" stroke="#101b36" stroke-width="2.4" stroke-linecap="round"/><line id="ck-m" x1="30" y1="30" x2="30" y2="9" stroke="#101b36" stroke-width="1.8" stroke-linecap="round"/><line id="ck-s" x1="30" y1="34" x2="30" y2="8" stroke="#f1c40f" stroke-width="1.2" stroke-linecap="round"/><circle cx="30" cy="30" r="2" fill="#f1c40f"/></svg>`;
  SMH.startClock = () => {
    const tick = () => {
      const n = SMH.now(), h = n.getUTCHours(), m = n.getUTCMinutes(), s = n.getUTCSeconds();
      document.querySelectorAll('[data-clock-t]').forEach(el => {
        el.innerHTML = `${p2(h)}<span class="colon">:</span>${p2(m)}<small>(${SMH.TZ_LABEL})</small>`;
      });
      document.querySelectorAll('[data-clock-d]').forEach(el => { el.textContent = SMH.dateWeek(n); });
      document.querySelectorAll('[data-timebar]').forEach(el => { el.innerHTML = `<b>${p2(h)}:${p2(m)} (${SMH.TZ_LABEL})</b> ${SMH.dateWeek(n)}`; });
      const rot = (id, a) => document.querySelectorAll('#' + id).forEach(e => e.setAttribute('transform', `rotate(${a} 30 30)`));
      rot('ck-h', ((h % 12) + m / 60) * 30); rot('ck-m', (m + s / 60) * 6); rot('ck-s', s * 6);
    };
    tick(); setInterval(tick, 1000);
  };
  SMH.clockBlock = () => `<div class="clock">${SMH.clockSVG()}<div><div class="t" data-clock-t></div><div class="d" data-clock-d></div></div></div>`;

  // ---------- Тема / звук ----------
  SMH.dark = localStorage.getItem('theme') === 'dark';
  SMH.audioOn = localStorage.getItem('audioEnabled') !== 'false';
  const applyTheme = () => document.body.classList.toggle('dark', SMH.dark);

  // ---------- Шапка, меню, подвал ----------
  SMH.init = function (opts) {
    opts = opts || {};
    applyTheme();
    const body = document.body;
    const menuLinks = [
      ['/', 'Главная', 'Аэропорт Симашкино'], ['/tablo', 'Онлайн-табло', 'Вылет и прилёт в реальном времени'],
      ['/tablo?type=departure', 'Вылет', ''], ['/tablo?type=arrival', 'Прилёт', ''], ['/admin.html', 'Управление', 'Для сотрудников аэропорта'],
    ];

    const notice = document.createElement('div');
    notice.className = 'notice';
    notice.innerHTML = 'Аэропорт Симашкино — игровой аэропорт, не являющийся официальным аэропортом города Самара. Использование рейсов из официального аэропорта Самары — часть игры, интерес к миру авиации.<button type="button" aria-label="Скрыть">Скрыть</button>';
    if (!sessionStorage.getItem('noticeHidden')) body.prepend(notice);
    notice.querySelector('button').onclick = () => { notice.remove(); sessionStorage.setItem('noticeHidden', '1'); };

    const hdr = document.createElement('header');
    hdr.className = 'hdr';
    hdr.innerHTML = `<div class="hdr-in">
      <a class="logo" href="/" aria-label="SMH — на главную">${LOGO}</a>
      <div class="hdr-right">
        <button class="hdr-ico" id="hdrTheme" aria-label="Тема"><i class="fa-solid fa-moon"></i></button>
        <a class="hdr-ico" href="/tablo?search=1" aria-label="Поиск"><i class="fa-solid fa-magnifying-glass"></i></a>
        <button class="menu-btn" id="menuOpen" aria-label="Меню"><span class="burger"><i></i></span>Меню</button>
      </div></div>`;
    notice.after ? (notice.isConnected ? notice.after(hdr) : body.prepend(hdr)) : body.prepend(hdr);

    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.innerHTML = `<div class="menu-top"><a class="logo" href="/">${LOGO}</a><button class="menu-close" id="menuClose">Закрыть <i class="fa-solid fa-xmark"></i></button></div>
      <nav>${menuLinks.map((l, i) => `<a style="--k:${i}" href="${l[0]}">${l[1]}${l[2] ? `<small>${l[2]}</small>` : ''}</a>`).join('')}</nav>
      <div class="menu-opts">
        <button id="optTheme"><span><i class="fa-solid fa-moon"></i>&nbsp; Тёмная тема</span><span class="sw"></span></button>
        <button id="optAudio"><span><i class="fa-solid fa-volume-high"></i>&nbsp; Голосовые объявления</span><span class="sw"></span></button>
      </div>`;
    body.appendChild(menu);
    const syncOpts = () => {
      $('#optTheme .sw').textContent = SMH.dark ? 'Вкл' : 'Выкл';
      $('#optAudio .sw').textContent = SMH.audioOn ? 'Вкл' : 'Выкл';
      $('#hdrTheme i').className = SMH.dark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    };
    const toggleTheme = () => { SMH.dark = !SMH.dark; localStorage.setItem('theme', SMH.dark ? 'dark' : 'light'); applyTheme(); syncOpts(); };
    $('#optTheme').onclick = toggleTheme; $('#hdrTheme').onclick = toggleTheme;
    $('#optAudio').onclick = () => { SMH.audioOn = !SMH.audioOn; localStorage.setItem('audioEnabled', SMH.audioOn); syncOpts(); if (!SMH.audioOn && window.speechSynthesis) speechSynthesis.cancel(); };
    syncOpts();
    $('#menuOpen').onclick = () => { menu.classList.add('open'); body.style.overflow = 'hidden'; };
    const closeMenu = () => { menu.classList.remove('open'); body.style.overflow = ''; };
    $('#menuClose').onclick = closeMenu;
    menu.querySelectorAll('nav a').forEach(a => a.addEventListener('click', closeMenu));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

    const onScroll = () => { hdr.classList.toggle('solid', window.scrollY > 24); fab.classList.toggle('show', window.scrollY > 500); };
    const fab = document.createElement('button');
    fab.className = 'fab'; fab.setAttribute('aria-label', 'Наверх'); fab.innerHTML = '<i class="fa-solid fa-plane-up"></i>';
    fab.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    body.appendChild(fab);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

    const foot = document.createElement('footer');
    foot.className = 'foot';
    foot.innerHTML = `<div class="foot-in">
      <div class="flogo">${LOGO}<div><b>Симашкино</b><span>Международный аэропорт</span></div></div>
      <div class="foot-links"><a href="/tablo">Онлайн-табло</a><a href="/tablo?type=departure">Вылет</a><a href="/tablo?type=arrival">Прилёт</a><a href="/tablo?search=1">Поиск рейса</a><a href="/">Главная</a><a href="/admin.html">Управление</a></div>
      <div class="foot-note">Время на сайте — самарское (${SMH.TZ_LABEL}).<br>Аэропорт Симашкино является игровым аэропортом и никак не является официальным аэропортом города Самара. Использование рейсов из официального аэропорта Самары является частью игры — интереса к миру авиации.</div></div>`;
    body.appendChild(foot);

    SMH.loadBanners();
    SMH.startClock();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  };

  // ---------- Статус аэропорта и срочная информация ----------
  SMH.loadBanners = async function () {
    try {
      const st = await (await fetch('/api/airport-status')).json();
      const urg = await (await fetch('/api/urgent')).json();
      document.querySelectorAll('.banner').forEach(b => b.remove());
      const hdr = $('.hdr'); let anchor = hdr;
      const add = (cls, html) => { const d = document.createElement('div'); d.className = 'banner ' + cls; d.innerHTML = html; anchor.after(d); anchor = d; };
      if (st.status === 'closed') add('closed', '<i class="fa-solid fa-triangle-exclamation"></i> Аэропорт закрыт');
      if (urg.text) add('urgent', '<i class="fa-solid fa-circle-exclamation"></i> ' + SMH.esc(urg.text));
      document.querySelectorAll('[data-airport-status]').forEach(el => {
        el.textContent = st.status === 'closed' ? 'Аэропорт закрыт' : 'Аэропорт открыт';
        const dot = el.parentElement.querySelector('.dot'); if (dot) dot.classList.toggle('closed', st.status === 'closed');
      });
    } catch (e) { /* игнорируем */ }
  };

  // ---------- Подписки («колокольчик») ----------
  const FKEY = 'smh_follow';
  const getF = () => { try { return JSON.parse(localStorage.getItem(FKEY) || '{}'); } catch (e) { return {}; } };
  const setF = o => localStorage.setItem(FKEY, JSON.stringify(o));
  SMH.fkey = (type, id) => `${type}:${id}`;
  SMH.isFollowed = (type, id) => !!getF()[SMH.fkey(type, id)];
  SMH.toggleFollow = async function (type, id, text) {
    const f = getF(), k = SMH.fkey(type, id);
    if (f[k] !== undefined) { delete f[k]; setF(f); return false; }
    f[k] = text || ''; setF(f);
    if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) {} }
    return true;
  };
  SMH.toast = msg => {
    const t = document.createElement('div');
    t.style.cssText = 'position:fixed;left:16px;right:16px;bottom:64px;z-index:200;background:#0e1d3c;color:#fff;border-radius:12px;padding:14px 16px;font-size:14px;font-weight:600;box-shadow:0 8px 30px rgba(0,0,0,.3)';
    t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 6000);
  };
  SMH.checkFollowed = function (type, flights) {
    const f = getF(); let changed = false;
    flights.forEach(x => {
      const k = SMH.fkey(type, x.id);
      if (f[k] === undefined) return;
      if (f[k] !== x.statusText) {
        if (f[k] !== '') {
          const msg = `Рейс ${x.flightNumber} ${x.destination}: ${x.statusText}`;
          if ('Notification' in window && Notification.permission === 'granted') { try { new Notification('Аэропорт Симашкино', { body: msg, icon: '/icon-192.png' }); } catch (e) { SMH.toast(msg); } }
          else SMH.toast(msg);
        }
        f[k] = x.statusText; changed = true;
      }
    });
    if (changed) setF(f);
  };
  SMH.bellHTML = (type, f) => `<button class="bell${SMH.isFollowed(type, f.id) ? ' on' : ''}" data-bell="${SMH.esc(f.id)}" aria-label="Следить за рейсом"><i class="fa-${SMH.isFollowed(type, f.id) ? 'solid' : 'regular'} fa-bell"></i></button>`;
  SMH.bindBells = (root, type, byId) => {
    root.querySelectorAll('[data-bell]').forEach(b => b.addEventListener('click', async e => {
      e.stopPropagation(); e.preventDefault();
      const id = b.dataset.bell, f = byId(id);
      const on = await SMH.toggleFollow(type, id, f ? f.statusText : '');
      root.querySelectorAll(`[data-bell="${CSS.escape(id)}"]`).forEach(x => { x.classList.toggle('on', on); x.innerHTML = `<i class="fa-${on ? 'solid' : 'regular'} fa-bell"></i>`; x.classList.remove('pop'); void x.offsetWidth; x.classList.add('pop'); });
      SMH.toast(on ? 'Вы будете получать уведомления об изменении статуса рейса' : 'Уведомления отключены');
    }));
  };

  // ---------- Строка рейса ----------
  SMH.statusHTML = (f, cls) => `<div class="status ${cls || ''} ${f.statusKind === 'cancel' ? 'cancel' : ''} ${['checkin', 'boarding'].includes(f.statusKind) ? 'live' : ''}"><i class="${SMH.kindIcon(f.statusKind)}"></i><div>${SMH.esc(f.statusText)}${f.statusSub ? `<small>${SMH.esc(f.statusSub)}</small>` : ''}</div></div>`;

  SMH.rowHTML = function (f, type) {
    const sched = SMH.parse(f.scheduledDeparture), exp = SMH.parse(f.expectedDeparture);
    const moved = exp && sched && exp.getTime() !== sched.getTime() && f.statusKind !== 'cancel';
    const time = moved ? `<span class="old">${SMH.hhmm(sched)}</span><span class="new">${SMH.hhmm(exp)}</span>` : (f.status === 'cancelled' ? `<span class="old">${SMH.hhmm(sched)}</span>` : SMH.hhmm(sched));
    let gate = '', gateD = '';
    if (type === 'arrival') {
      const h = f.baggageBelt ? `<div class="belt"><i class="fa-solid fa-suitcase"></i><span>Лента<br>${SMH.esc(f.baggageBelt)}</span></div>` : '';
      gate = h; gateD = f.baggageBelt ? `<span class="gate">${SMH.esc(f.baggageBelt)}</span>` : '';
    } else {
      gate = f.boardingGate ? `<div class="gate">${SMH.esc(f.boardingGate)}</div>` : '';
      gateD = f.boardingGate ? `<span class="gate">${SMH.esc(f.boardingGate)}</span>` : '';
    }
    const city = `${SMH.esc(f.destination)}${f.iataCode ? `<span class="iata">${SMH.esc(f.iataCode)}</span>` : ''}`;
    return `<div class="row" data-id="${SMH.esc(f.id)}" data-hour="${(f.scheduledDeparture || '').slice(11, 13)}" data-href="/flight?id=${encodeURIComponent(f.id)}&type=${type}">
      <div class="c-time">${time}</div>
      <div class="c-main">
        <div class="city">${city}</div>
        <div class="fl">${SMH.airlineIcon(f.airline)}<span>${SMH.esc(f.flightNumber)}</span></div>
        ${SMH.statusHTML(f, 'status-m')}
      </div>
      <div class="c-side">${gate}${SMH.bellHTML(type, f)}</div>
      <div class="dcell d-dest"><span class="city">${city}</span></div>
      <div class="dcell d-fn">${SMH.esc(f.flightNumber)}</div>
      <div class="dcell d-air">${SMH.airlineIcon(f.airline)}<span>${SMH.esc(f.airline || '—')}</span></div>
      <div class="dcell d-term">${SMH.TERMINAL}</div>
      <div class="dcell d-gate">${gateD}</div>
      <div class="dcell d-status">${SMH.statusHTML(f)}</div>
      <div class="dcell d-bell">${SMH.bellHTML(type, f)}</div>
    </div>`;
  };

  // Группировка по часу (у первой группы заголовка нет — как на оригинале)
  SMH.groupedHTML = function (flights, type, opts) {
    opts = opts || {};
    let out = '', lastH = null, first = true;
    flights.forEach(f => {
      const h = (f.scheduledDeparture || '').slice(11, 13);
      if (opts.byDate) {
        if (f.flightDate !== lastH) { out += `<div class="hgroup date">${SMH.longDate(f.flightDate)}</div>`; lastH = f.flightDate; }
      } else if (h !== lastH) {
        if (!first) out += `<div class="hgroup" data-hour="${h}">${h}:00</div>`;
        lastH = h;
      }
      first = false;
      out += SMH.rowHTML(f, type);
    });
    return out;
  };

  // Плавное появление: нумеруем элементы, CSS задаёт задержку (--i). Вызываем только при действиях пользователя, а не при автообновлении.
  SMH.enter = (box) => {
    if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    box.classList.remove('enter'); void box.offsetWidth;
    [...box.children].slice(0, 16).forEach((el, i) => el.style.setProperty('--i', i));
    box.classList.add('enter');
  };

  SMH.bindRows = (root) => root.querySelectorAll('.row').forEach(r => r.addEventListener('click', () => { location.href = r.dataset.href; }));

  // ---------- Голосовые объявления (перенесено из старого табло) ----------
  const speechQueue = []; let speaking = false;
  function speak(text, lang) {
    if (!SMH.audioOn || !('speechSynthesis' in window)) return;
    speechQueue.push({ text, lang }); next();
  }
  function next() {
    if (speaking || !speechQueue.length) return;
    speaking = true;
    const { text, lang } = speechQueue.shift();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = lang === 'en-US' ? 0.85 : 0.9;
    u.onend = u.onerror = () => { speaking = false; setTimeout(next, 300); };
    speechSynthesis.speak(u);
  }
  const announced = {};
  function announce(f, kind) {
    const n = SMH.now(), mins = n.getUTCHours() * 60 + n.getUTCMinutes(), key = f.id + '-' + kind;
    if (announced[key] !== undefined && mins - announced[key] < 2) return;
    announced[key] = mins;
    const a = f.airline || '', fn = f.flightNumber || '', c = f.destination || '';
    const counters = (f.checkInCounters || '').replace(/[.,]/g, ' ').replace(/\s+/g, ' ');
    const gate = f.boardingGate || '', dt = f.expectedDeparture ? SMH.tm(f.expectedDeparture) : '';
    const T = {
      checkin: [`Уважаемые пассажиры! Начинается регистрация билетов и оформление багажа на рейс авиакомпании ${a}, ${fn}, вылетающих в ${c}. Приглашаем вас пройти к стойкам номер ${counters}.`, `Attention please! Check-in for ${a} flight ${fn} to ${c} is open now at check-in counter number ${counters}.`],
      checkin_completed: [`Уважаемые пассажиры! Закончилась регистрация билетов и оформление багажа на рейс авиакомпании ${a}, ${fn}, вылетающих в ${c}.`, `Attention please! Check-in for ${a} flight ${fn} to ${c} is finished.`],
      boarding: [`Уважаемые пассажиры! Начинается посадка на рейс авиакомпании ${a}, ${fn}, вылетающих в ${c}. Приглашаем вас пройти к выходу на посадку номер ${gate}.`, `Attention please! Boarding for ${a} flight ${fn} to ${c} is open now at gate number ${gate}.`],
      boarding_completed: [`Уважаемые пассажиры! Закончилась посадка на рейс авиакомпании ${a}, ${fn}, вылетающих в ${c}.`, `Attention please! Boarding for ${a} flight ${fn} to ${c} is finished.`],
      delayed: [`Внимание! К сведению пассажиров, вылетающих рейсом авиакомпании ${a} ${fn} в ${c}, вылет вашего рейса задерживается до ${dt}. От имени авиакомпании мы приносим свои извинения за доставленные неудобства!`, `Attention please! Information for ${a} flight ${fn} to ${c} has been delayed till ${dt}. On behalf of the airline, we apologise for the inconvenience.`],
      cancelled: [`Внимание! К сведению пассажиров, вылетающих рейсом авиакомпании ${a} ${fn} в ${c}, ваш рейс отменён. Просим вас обращаться в представительство авиакомпании за получением более подробной информации.`, `Attention please! ${a} flight ${fn} to ${c} has been cancelled! Please go to the ${a} office for more information.`],
      departed: [`Уважаемые пассажиры! Рейс авиакомпании ${a} ${fn} в ${c} вылетел.`, `${a} flight ${fn} to ${c} has departed.`],
      feeding: [`Уважаемые пассажиры! Для пассажиров рейса авиакомпании ${a} ${fn} в ${c} предоставляется питание.`, `Attention please! Meal service is provided for ${a} flight ${fn} to ${c}.`],
    }[kind];
    if (T) { speak(T[0], 'ru-RU'); speak(T[1], 'en-US'); }
  }
  SMH.audio = {
    // сравнение старого и нового списка (смена ручного статуса / новая задержка)
    diff(oldList, newList) {
      if (!oldList || !oldList.length) return;
      newList.forEach(f => {
        const o = oldList.find(x => x.id === f.id); if (!o) return;
        if (f.status !== o.status && f.status !== 'scheduled') announce(f, f.status);
        if (f.expectedDeparture && f.expectedDeparture !== o.expectedDeparture) {
          const e = SMH.parse(f.expectedDeparture), s = SMH.parse(f.scheduledDeparture);
          if (e > s) announce(f, 'delayed');
        }
      });
    },
    // объявления по расписанию регистрации/посадки (в минуту начала/окончания)
    schedule(list) {
      if (!SMH.audioOn) return;
      const n = SMH.now(), mins = n.getUTCHours() * 60 + n.getUTCMinutes(), today = SMH.dstr(n);
      list.forEach(f => {
        if (['departed', 'early_departed', 'cancelled'].includes(f.status)) return;
        [['checkInStart', 'checkin'], ['checkInEnd', 'checkin_completed'], ['boardingStart', 'boarding'], ['boardingEnd', 'boarding_completed']].forEach(([k, kind]) => {
          const t = SMH.parse(f[k]); if (!t || SMH.dstr(t) !== today) return;
          if (mins === t.getUTCHours() * 60 + t.getUTCMinutes()) announce(f, kind);
        });
      });
    },
  };
})();

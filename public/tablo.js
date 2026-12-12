/* Страница «Онлайн-табло» */
SMH.init();
(function () {
  const $ = SMH.$, qs = new URLSearchParams(location.search);
  let type = qs.get('type') === 'arrival' ? 'arrival' : 'departure';
  const today = () => SMH.dstr(SMH.now());
  let date = /^\d{4}-\d{2}-\d{2}$/.test(qs.get('date') || '') ? qs.get('date') : today();
  let fromHour = null;                // с какого часа показывать (для выбранной даты)
  let query = '';                     // поисковый запрос
  const data = { departure: [], arrival: [] }, old = {};

  $('#deskClock').innerHTML = SMH.clockBlock();

  // ----- Вылет / Прилёт -----
  function drawDirbox() {
    $('#dirbox').innerHTML = `<button data-t="departure" class="${type === 'departure' ? 'on' : ''}">${SMH.PLANE}<span>Вылет</span></button><button data-t="arrival" class="${type === 'arrival' ? 'on' : ''}">${SMH.PLANE_LAND}<span>Прилёт</span></button>`;
    $('#dirbox').querySelectorAll('button').forEach(b => b.onclick = () => { type = b.dataset.t; fromHour = null; drawDirbox(); sync(); load(); });
    $('#gateHead').textContent = type === 'arrival' ? 'Выдача багажа' : 'Выход';
  }

  // ----- Выбор даты -----
  const REL = { '-2': 'Позавчера', '-1': 'Вчера', '0': 'Сегодня', '1': 'Завтра', '2': 'Послезавтра' };
  function dateLabel(ds) {
    const diff = Math.round((new Date(ds) - new Date(today())) / 86400000);
    return (REL[diff] ? REL[diff] + ', ' : '') + SMH.longDate(ds);
  }
  function drawDates() {
    const t = today();
    $('#dateBtn').innerHTML = `${dateLabel(date)} <i class="fa-solid fa-chevron-down"></i>`;
    $('#dateList').innerHTML = [-2, -1, 0, 1, 2].map(d => { const ds = SMH.addDays(t, d); return `<button data-d="${ds}" class="${ds === date ? 'on' : ''}">${dateLabel(ds)}</button>`; }).join('');
    $('#dateList').querySelectorAll('button').forEach(b => b.onclick = () => { date = b.dataset.d; fromHour = null; closeSels(); sync(); });
  }
  // ----- Выбор часа (десктоп) -----
  function startHour() { return fromHour !== null ? fromHour : (date === today() ? SMH.now().getUTCHours() : 0); }
  function drawHours() {
    const h = startHour();
    $('#hourBtn').innerHTML = `${SMH.p2(h)}:00 <i class="fa-solid fa-chevron-down"></i>`;
    $('#hourList').innerHTML = Array.from({ length: 24 }, (_, i) => `<button data-h="${i}" class="${i === h ? 'on' : ''}">${SMH.p2(i)}:00</button>`).join('');
    $('#hourList').querySelectorAll('button').forEach(b => b.onclick = () => { fromHour = +b.dataset.h; closeSels(); sync(); window.scrollTo({ top: 0 }); });
  }
  function closeSels() { document.querySelectorAll('.sel').forEach(s => s.classList.remove('open')); }
  ['dateSel', 'hourSel'].forEach(id => $('#' + id + ' .sel-btn').onclick = e => { e.stopPropagation(); const s = $('#' + id), o = s.classList.contains('open'); closeSels(); if (!o) s.classList.add('open'); });
  document.addEventListener('click', closeSels);

  // ----- Поиск -----
  function setQuery(v, fromMob) {
    query = v.trim();
    if (fromMob !== true) $('#qMob').value = v; if (fromMob !== false) $('#qDesk').value = v;
    sync();
  }
  const openSearch = () => { $('#searchbar').classList.add('on'); $('#ctl').classList.add('hidden'); $('#qMob').focus(); };
  const closeSearch = () => { $('#searchbar').classList.remove('on'); $('#ctl').classList.remove('hidden'); setQuery(''); };
  $('#openSearch').onclick = openSearch; $('#closeSearch').onclick = closeSearch;
  $('#qMob').oninput = e => setQuery(e.target.value, true);
  $('#qDesk').oninput = e => setQuery(e.target.value, false);
  $('#clrMob').onclick = () => { setQuery(''); $('#qMob').focus(); };
  $('#goMob').onclick = () => { $('#qMob').blur(); };
  $('#qMob').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  if (qs.get('search')) { if (matchMedia('(max-width:899px)').matches) openSearch(); else $('#qDesk').focus(); }

  // ----- Отрисовка -----
  const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[\s-]+/g, '');
  function visible() {
    const all = data[type];
    if (query) {
      const q = norm(query);
      return all.filter(f => [f.flightNumber, f.destination, f.iataCode, f.airline, f.country].some(x => norm(x).includes(q)))
        .sort((a, b) => (a.scheduledDeparture || '').localeCompare(b.scheduledDeparture || ''));
    }
    const h = startHour(), from = new Date(`${date}T${SMH.p2(h)}:00:00Z`);
    return all.filter(f => f.flightDate === date && (date !== today() && fromHour === null || SMH.parse(f.expectedDeparture || f.scheduledDeparture) >= from))
      .sort((a, b) => (a.scheduledDeparture || '').localeCompare(b.scheduledDeparture || ''));
  }
  function sync() {
    drawDates(); drawHours();
    const list = visible(), box = $('#board');
    $('#prevBtn').classList.toggle('hidden', !!query || startHour() === 0);
    box.innerHTML = list.length
      ? SMH.groupedHTML(list, type, { byDate: !!query })
      : `<div class="empty"><i class="fa-solid fa-plane"></i>${query ? 'По запросу ничего не найдено' : 'Нет рейсов'}</div>`;
    SMH.bindRows(box); SMH.bindBells(box, type, id => data[type].find(f => f.id === id));
    updateStrip();
    const u = new URL(location.href); u.searchParams.set('type', type); u.searchParams.delete('search');
    if (date === today()) u.searchParams.delete('date'); else u.searchParams.set('date', date);
    history.replaceState(null, '', u);
  }
  $('#prevBtn').onclick = () => { fromHour = Math.max(0, startHour() - 3); sync(); };

  // ----- Полоса часов (мобильная): жирный — час вверху экрана, подчёркнуты видимые часы -----
  function updateStrip() {
    const rows = [...document.querySelectorAll('#board .row')];
    if (!rows.length || query) { $('#hours').classList.add('hidden'); return; }
    $('#hours').classList.remove('hidden');
    const vh = window.innerHeight, vis = new Set();
    rows.forEach(r => { const b = r.getBoundingClientRect(); if (b.bottom > 120 && b.top < vh - 40) vis.add(+r.dataset.hour); });
    const hrs = [...vis].sort((a, b) => a - b);
    const cur = hrs.length ? hrs[0] : startHour();
    const lo = Math.max(0, Math.min(cur - 3, 17)), items = [];
    for (let h = lo; h < lo + 7; h++) items.push(`<span data-h="${h}" class="${h === cur ? 'cur' : ''} ${vis.has(h) && h !== cur ? 'vis' : ''}">${h}<small>:00</small></span>`);
    $('#hoursIn').innerHTML = items.join('');
    $('#hoursIn').querySelectorAll('span').forEach(s => s.onclick = () => {
      const h = +s.dataset.h, g = document.querySelector(`#board [data-hour="${SMH.p2(h)}"]`);
      if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); else { fromHour = h; sync(); }
    });
  }
  window.addEventListener('scroll', updateStrip, { passive: true });

  // ----- Загрузка -----
  async function load() {
    try {
      await SMH.loadAirlines();
      const t = type, fresh = await SMH.fetchFlights(t);
      SMH.audio.diff(old[t], fresh); old[t] = fresh; data[t] = fresh;
      SMH.audio.schedule(fresh); SMH.checkFollowed(t, fresh);
      if (t === type) { const y = window.scrollY; sync(); window.scrollTo(0, y); }
    } catch (e) { console.error(e); $('#board').innerHTML = '<div class="empty"><i class="fa-solid fa-plane"></i>Не удалось загрузить рейсы</div>'; }
  }
  drawDirbox(); sync(); load();
  setInterval(load, 30000);
})();

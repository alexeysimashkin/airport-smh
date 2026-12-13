/* Страница рейса */
SMH.init();
(function () {
  const qs = new URLSearchParams(location.search);
  const id = qs.get('id'), type = qs.get('type') === 'arrival' ? 'arrival' : 'departure';
  const root = SMH.$('#flightRoot');
  let flight = null;

  function dateBlock(label, iso, red, cls) {
    return `<div><div class="k">${label}</div><div class="v ${red ? 'red' : ''}">${iso ? SMH.tm(iso) : '—'}</div></div>`;
  }

  function render(f) {
    const dep = type === 'departure';
    const today = SMH.dstr(SMH.now());
    const backHref = `/tablo?type=${type}` + (f.flightDate && f.flightDate !== today ? `&date=${f.flightDate}` : '');
    const sched = SMH.parse(f.scheduledDeparture), exp = SMH.parse(f.expectedDeparture);
    const moved = exp && sched && exp.getTime() !== sched.getTime();
    const word = dep ? 'вылета' : 'прилёта';
    const countryFlag = f.countryFlag ? `<img src="https://flagcdn.com/w40/${f.countryFlag}.png" alt="" onerror="this.remove()">` : '';
    const logo = SMH.logoOf(f.airline);
    const doneCI = ['checkin_completed', 'boarding', 'boarding_completed', 'departed', 'early_departed'].includes(f.computedStatus);
    const doneB = ['boarding_completed', 'departed', 'early_departed'].includes(f.computedStatus);
    document.title = `Рейс ${f.flightNumber} — ${f.destination} — Аэропорт Симашкино`;

    root.innerHTML = `
    <section class="fl-hero">
      <a class="fl-back" href="${backHref}"><i class="fa-solid fa-arrow-left"></i> Вернуться к табло</a>
      <div class="crumbs"><a href="/">Главная</a><span class="sep">›</span><a href="/tablo">Онлайн-табло</a><span class="sep">›</span><span>Рейс ${SMH.esc(f.flightNumber)}</span></div>
      <div class="fl-title">
        <div class="sub">Рейс ${SMH.esc(f.flightNumber)}, выполняет <a href="/tablo?q=${encodeURIComponent(f.airline)}">${SMH.esc(f.airline || '—')} ›</a></div>
        <h1>${SMH.esc(f.destination)}${f.iataCode ? `<span class="iata">${SMH.esc(f.iataCode)}</span>` : ''}</h1>
        ${f.country ? `<div class="fl-country">${countryFlag}<span>${SMH.esc(f.country)}</span></div>` : ''}
        ${f.airportName ? `<div class="fl-airport">${SMH.esc(f.airportName)}</div>` : ''}
      </div>
      <div class="fl-status"><i class="${SMH.kindIcon(f.statusKind)}"></i>${SMH.esc(f.statusText)}</div>
      <div class="fl-airline">
        <div class="big">${logo ? `<img src="${SMH.esc(logo)}" alt="" onerror="this.outerHTML='${SMH.esc(SMH.initials(f.airline))}'">` : SMH.esc(SMH.initials(f.airline))}</div>
        <div class="who">Рейс выполняет:<a href="/tablo?q=${encodeURIComponent(f.airline)}">${SMH.esc(f.airline || '—')} ›</a></div>
      </div>
    </section>

    <div class="fl-grid">
      <div class="m-full"><div class="k">Дата ${word}<br>по расписанию</div><div class="v">${SMH.longDate(f.scheduledDeparture.slice(0, 10))}</div></div>
      <div><div class="k">Время ${word}<br>по расписанию</div><div class="v">${SMH.tm(f.scheduledDeparture)}<small>(${SMH.TZ_LABEL})</small></div></div>
      <div><div class="k">Ожидаемое время<br>${word}</div><div class="v ${moved ? 'red' : ''}">${SMH.hhmm(exp || sched)}<small>(${SMH.TZ_LABEL})</small></div>${moved ? `<div class="dsub red">${SMH.longDate(f.expectedDeparture.slice(0, 10))}</div>` : ''}</div>
      ${dep ? `
      <div><div class="gatebox"><div class="k">Выход</div><div class="v">${SMH.esc(f.boardingGate || '—')}</div></div></div>
      <div><div class="k">Терминал</div><div class="v">${SMH.TERMINAL}</div></div>` : `
      <div><div class="k">Выдача багажа</div><div class="v">${SMH.esc(f.baggageBelt || '—')}</div></div>
      <div><div class="k">Терминал</div><div class="v">${SMH.TERMINAL}</div></div>`}
      ${dep ? `
      <div><div class="k">Начало<br>регистрации</div><div class="v">${SMH.tm(f.checkInStart)}</div>${f.checkInStart ? `<div class="dsub">${SMH.longDate(f.checkInStart.slice(0, 10))}</div>` : ''}</div>
      <div><div class="k">Завершение<br>регистрации</div><div class="v">${SMH.tm(f.checkInEnd)}</div>${f.checkInEnd ? `<div class="dsub">${SMH.longDate(f.checkInEnd.slice(0, 10))}</div>` : ''}</div>
      <div class="m-full"><div class="k">Стойки регистрации</div><div class="v">${SMH.esc(f.checkInCounters || '—')}</div></div>` : ''}
      <div class="m-full"><div class="k">Рейс</div><div class="v" style="font-size:22px">${SMH.esc(f.flightNumber)}</div></div>
    </div>

    <div class="fl-actions">
      <button class="btn dark" id="followBtn"><i class="fa-regular fa-bell"></i> <span>Получать уведомления</span></button>
      <button class="btn light" id="shareBtn"><i class="fa-solid fa-share-nodes"></i> Поделиться страницей</button>
      <a class="btn light" href="${backHref}"><i class="fa-solid fa-arrow-left"></i> Вернуться к табло</a>
    </div>

    ${dep ? `<div class="fl-info"><h2>Информация о рейсе</h2><div class="timeline">
      <div class="tl ${doneCI ? 'done' : ''}"><span class="dotp"></span><div><div class="tt">${SMH.tm(f.checkInStart)}</div><div class="tl-l">Начало регистрации${f.checkInCounters ? ' • стойки ' + SMH.esc(f.checkInCounters) : ''}</div></div></div>
      <div class="tl ${doneCI && f.checkInEnd && SMH.parse(f.checkInEnd) < SMH.now() ? 'done' : ''}"><span class="dotp"></span><div><div class="tt">${SMH.tm(f.checkInEnd)}</div><div class="tl-l">Окончание регистрации</div></div></div>
      <div class="tl ${doneB || f.computedStatus === 'boarding' ? 'done' : ''}"><span class="dotp"></span><div><div class="tt">${SMH.tm(f.boardingStart)}</div><div class="tl-l">Начало посадки${f.boardingGate ? ' • выход ' + SMH.esc(f.boardingGate) : ''}</div></div></div>
      <div class="tl ${doneB ? 'done' : ''}"><span class="dotp"></span><div><div class="tt">${SMH.tm(f.boardingEnd)}</div><div class="tl-l">Окончание посадки</div></div></div>
    </div></div>` : ''}`;

    const fb = SMH.$('#followBtn');
    const paint = on => { fb.classList.toggle('on', on); fb.innerHTML = `<i class="fa-${on ? 'solid' : 'regular'} fa-bell"></i> <span>${on ? 'Уведомления включены' : 'Получать уведомления'}</span>`; };
    paint(SMH.isFollowed(type, f.id));
    fb.onclick = async () => { const on = await SMH.toggleFollow(type, f.id, f.statusText); paint(on); SMH.toast(on ? 'Вы будете получать уведомления об изменении статуса' : 'Уведомления отключены'); };
    SMH.$('#shareBtn').onclick = () => {
      const url = location.href, text = `✈️ Рейс ${f.flightNumber} — ${f.destination}${f.iataCode ? ' (' + f.iataCode + ')' : ''}\n🕐 ${SMH.tm(f.scheduledDeparture)} (${SMH.TZ_LABEL})\n📌 ${f.statusText}`;
      if (navigator.share) navigator.share({ title: 'Рейс ' + f.flightNumber, text, url }).catch(() => {});
      else navigator.clipboard.writeText(text + '\n' + url).then(() => SMH.toast('Информация скопирована'));
    };
  }

  async function load() {
    try {
      await SMH.loadAirlines();
      const r = await fetch(`/api/flights/${encodeURIComponent(id)}?type=${type}`);
      if (!r.ok) throw new Error('404');
      const fresh = await r.json();
      SMH.audio.diff(flight ? [flight] : [], [fresh]);
      const first = !flight; flight = fresh;
      SMH.checkFollowed(type, [fresh]);
      if (first || JSON.stringify(fresh) !== JSON.stringify(window.__last)) { window.__last = fresh; render(fresh); }
    } catch (e) {
      root.innerHTML = '<div class="empty" style="padding-top:80px"><i class="fa-solid fa-plane"></i>Рейс не найден<br><br><a class="btn dark" href="/tablo" style="display:inline-flex;padding:14px 22px">К онлайн-табло</a></div>';
    }
  }
  load(); setInterval(load, 30000);
})();

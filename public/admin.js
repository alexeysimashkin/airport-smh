// ============ ГЛОБАЛЬНЫЕ ============
let flightsDep = [];
let airlinesList = [];
let editingId = null;
let editingAirlineId = null;
let showDepartedAdmin = true; // В админке по умолчанию показываем все
let ftype = 'departure';       // какой список редактируем: вылет / прилёт
let routines = [];
let editingRoutineId = null;
const ROUTINES_API = '/api/routines';
const DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const STATUS_OPTS = {
  departure: [['scheduled', 'По расписанию'], ['checkin', 'Регистрация'], ['checkin_completed', 'Регистрация окончена'], ['boarding', 'Посадка'], ['boarding_completed', 'Посадка окончена'], ['delayed', 'Задержан'], ['early_departed', 'Вылетел ранее'], ['feeding', 'Предоставление питания'], ['suspended', 'Приостановлено'], ['cancelled', 'Отменён'], ['departed', 'Вылетел']],
  arrival: [['scheduled', 'По расписанию'], ['arrived', 'Совершил посадку'], ['suspended', 'Приостановлено'], ['cancelled', 'Отменён']]
};

const API = '/api/flights';
const AIRLINES_API = '/api/airlines';
const ADMIN_PASSWORD = 'J6NBVCH71910';

const $ = id => document.getElementById(id);

// ============ АВТОРИЗАЦИЯ ============
const loginOverlay = $('loginOverlay');
const adminContent = $('adminContent');
const loginPassword = $('loginPassword');
const loginBtn = $('loginBtn');
const loginError = $('loginError');

if (sessionStorage.getItem('adminAuth') === 'true') {
  loginOverlay.style.display = 'none';
  adminContent.style.display = 'block';
  initAdmin();
}

function tryLogin() {
  const pass = loginPassword.value;
  if (pass === ADMIN_PASSWORD) {
    sessionStorage.setItem('adminAuth', 'true');
    loginOverlay.style.display = 'none';
    adminContent.style.display = 'block';
    loginError.textContent = '';
    initAdmin();
  } else {
    loginError.textContent = '❌ Неверный пароль. Попробуйте снова.';
    loginPassword.value = '';
    loginPassword.focus();
    const box = document.querySelector('.login-box');
    box.classList.add('shake');
    setTimeout(() => box.classList.remove('shake'), 400);
  }
}

loginBtn.addEventListener('click', tryLogin);
loginPassword.addEventListener('keydown', e => {
  if (e.key === 'Enter') tryLogin();
});

// ============ ИНИЦИАЛИЗАЦИЯ ============
function initAdmin() {
  setupThemeToggle();
  setupTabs();
  setupButtons();
  loadAirportStatus();
  loadAllFlights();
  loadUrgent();
  loadAirlines();
  loadRoutines();
  setupFlightTypeUI();
  setupGeoAndPeriod();
}

// ============ ТЁМНАЯ ТЕМА ============
function setupThemeToggle() {
  const themeToggle = $('themeToggle');
  if (!themeToggle) return;
  const savedTheme = localStorage.getItem('theme') || 'light';
  if (savedTheme === 'dark') {
    document.body.classList.add('dark');
    themeToggle.textContent = '☀️';
  }
  themeToggle.addEventListener('click', () => {
    const isDark = document.body.classList.toggle('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    themeToggle.textContent = isDark ? '☀️' : '🌙';
  });
}

// ============ ФОРМАТИРОВАНИЕ ============
// Время в базе — самарское (UTC+4), строка вида 2026-12-12T17:30:00. Показываем как есть, без пересчёта поясов.
function fmtTm(s) {
  const m = String(s || '').match(/T(\d{2}:\d{2})/);
  return m ? m[1] : '—';
}

function fmtDt(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}, ${m[4]}` : '—';
}

// ============ ПЕРЕКЛЮЧЕНИЕ СЕКЦИЙ ============
function setupTabs() {
  document.querySelectorAll('.main-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.main-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const section = btn.dataset.section;
      $('section-flights').style.display = section === 'flights' ? '' : 'none';
      $('section-routines').style.display = section === 'routines' ? '' : 'none';
      $('section-airlines').style.display = section === 'airlines' ? '' : 'none';
      $('section-settings').style.display = section === 'settings' ? '' : 'none';
      if (section === 'flights') loadAllFlights();
      if (section === 'routines') loadRoutines();
      if (section === 'airlines') loadAirlines();
      if (section === 'settings') loadUrgent();
    });
  });
}

// ============ АЭРОПОРТ ============
async function loadAirportStatus() {
  try {
    const r = await fetch('/api/airport-status');
    const data = await r.json();
    if (data.status === 'closed') {
      $('btnAirportClosed').style.display = 'none';
      $('btnAirportOpen').style.display = 'flex';
    } else {
      $('btnAirportOpen').style.display = 'none';
      $('btnAirportClosed').style.display = 'flex';
    }
  } catch(e) {}
}

async function setAirportStatus(status) {
  await fetch('/api/airport-status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  loadAirportStatus();
}

// ============ СРОЧНАЯ ИНФОРМАЦИЯ ============
async function loadUrgent() {
  try {
    const r = await fetch('/api/urgent');
    const data = await r.json();
    if (data.text) {
      $('urgentInput').value = data.text;
      $('btnUrgentDelete').style.display = 'flex';
    } else {
      $('urgentInput').value = '';
      $('btnUrgentDelete').style.display = 'none';
    }
  } catch(e) {}
}

// ============ НАСТРОЙКА КНОПОК ============
function setupButtons() {
  $('btnAirportClosed').addEventListener('click', () => setAirportStatus('closed'));
  $('btnAirportOpen').addEventListener('click', () => setAirportStatus('open'));

  $('btnUrgentSave').addEventListener('click', async () => {
    const text = $('urgentInput').value.trim();
    if (!text) return;
    await fetch('/api/urgent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    loadUrgent();
  });

  $('btnUrgentDelete').addEventListener('click', async () => {
    await fetch('/api/urgent', { method: 'DELETE' });
    loadUrgent();
  });

  $('btnDeleteOldFlights').addEventListener('click', async () => {
    if (!confirm('Удалить прошлые рейсы без статуса «Вылетел»?')) return;
    try {
      const r = await fetch('/api/old-flights', { method: 'DELETE' });
      const data = await r.json();
      alert(`Удалено: ${data.deleted}. Оставлено: ${data.kept}.`);
      loadAllFlights();
    } catch(e) { alert('Ошибка'); }
  });

  $('addFlightDep').addEventListener('click', () => {
    editingId = null;
    $('formTitleDep').textContent = 'Новый рейс';
    $('flightFormInnerDep').reset();
    $('flightIdDep').value = '';
    $('statusDep').value = 'scheduled';
    resetFormExtras();
    $('flightFormDep').style.display = 'block';
  });

  $('cancelFormDep').addEventListener('click', () => { $('flightFormDep').style.display = 'none'; });

  $('flightFormInnerDep').addEventListener('submit', async (e) => {
    e.preventDefault();

    // --- регулярный рейс: создаём шаблон, а рейсы система создаст сама ---
    if (!editingId && $('periodicDep').checked) {
      const days = getDays('daysDep');
      if (!days.length) return alert('Выберите хотя бы один день недели');
      if (!$('periodTimeDep').value) return alert('Укажите время рейса');
      const r = await fetch(ROUTINES_API, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: ftype, flightNumber: $('flightNumberDep').value.trim(), airline: $('airlineDep').value,
          destination: $('destinationDep').value.trim(), iataCode: $('iataCodeDep').value.toUpperCase(),
          country: $('countryDep').value.trim(), time: $('periodTimeDep').value, days,
          dateFrom: $('periodFromDep').value || null, dateTo: $('periodToDep').value || null
        })
      });
      if (!r.ok) { const d = await r.json().catch(() => ({})); return alert(d.error || 'Не удалось сохранить'); }
      $('flightFormDep').style.display = 'none';
      alert('Регулярный рейс сохранён. Рейсы появятся на сегодня и 2 следующих дня; управлять им можно во вкладке «Расписание».');
      loadAllFlights(); loadRoutines();
      return;
    }

    const body = {
      flightNumber: $('flightNumberDep').value,
      airline: $('airlineDep').value,
      destination: $('destinationDep').value,
      iataCode: $('iataCodeDep').value.toUpperCase(),
      country: $('countryDep').value.trim(),
      baggageBelt: $('baggageBeltDep').value,
      scheduledDeparture: $('scheduledDepartureDep').value ? $('scheduledDepartureDep').value + ':00' : null,
      expectedDeparture: $('expectedDepartureDep').value ? $('expectedDepartureDep').value + ':00' : null,
      checkInStart: $('checkInStartDep').value ? $('checkInStartDep').value + ':00' : null,
      checkInEnd: $('checkInEndDep').value ? $('checkInEndDep').value + ':00' : null,
      checkInCounters: $('checkInCountersDep').value,
      boardingStart: $('boardingStartDep').value ? $('boardingStartDep').value + ':00' : null,
      boardingEnd: $('boardingEndDep').value ? $('boardingEndDep').value + ':00' : null,
      boardingGate: $('boardingGateDep').value,
      status: $('statusDep').value
    };
    const url = editingId ? `${API}/${editingId}?type=${ftype}` : `${API}?type=${ftype}`;
    await fetch(url, {
      method: editingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    $('flightFormDep').style.display = 'none';
    editingId = null;
    loadAllFlights();
  });

  $('addAirlineBtn').addEventListener('click', () => {
    editingAirlineId = null;
    $('airlineFormTitle').textContent = 'Новая авиакомпания';
    $('airlineFormInner').reset();
    $('airlineId').value = '';
    $('airlineForm').style.display = 'block';
  });

  $('cancelAirlineForm').addEventListener('click', () => { $('airlineForm').style.display = 'none'; });

  $('airlineFormInner').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      name: $('airlineName').value.trim(),
      logo: $('airlineLogo').value.trim()
    };
    const url = editingAirlineId ? `${AIRLINES_API}/${editingAirlineId}` : AIRLINES_API;
    await fetch(url, {
      method: editingAirlineId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    $('airlineForm').style.display = 'none';
    editingAirlineId = null;
    loadAirlines();
  });

  // ============ КНОПКА ПОКАЗАТЬ/СКРЫТЬ ВЫЛЕТЕВШИЕ ============
  const toggleBtn = $('toggleDepartedAdmin');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      showDepartedAdmin = !showDepartedAdmin;
      toggleBtn.classList.toggle('active', !showDepartedAdmin);
      toggleBtn.innerHTML = showDepartedAdmin
        ? '<i class="fas fa-eye-slash"></i> Скрыть вылетевшие'
        : '<i class="fas fa-eye"></i> Показать вылетевшие';
      renderAdminFlightsList();
    });
  }
}

// ============ РЕЙСЫ ============
async function loadAllFlights() {
  try {
    const r = await fetch(`${API}?type=${ftype}&showDeparted=true`);
    flightsDep = await r.json();
    renderAdminFlightsList();
  } catch (e) { console.log(e); }
}

function getTagClass(f) {
  if (f.status === 'cancelled') return 'tag-cancel';
  if (f.status === 'departed' || f.status === 'early_departed') return 'tag-departed';
  if (f.status === 'suspended') return 'tag-suspended';
  if (f.computedStatus === 'early') return 'tag-early';
  if (f.computedStatus === 'checkin') return 'tag-checkin';
  if (f.computedStatus === 'checkin_completed') return 'tag-checkin-end';
  if (f.computedStatus === 'boarding') return 'tag-boarding';
  if (f.computedStatus === 'boarding_completed') return 'tag-boarding-end';
  if (f.computedStatus === 'delayed') return 'tag-delay';
  return 'tag-ok';
}

function renderAdminFlightsList() {
  const list = $('adminFlightsListDep');
  const filtered = showDepartedAdmin
    ? flightsDep
    : flightsDep.filter(f => f.status !== 'departed' && f.status !== 'early_departed');

  if (!filtered.length) {
    list.innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:20px;">Нет рейсов</p>';
    return;
  }
  list.innerHTML = filtered.map(f => `
    <div class="admin-row">
      <div class="admin-row-info">
        <span class="admin-row-number">${f.flightNumber}</span>
        <span class="admin-row-route">${f.destination} (${f.iataCode || ''})</span>
        <span class="admin-row-route">${f.airline}${f.country ? ' • ' + f.country : ''}</span>
        <span class="admin-row-route">${fmtDt(f.scheduledDeparture)}</span>
        <span class="status-tag ${getTagClass(f)}" style="font-size:10px;">${(f.statusText || '').replace(/\n/g,' ')}</span>
        ${f.routineId ? '<span class="badge-routine" title="Создан из постоянного рейса">↻ регулярный</span>' : ''}
      </div>
      <div class="admin-row-actions">
        <button class="btn-icon" onclick="editFlightDep('${f.id}')"><i class="fas fa-pen"></i></button>
        <button class="btn-icon danger" onclick="deleteFlightDep('${f.id}')"><i class="fas fa-trash"></i></button>
      </div>
    </div>
  `).join('');
}

window.editFlightDep = function(id) {
  const f = flightsDep.find(x => x.id === id);
  if (!f) return;
  editingId = id;
  $('formTitleDep').textContent = 'Редактировать рейс';
  $('flightIdDep').value = f.id;
  $('flightNumberDep').value = f.flightNumber;
  $('airlineDep').value = f.airline;
  $('destinationDep').value = f.destination;
  $('iataCodeDep').value = f.iataCode || '';
  $('scheduledDepartureDep').value = f.scheduledDeparture ? f.scheduledDeparture.slice(0, 16) : '';
  $('expectedDepartureDep').value = f.expectedDeparture ? f.expectedDeparture.slice(0, 16) : '';
  $('checkInStartDep').value = f.checkInStart ? f.checkInStart.slice(0, 16) : '';
  $('checkInEndDep').value = f.checkInEnd ? f.checkInEnd.slice(0, 16) : '';
  $('checkInCountersDep').value = f.checkInCounters || '';
  $('boardingStartDep').value = f.boardingStart ? f.boardingStart.slice(0, 16) : '';
  $('boardingEndDep').value = f.boardingEnd ? f.boardingEnd.slice(0, 16) : '';
  $('boardingGateDep').value = f.boardingGate || '';
  resetFormExtras();
  $('statusDep').value = f.status;
  $('countryDep').value = f.country || '';
  $('countryDep').dataset.manual = f.country ? '1' : '';
  $('iataCodeDep').dataset.manual = f.iataCode ? '1' : '';
  $('baggageBeltDep').value = f.baggageBelt || '';
  $('periodBoxDep').style.display = 'none';
  $('flightFormDep').style.display = 'block';
  $('flightFormDep').scrollIntoView({ behavior: 'smooth' });
};

window.deleteFlightDep = async function(id) {
  if (!confirm('Удалить рейс?')) return;
  await fetch(`${API}/${id}?type=${ftype}`, { method: 'DELETE' });
  loadAllFlights();
};

// ============ АВИАКОМПАНИИ ============
async function loadAirlines() {
  try {
    const r = await fetch(AIRLINES_API);
    airlinesList = await r.json();
    renderAirlinesList();
    renderAirlineSelects();
  } catch (e) { airlinesList = []; }
}

function renderAirlinesList() {
  const list = $('airlinesList');
  if (!airlinesList.length) {
    list.innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:20px;">Нет авиакомпаний</p>';
    return;
  }
  list.innerHTML = airlinesList.map(a => `
    <div class="admin-row">
      <div class="admin-row-info">
        ${a.logo ? `<img src="${a.logo}" alt="${a.name}" class="airline-logo-preview" onerror="this.style.display='none'">` : ''}
        <span class="admin-row-number">${a.name}</span>
        <span class="admin-row-route" style="font-size:12px;color:var(--gray-400);word-break:break-all;">${a.logo || '—'}</span>
      </div>
      <div class="admin-row-actions">
        <button class="btn-icon" onclick="editAirline('${a.id}')"><i class="fas fa-pen"></i></button>
        <button class="btn-icon danger" onclick="deleteAirline('${a.id}')"><i class="fas fa-trash"></i></button>
      </div>
    </div>
  `).join('');
}

function renderAirlineSelects() {
  const options = airlinesList.map(a => `<option value="${a.name}">${a.name}</option>`).join('');
  $('airlineDep').innerHTML = '<option value="">— Выберите —</option>' + options;
  $('routineAirline').innerHTML = '<option value="">— Выберите —</option>' + options;
}

window.editAirline = function(id) {
  const a = airlinesList.find(x => x.id === id);
  if (!a) return;
  editingAirlineId = id;
  $('airlineFormTitle').textContent = 'Редактировать авиакомпанию';
  $('airlineId').value = a.id;
  $('airlineName').value = a.name;
  $('airlineLogo').value = a.logo || '';
  $('airlineForm').style.display = 'block';
  $('airlineForm').scrollIntoView({ behavior: 'smooth' });
};

window.deleteAirline = async function(id) {
  if (!confirm('Удалить авиакомпанию?')) return;
  await fetch(`${AIRLINES_API}/${id}`, { method: 'DELETE' });
  loadAirlines();
};

// ============ ТИП РЕЙСОВ: ВЫЛЕТ / ПРИЛЁТ ============

function applyFlightType() {
  const arr = ftype === 'arrival';
  document.querySelectorAll('#flightFormDep .dep-only').forEach(el => el.style.display = arr ? 'none' : '');
  document.querySelectorAll('#flightFormDep .arr-only').forEach(el => el.style.display = arr ? '' : 'none');
  $('lblSched').textContent = arr ? 'Прилёт по расписанию' : 'Вылет по расписанию';
  $('lblExp').textContent = arr ? 'Ожидаемый прилёт' : 'Ожидаемый вылет';
  $('statusDep').innerHTML = STATUS_OPTS[ftype].map(o => `<option value="${o[0]}">${o[1]}</option>`).join('');
  $('btnDeleteOldFlights').style.display = arr ? 'none' : '';
  togglePeriodic();
}

function setupFlightTypeUI() {
  document.querySelectorAll('#typeSwitch button').forEach(b => b.addEventListener('click', () => {
    ftype = b.dataset.ftype;
    document.querySelectorAll('#typeSwitch button').forEach(x => x.classList.toggle('active', x === b));
    $('flightFormDep').style.display = 'none'; editingId = null;
    applyFlightType(); loadAllFlights();
  }));
  applyFlightType();
}

// ============ СТРАНА ПО ГОРОДУ + ПЕРИОДИЧНОСТЬ ============
function bindGeo(cityId, iataId, countryId) {
  const city = $(cityId), iata = $(iataId), country = $(countryId);
  country.addEventListener('input', () => { country.dataset.manual = country.value ? '1' : ''; });
  iata.addEventListener('input', () => { iata.dataset.manual = iata.value ? '1' : ''; });
  const run = () => {
    const g = SMHGeo.detect(city.value, iata.dataset.manual ? iata.value : '');
    if (!g) { if (!country.dataset.manual) country.value = ''; return; }
    if (!country.dataset.manual) country.value = g.country;
    if (!iata.dataset.manual) iata.value = g.iata;
  };
  city.addEventListener('input', run);
  city.addEventListener('change', run);
  iata.addEventListener('blur', run);
}

function daysHTML(prefix, checked) {
  return DAY_NAMES.map((n, i) => `<label><input type="checkbox" data-day="${i + 1}" ${(checked || [1, 2, 3, 4, 5, 6, 7]).includes(i + 1) ? 'checked' : ''}>${n}</label>`).join('');
}
function getDays(boxId) { return [...document.querySelectorAll(`#${boxId} input:checked`)].map(i => +i.dataset.day); }
function setDays(boxId, days) { $(boxId).innerHTML = daysHTML(boxId, days); }

function togglePeriodic() {
  const on = $('periodicDep').checked && !editingId;
  $('periodFieldsDep').style.display = on ? '' : 'none';
  document.querySelectorAll('#flightFormDep .once-only').forEach(el => { el.style.display = on ? 'none' : (el.classList.contains('dep-only') && ftype === 'arrival' ? 'none' : ''); });
  $('scheduledDepartureDep').required = !on;
  $('periodTimeDep').required = on;
}

function resetFormExtras() {
  $('periodicDep').checked = false;
  $('periodBoxDep').style.display = editingId ? 'none' : '';
  $('countryDep').value = ''; $('countryDep').dataset.manual = '';
  $('iataCodeDep').dataset.manual = '';
  $('baggageBeltDep').value = '';
  setDays('daysDep');
  $('periodTimeDep').value = ''; $('periodFromDep').value = ''; $('periodToDep').value = '';
  applyFlightType();
}

function setupGeoAndPeriod() {
  $('citiesList').innerHTML = SMHGeo.allCities().map(c => `<option value="${c}">`).join('');
  bindGeo('destinationDep', 'iataCodeDep', 'countryDep');
  bindGeo('routineDest', 'routineIata', 'routineCountry');
  setDays('daysDep'); setDays('daysR');
  $('periodicDep').addEventListener('change', togglePeriodic);
  // при выборе даты рейса подставляем время и дату «с» для удобства
  $('periodTimeDep').addEventListener('change', () => {});
  setupRoutinesUI();
}

// ============ РАСПИСАНИЕ (ПОСТОЯННЫЕ РЕЙСЫ) ============
async function loadRoutines() {
  try {
    const r = await fetch(ROUTINES_API);
    routines = await r.json();
    renderRoutines();
  } catch (e) { console.log(e); }
}

function daysLabel(days) {
  if (days.length === 7) return 'Ежедневно';
  return days.map(d => DAY_NAMES[d - 1]).join(', ');
}
function fmtDateRu(ds) { const m = String(ds || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; }
function periodLabel(r) {
  if (!r.dateFrom && !r.dateTo) return 'бессрочно';
  return [r.dateFrom ? 'с ' + fmtDateRu(r.dateFrom) : '', r.dateTo ? 'по ' + fmtDateRu(r.dateTo) : ''].filter(Boolean).join(' ');
}

function renderRoutines() {
  const list = $('routinesList');
  if (!routines.length) { list.innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:20px;">Нет постоянных рейсов</p>'; return; }
  list.innerHTML = routines.map(r => `
    <div class="admin-row" style="${r.active ? '' : 'opacity:.55;'}">
      <div class="admin-row-info">
        <span class="admin-row-number">${r.flightNumber}</span>
        <span class="admin-row-route">${r.destination}${r.iataCode ? ' (' + r.iataCode + ')' : ''}${r.country ? ' • ' + r.country : ''}</span>
        <span class="admin-row-route">${r.airline || ''}</span>
        <span class="admin-row-route"><b>${r.time}</b> • ${daysLabel(r.days)} • ${periodLabel(r)}</span>
        <span class="badge-routine">${r.type === 'arrival' ? 'прилёт' : 'вылет'}</span>
        ${r.active ? '' : '<span class="badge-routine badge-off">отключён</span>'}
      </div>
      <div class="admin-row-actions">
        <button class="btn-icon" title="${r.active ? 'Отключить' : 'Включить'}" onclick="toggleRoutine('${r.id}')"><i class="fas ${r.active ? 'fa-pause' : 'fa-play'}"></i></button>
        <button class="btn-icon" onclick="editRoutine('${r.id}')"><i class="fas fa-pen"></i></button>
        <button class="btn-icon danger" onclick="deleteRoutine('${r.id}')"><i class="fas fa-trash"></i></button>
      </div>
    </div>`).join('');
}

function setupRoutinesUI() {
  $('addRoutineBtn').addEventListener('click', () => {
    editingRoutineId = null;
    $('routineFormTitle').textContent = 'Новый постоянный рейс';
    $('routineFormInner').reset();
    ['routineCountry', 'routineIata'].forEach(id => $(id).dataset.manual = '');
    $('routineType').value = 'departure'; $('routineActive').checked = true;
    setDays('daysR');
    $('routineForm').style.display = 'block';
    $('routineForm').scrollIntoView({ behavior: 'smooth' });
  });
  $('cancelRoutine').addEventListener('click', () => { $('routineForm').style.display = 'none'; });
  $('routineFormInner').addEventListener('submit', async (e) => {
    e.preventDefault();
    const days = getDays('daysR');
    if (!days.length) return alert('Выберите хотя бы один день недели');
    const body = {
      type: $('routineType').value, flightNumber: $('routineNumber').value.trim(), airline: $('routineAirline').value,
      destination: $('routineDest').value.trim(), iataCode: $('routineIata').value.toUpperCase(), country: $('routineCountry').value.trim(),
      time: $('routineTime').value, days, dateFrom: $('routineFrom').value || null, dateTo: $('routineTo').value || null,
      active: $('routineActive').checked
    };
    const r = await fetch(editingRoutineId ? `${ROUTINES_API}/${editingRoutineId}` : ROUTINES_API, {
      method: editingRoutineId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!r.ok) { const d = await r.json().catch(() => ({})); return alert(d.error || 'Не удалось сохранить'); }
    $('routineForm').style.display = 'none'; editingRoutineId = null;
    loadRoutines();
  });
}

window.editRoutine = function (id) {
  const r = routines.find(x => x.id === id);
  if (!r) return;
  editingRoutineId = id;
  $('routineFormTitle').textContent = 'Редактировать постоянный рейс';
  $('routineType').value = r.type; $('routineNumber').value = r.flightNumber; $('routineAirline').value = r.airline;
  $('routineDest').value = r.destination; $('routineIata').value = r.iataCode || ''; $('routineCountry').value = r.country || '';
  $('routineIata').dataset.manual = r.iataCode ? '1' : ''; $('routineCountry').dataset.manual = r.country ? '1' : '';
  $('routineTime').value = r.time; $('routineFrom').value = r.dateFrom || ''; $('routineTo').value = r.dateTo || '';
  $('routineActive').checked = r.active; setDays('daysR', r.days);
  $('routineForm').style.display = 'block';
  $('routineForm').scrollIntoView({ behavior: 'smooth' });
};

window.toggleRoutine = async function (id) {
  const r = routines.find(x => x.id === id);
  if (!r) return;
  await fetch(`${ROUTINES_API}/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !r.active }) });
  loadRoutines();
};

window.deleteRoutine = async function (id) {
  if (!confirm('Удалить постоянный рейс? Будущие рейсы, которые ещё не редактировались вручную, тоже будут удалены.')) return;
  await fetch(`${ROUTINES_API}/${id}`, { method: 'DELETE' });
  loadRoutines();
};

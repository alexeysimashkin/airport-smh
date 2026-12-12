/* Справочник «город → страна». Работает и в браузере (window.SMHGeo), и в Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SMHGeo = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  // код → [название, ISO-2 для флага]
  var C = {
    RU: ['Россия', 'ru'], BY: ['Беларусь', 'by'], KZ: ['Казахстан', 'kz'], UZ: ['Узбекистан', 'uz'],
    TJ: ['Таджикистан', 'tj'], KG: ['Киргизия', 'kg'], AM: ['Армения', 'am'], AZ: ['Азербайджан', 'az'],
    GE: ['Грузия', 'ge'], AB: ['Абхазия', ''], TM: ['Туркменистан', 'tm'], MD: ['Молдова', 'md'],
    TR: ['Турция', 'tr'], AE: ['ОАЭ', 'ae'], QA: ['Катар', 'qa'], EG: ['Египет', 'eg'], CN: ['Китай', 'cn'],
    TH: ['Таиланд', 'th'], VN: ['Вьетнам', 'vn'], IN: ['Индия', 'in'], LK: ['Шри-Ланка', 'lk'],
    MV: ['Мальдивы', 'mv'], ID: ['Индонезия', 'id'], JP: ['Япония', 'jp'], KR: ['Южная Корея', 'kr'],
    MN: ['Монголия', 'mn'], IR: ['Иран', 'ir'], IL: ['Израиль', 'il'], JO: ['Иордания', 'jo'],
    SA: ['Саудовская Аравия', 'sa'], OM: ['Оман', 'om'], KW: ['Кувейт', 'kw'], BH: ['Бахрейн', 'bh'],
    TN: ['Тунис', 'tn'], MA: ['Марокко', 'ma'], CU: ['Куба', 'cu'], DO: ['Доминикана', 'do'],
    MX: ['Мексика', 'mx'], US: ['США', 'us'], CA: ['Канада', 'ca'], BR: ['Бразилия', 'br'],
    DE: ['Германия', 'de'], FR: ['Франция', 'fr'], GB: ['Великобритания', 'gb'], IT: ['Италия', 'it'],
    ES: ['Испания', 'es'], PT: ['Португалия', 'pt'], GR: ['Греция', 'gr'], CY: ['Кипр', 'cy'],
    RS: ['Сербия', 'rs'], ME: ['Черногория', 'me'], HU: ['Венгрия', 'hu'], CZ: ['Чехия', 'cz'],
    PL: ['Польша', 'pl'], AT: ['Австрия', 'at'], CH: ['Швейцария', 'ch'], NL: ['Нидерланды', 'nl'],
    FI: ['Финляндия', 'fi'], SE: ['Швеция', 'se'], NO: ['Норвегия', 'no'], BG: ['Болгария', 'bg'],
    RO: ['Румыния', 'ro'], ET: ['Эфиопия', 'et'], KE: ['Кения', 'ke'], TZ: ['Танзания', 'tz'],
    SC: ['Сейшелы', 'sc'], MU: ['Маврикий', 'mu'], PK: ['Пакистан', 'pk'], AF: ['Афганистан', 'af'],
    SG: ['Сингапур', 'sg'], MY: ['Малайзия', 'my'], KH: ['Камбоджа', 'kh'], PH: ['Филиппины', 'ph']
  };

  // город | IATA | страна | аэропорт (необязательно)
  var RAW = [
    // Россия
    'Москва|SVO|RU|Международный аэропорт Шереметьево','Москва|DME|RU|Международный аэропорт Домодедово',
    'Москва|VKO|RU|Международный аэропорт Внуково','Москва|ZIA|RU|Международный аэропорт Жуковский',
    'Санкт-Петербург|LED|RU|Международный аэропорт Пулково','Псков|PKV|RU|Аэропорт Псков',
    'Сочи|AER|RU|Международный аэропорт Сочи','Краснодар|KRR|RU|Международный аэропорт Краснодар',
    'Геленджик|GDZ|RU|Аэропорт Геленджик','Анапа|AAQ|RU|Аэропорт Анапа','Минеральные Воды|MRV|RU|Аэропорт Минеральные Воды',
    'Ростов-на-Дону|ROV|RU|Аэропорт Платов','Волгоград|VOG|RU|Международный аэропорт Гумрак','Астрахань|ASF|RU|Аэропорт Астрахань',
    'Махачкала|MCX|RU|Аэропорт Уйташ','Грозный|GRV|RU|Аэропорт Грозный','Владикавказ|OGZ|RU|Аэропорт Беслан',
    'Нальчик|NAL|RU','Симферополь|SIP|RU','Калининград|KGD|RU|Аэропорт Храброво','Воронеж|VOZ|RU|Аэропорт Чертовицкое',
    'Нижний Новгород|GOJ|RU|Аэропорт Стригино','Казань|KZN|RU|Международный аэропорт Казань','Уфа|UFA|RU|Международный аэропорт Уфа',
    'Оренбург|REN|RU','Саратов|GSV|RU|Аэропорт Гагарин','Ульяновск|ULY|RU|Аэропорт Баратаевка','Пенза|PEZ|RU','Тольятти|TLK|RU',
    'Самара|KUF|RU|Аэропорт Курумоч','Пермь|PEE|RU|Аэропорт Большое Савино','Ижевск|IJK|RU','Киров|KVX|RU','Йошкар-Ола|JOK|RU',
    'Чебоксары|CSY|RU','Екатеринбург|SVX|RU|Аэропорт Кольцово','Екатеринбург|HBS|RU|Аэропорт Кольцово','Челябинск|CEK|RU|Аэропорт Баландино',
    'Магнитогорск|MQF|RU','Курган|KRO|RU','Тюмень|TJM|RU|Аэропорт Рощино','Тюмень|TUM|RU|Аэропорт Рощино','Тобольск|TOX|RU','Тобольск|RMZ|RU',
    'Сургут|SGC|RU|Аэропорт Сургут','Нижневартовск|NJC|RU|Аэропорт Нижневартовск','Ханты-Мансийск|HMA|RU','Новый Уренгой|NUX|RU',
    'Надым|NYM|RU','Салехард|SLY|RU','Ноябрьск|NOJ|RU','Омск|OMS|RU','Томск|TOF|RU','Новосибирск|OVB|RU|Аэропорт Толмачёво',
    'Кемерово|KEJ|RU','Барнаул|BAX|RU','Красноярск|KJA|RU|Аэропорт Емельяново','Абакан|ABA|RU','Иркутск|IKT|RU','Улан-Удэ|UUD|RU',
    'Чита|HTA|RU','Якутск|YKS|RU','Мирный|MJZ|RU','Владивосток|VVO|RU','Хабаровск|KHV|RU','Благовещенск|BQS|RU',
    'Южно-Сахалинск|UUS|RU','Петропавловск-Камчатский|PKC|RU','Магадан|GDX|RU','Мурманск|MMK|RU','Архангельск|ARH|RU',
    'Сыктывкар|SCW|RU','Ухта|UCT|RU','Нарьян-Мар|NNM|RU','Петрозаводск|PES|RU','Великий Новгород|NVR|RU','Вологда|VGD|RU',
    'Череповец|CEE|RU','Ярославль|IAR|RU','Тула|TYA|RU','Липецк|LPK|RU','Курск|URS|RU','Белгород|EGO|RU','Брянск|BZK|RU',
    'Орёл|OEL|RU','Тамбов|TBW|RU','Норильск|NSK|RU','Тикси|IKS|RU','Анадырь|DYR|RU','Ставрополь|STW|RU','Элиста|ESL|RU',
    // Беларусь, Казахстан, Средняя Азия
    'Минск|MSQ|BY|Национальный аэропорт Минск','Гомель|GME|BY','Брест|BQT|BY','Гродно|GNA|BY','Витебск|VTB|BY','Могилёв|MVQ|BY',
    'Астана|NQZ|KZ|Международный аэропорт Астана','Астана|TSE|KZ','Алматы|ALA|KZ|Международный аэропорт Алматы','Шымкент|CIT|KZ',
    'Караганда|KGF|KZ','Актау|SCO|KZ','Атырау|GUW|KZ','Актобе|AKX|KZ','Костанай|KSN|KZ','Павлодар|PWQ|KZ','Уральск|URA|KZ',
    'Петропавловск|PPK|KZ','Кызылорда|KZO|KZ','Семей|PLX|KZ','Усть-Каменогорск|UKK|KZ',
    'Ташкент|TAS|UZ|Международный аэропорт Ташкент','Самарканд|SKD|UZ','Бухара|BHK|UZ','Фергана|FEG|UZ','Наманган|NMA|UZ',
    'Андижан|AZN|UZ','Нукус|NCU|UZ','Карши|KSQ|UZ','Термез|TMJ|UZ','Ургенч|UGC|UZ','Навои|NVI|UZ',
    'Душанбе|DYU|TJ','Худжанд|LBD|TJ','Бишкек|FRU|KG','Ош|OSS|KG','Ашхабад|ASB|TM','Туркменбаши|KRW|TM',
    // Кавказ, Молдова
    'Ереван|EVN|AM','Баку|GYD|AZ|Международный аэропорт Гейдар Алиев','Гянджа|KVD|AZ','Тбилиси|TBS|GE','Кутаиси|KUT|GE','Батуми|BUS|GE',
    'Сухум|SUI|AB','Кишинёв|KIV|MD','Кишинев|KIV|MD',
    // Турция, Ближний Восток, Африка
    'Стамбул|IST|TR|Аэропорт Стамбул','Стамбул|SAW|TR|Аэропорт Сабиха Гёкчен','Анталья|AYT|TR','Анкара|ESB|TR','Измир|ADB|TR',
    'Бодрум|BJV|TR','Даламан|DLM|TR','Дубай|DXB|AE|Международный аэропорт Дубай','Дубай|DWC|AE','Абу-Даби|AUH|AE',
    'Шарджа|SHJ|AE','Рас-эль-Хайма|RKT|AE','Шарм-эль-Шейх|SSH|EG','Хургада|HRG|EG','Каир|CAI|EG','Марса-Алам|RMF|EG',
    'Доха|DOH|QA','Эр-Рияд|RUH|SA','Джидда|JED|SA','Маскат|MCT|OM','Кувейт|KWI|KW','Манама|BAH|BH','Тегеран|IKA|IR',
    'Тель-Авив|TLV|IL','Амман|AMM|JO','Тунис|TUN|TN','Монастир|MIR|TN','Хаммамет|NBE|TN','Касабланка|CMN|MA','Марракеш|RAK|MA',
    'Аддис-Абеба|ADD|ET','Найроби|NBO|KE','Занзибар|ZNZ|TZ','Маэ|SEZ|SC','Маврикий|MRU|MU','Мале|MLE|MV',
    // Азия
    'Пекин|PEK|CN|Международный аэропорт Пекин Шоуду','Пекин|PKX|CN','Шанхай|PVG|CN','Гуанчжоу|CAN|CN','Санья|SYX|CN','Урумчи|URC|CN',
    'Харбин|HRB|CN','Шэньчжэнь|SZX|CN','Гонконг|HKG|CN','Бангкок|BKK|TH','Пхукет|HKT|TH','Паттайя|UTP|TH','Самуи|USM|TH',
    'Нячанг|CXR|VN','Ханой|HAN|VN','Хошимин|SGN|VN','Фукуок|PQC|VN','Дели|DEL|IN','Мумбаи|BOM|IN','Гоа|GOI|IN',
    'Коломбо|CMB|LK','Денпасар|DPS|ID','Бали|DPS|ID','Токио|NRT|JP','Сеул|ICN|KR','Улан-Батор|ULN|MN',
    'Сингапур|SIN|SG','Куала-Лумпур|KUL|MY','Исламабад|ISB|PK','Кабул|KBL|AF',
    // Европа и Америка
    'Берлин|BER|DE','Франкфурт|FRA|DE','Париж|CDG|FR','Лондон|LHR|GB','Рим|FCO|IT','Милан|MXP|IT','Мадрид|MAD|ES','Барселона|BCN|ES',
    'Лиссабон|LIS|PT','Афины|ATH|GR','Ларнака|LCA|CY','Пафос|PFO|CY','Белград|BEG|RS','Тиват|TIV|ME','Будапешт|BUD|HU',
    'Прага|PRG|CZ','Варшава|WAW|PL','Вена|VIE|AT','Цюрих|ZRH|CH','Амстердам|AMS|NL','Хельсинки|HEL|FI','Стокгольм|ARN|SE',
    'Осло|OSL|NO','София|SOF|BG','Бухарест|OTP|RO','Нью-Йорк|JFK|US','Вашингтон|IAD|US','Лос-Анджелес|LAX|US','Торонто|YYZ|CA',
    'Гавана|HAV|CU','Варадеро|VRA|CU','Пунта-Кана|PUJ|DO','Канкун|CUN|MX','Рио-де-Жанейро|GIG|BR'
  ];

  var list = RAW.map(function (s) {
    var p = s.split('|');
    return { city: p[0], iata: p[1], cc: p[2], airport: p[3] || '' };
  });

  function norm(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
  }

  var byCity = {}, byIata = {};
  list.forEach(function (e) {
    var k = norm(e.city);
    (byCity[k] = byCity[k] || []).push(e);
    if (!byIata[e.iata]) byIata[e.iata] = e;
  });

  function pack(e) {
    if (!e) return null;
    var c = C[e.cc] || ['', ''];
    return { country: c[0], flag: c[1], countryCode: e.cc, airport: e.airport, city: e.city, iata: e.iata };
  }

  /** Определяет страну по городу (и/или коду IATA). */
  function detect(city, iata) {
    var k = norm(city);
    if (k && byCity[k]) {
      var arr = byCity[k], up = String(iata || '').toUpperCase();
      var hit = arr.filter(function (e) { return e.iata === up; })[0] || arr[0];
      return pack(hit);
    }
    if (iata && byIata[String(iata).toUpperCase()]) return pack(byIata[String(iata).toUpperCase()]);
    return null;
  }

  /** Подсказки при вводе: города, начинающиеся с введённого текста. */
  function suggest(q, limit) {
    var k = norm(q); if (!k) return [];
    var seen = {}, out = [];
    list.forEach(function (e) {
      var n = norm(e.city);
      if (n.indexOf(k) === 0 && !seen[n]) { seen[n] = 1; out.push(pack(e)); }
    });
    return out.slice(0, limit || 8);
  }

  function flagFor(countryName) {
    for (var k in C) if (C[k][0] === countryName) return C[k][1];
    return '';
  }

  function allCities() {
    var seen = {}, out = [];
    list.forEach(function (e) { if (!seen[e.city]) { seen[e.city] = 1; out.push(e.city); } });
    return out;
  }

  return { detect: detect, suggest: suggest, flagFor: flagFor, allCities: allCities, countries: C };
});

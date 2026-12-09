// WakeBuddy — бесплатные калькуляторы (/tools/). Без библиотек, без cookies и хранилища: всё считается в браузере.
// Время внутри — минуты от полуночи; показ — 12 или 24 часа (по умолчанию как на устройстве, переключатель внизу карточки).
(() => {
  const d = document;
  const root = d.querySelector('[data-tool]');
  if (!root) return;
  const $ = (selector) => root.querySelector(selector);
  const $$ = (selector) => [...root.querySelectorAll(selector)];
  const DAY = 1440;
  const mod = (m) => ((Math.round(m) % DAY) + DAY) % DAY;
  const pad = (n) => String(n).padStart(2, '0');
  const parse = (value) => { const m = /^(\d{1,2}):(\d{2})/.exec(value || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const hhmm = (m) => { m = mod(m); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let h12 = true;
  try {
    const o = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
    h12 = o.hourCycle ? /h1[12]/.test(o.hourCycle) : o.hour12 !== false;
  } catch (e) { /* старый браузер: 12 часов, как на английской странице */ }
  const fmt = (m) => {
    m = mod(m);
    const h = Math.floor(m / 60), mm = pad(m % 60);
    return h12 ? `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}` : `${pad(h)}:${mm}`;
  };
  const dur = (min) => {
    min = Math.max(0, Math.round(min));
    const h = Math.floor(min / 60), m = min % 60;
    return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
  };
  const hours = (h) => dur(h * 60);
  const now5 = () => { const t = new Date(); return Math.ceil((t.getHours() * 60 + t.getMinutes()) / 5) * 5; };
  const value = (id) => { const el = d.getElementById(id); return el ? el.value : ''; };
  const num = (id, fallback = 0) => { const v = parseFloat(String(value(id)).replace(',', '.')); return Number.isFinite(v) ? v : fallback; };
  const checked = (name) => { const el = root.querySelector(`input[name="${name}"]:checked`); return el ? el.value : ''; };

  // Даты: «Fri, Dec 12» на английском, без часовых поясов (даты — локальные дни пользователя).
  const dateFmt = (() => { try { return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); } catch (e) { return null; } })();
  const dayName = (date) => (dateFmt ? dateFmt.format(date) : date.toDateString().slice(0, 10));
  const isoDay = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const fromIso = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

  // Кнопка App Store под результатом: заголовок с выбранным временем (без обещаний поставить будильник за вас).
  const ctaLead = $('[data-cta]');
  const ctaText = ctaLead ? ctaLead.textContent : '';
  const setCta = (time) => { if (ctaLead) ctaLead.textContent = time == null ? ctaText : `Set ${fmt(time)} in WakeBuddy.`; };

  // Копирование времени
  const live = d.createElement('p');
  live.className = 'sr';
  live.setAttribute('aria-live', 'polite');
  root.append(live);
  const copy = (text, button) => {
    const done = () => {
      const label = button.textContent;
      button.textContent = 'Copied';
      live.textContent = `Copied ${text}`;
      setTimeout(() => { button.textContent = label; }, 1400);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => fallback(text) && done());
    else if (fallback(text)) done();
  };
  const fallback = (text) => {
    const area = d.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    d.body.append(area);
    area.select();
    let ok = false;
    try { ok = d.execCommand('copy'); } catch (e) { ok = false; }
    area.remove();
    return ok;
  };
  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || !root.contains(button)) return;
    if (button.hasAttribute('data-copy')) copy(button.getAttribute('data-copy'), button);
    else if (button.dataset.now) { const input = d.getElementById(button.dataset.now); input.value = hhmm(now5()); input.dispatchEvent(new Event('input', { bubbles: true })); }
    else if (button.dataset.step) {
      const input = d.getElementById(button.dataset.for);
      const step = parseFloat(button.dataset.step);
      const min = parseFloat(input.min), max = parseFloat(input.max);
      const next = Math.min(max, Math.max(min, (parseFloat(input.value) || 0) + step));
      input.value = String(Math.round(next * 100) / 100);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (button.dataset.hc) { h12 = button.dataset.hc === '12'; syncHc(); render(); }
  });
  const syncHc = () => $$('[data-hc]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.hc === '12') === h12)));

  // Файл .ics: напоминания в календаре на время будильников (это не будильник — так и написано рядом с кнопкой).
  const ics = (events, name) => {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const local = (date, m) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`;
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WakeBuddy//Free sleep tools//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    events.forEach((ev, i) => lines.push('BEGIN:VEVENT', `UID:${stamp}-${i}@wakebuddy.app`, `DTSTAMP:${stamp}`, `DTSTART:${local(ev.date, ev.time)}`,
      'DURATION:PT15M', `SUMMARY:${ev.title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${ev.title}`, 'END:VALARM', 'END:VEVENT'));
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
    const a = d.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    d.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  const ageRange = (id) => {
    const option = d.getElementById(id).selectedOptions[0];
    const lo = parseFloat(option.dataset.lo), hi = option.dataset.hi ? parseFloat(option.dataset.hi) : null;
    return { lo, hi, who: option.dataset.who, need: option.dataset.need };
  };
  const tag = (text) => `<span class="t-tag">${esc(text)}</span>`;
  const copyButton = (time) => `<button class="t-copy btn ghost" type="button" data-copy="${esc(fmt(time))}" aria-label="Copy ${esc(fmt(time))}">Copy</button>`;

  const tools = {
    // Калькулятор сна: от будильника назад или от отбоя вперёд, целыми циклами + время на засыпание.
    'sleep-calculator'() {
      const mode = checked('mode');
      $$('[data-mode-label]').forEach((el) => { el.hidden = el.dataset.modeLabel !== mode; });
      const t = parse(value('sc-time'));
      const lat = num('sc-lat', 15), cycle = num('sc-cycle', 90);
      const age = ageRange('sc-age');
      const lead = $('[data-lead]'), list = $('[data-opts]');
      $('[data-need]').textContent = `Recommended for ${age.who}: ${age.need} of sleep (CDC). Times include ${dur(lat)} to fall asleep.`;
      if (t == null) { lead.textContent = 'Enter a time to see your options.'; list.innerHTML = ''; setCta(null); return; }
      const upper = (age.hi == null ? age.lo + 2.5 : age.hi) * 60 + 6;
      const opts = [];
      for (let n = 3; n <= 8; n++) {
        const sleep = n * cycle;
        if (sleep < age.lo * 60 - 96 || sleep > upper) continue;
        opts.push({ n, sleep, ok: sleep >= age.lo * 60, time: mode === 'wake' ? t - lat - sleep : t + lat + sleep });
      }
      const best = opts.find((o) => o.ok);
      if (mode === 'wake') opts.sort((a, b) => b.n - a.n);
      lead.innerHTML = mode === 'wake'
        ? `To wake up at <b>${esc(fmt(t))}</b>, turn the lights off at:`
        : `In bed at <b>${esc(fmt(t))}</b>? Set your alarm for:`;
      list.innerHTML = opts.map((o) => `<li class="t-opt${o === best ? ' best' : o.ok ? '' : ' short'}">`
        + `<span class="t-time-v">${esc(fmt(o.time))}</span>`
        + `<span class="t-meta">${tag(o === best ? 'Suggested' : o.ok ? 'Enough sleep' : 'Short night')}${o.n} cycles · ${dur(o.sleep)} asleep</span>`
        + copyButton(o.time) + '</li>').join('');
      setCta(mode === 'wake' ? t : best ? best.time : null);
    },

    // Сон днём: лёг + засыпание + сам сон (длины — минуты сна, как в исследовании Brooks & Lack).
    'nap-calculator'() {
      const t = parse(value('nap-start'));
      const len = +checked('len') || 20, lat = num('nap-lat', 10);
      const big = $('[data-big]'), sub = $('[data-sub]'), button = $('.t-out [data-copy]');
      if (t == null) { big.textContent = '–'; sub.textContent = 'Enter the time you lie down.'; setCta(null); return; }
      const alarm = t + lat + len;
      big.textContent = fmt(alarm);
      sub.textContent = `${fmt(t)} lie down · about ${dur(lat)} to fall asleep · ${dur(len)} of sleep. ${dur(lat + len)} in total.`;
      button.setAttribute('data-copy', fmt(alarm));
      $('[data-warn]').textContent = len >= 90 ? 'Long daytime naps may make it harder to sleep at night (CDC). For a quick boost, 10–20 minutes is enough.' : '';
      setCta(alarm);
    },

    // Последний кофе (Gardiner 2023: 8,8 ч для ~107 мг, 13,2 ч для 217,5 мг) и остаток к отбою при полувыведении 3–6 ч.
    'caffeine-cutoff-calculator'() {
      const bed = parse(value('cf-bed'));
      const list = $('[data-cut]');
      if (bed == null) { list.innerHTML = '<li class="t-note">Enter your bedtime.</li>'; return; }
      const rows = [
        { time: bed - 528, label: 'Regular cup of coffee', meta: 'about 107 mg · 8 h 48 min before bed', best: true },
        { time: bed - 792, label: 'Big dose', meta: 'about 217.5 mg, like a large coffee-shop cup or pre-workout · 13 h 12 min before bed' },
      ];
      list.innerHTML = rows.map((r) => `<li class="t-opt${r.best ? ' best' : ''}"><span class="t-time-v">${esc(fmt(r.time))}</span>`
        + `<span class="t-meta">${tag(r.label)}last one by then · ${esc(r.meta)}</span>${copyButton(r.time)}</li>`).join('');

      const mg = Math.max(0, num('cf-mg', 0)), at = parse(value('cf-at'));
      $$('[data-mg]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.mg === mg)));
      const left = $('[data-left]'), leftSub = $('[data-left-sub]'), chart = $('[data-chart]');
      if (at == null || !mg) { left.textContent = '–'; leftSub.textContent = 'Enter an amount and a time.'; chart.innerHTML = ''; return; }
      const gap = mod(bed - at) / 60;  // часы от напитка до сна (через полночь тоже)
      const rest = (h, half) => mg * Math.pow(0.5, h / half);
      const lo = rest(gap, 3), hi = rest(gap, 6);
      left.textContent = `${Math.round(lo)}–${Math.round(hi)} mg`;
      leftSub.textContent = `${mg} mg at ${fmt(at)}, bed at ${fmt(bed)}: ${dur(gap * 60)} later, about ${Math.round(lo / mg * 100)}–${Math.round(hi / mg * 100)}% may still be in your body, assuming a half-life of 3 to 6 hours.`;
      // График: полоса между кривыми для 3 и 6 часов, отметка — отбой.
      const W = 320, H = 150, L = 4, R = 4, T = 12, B = 22;
      const span = Math.min(24, Math.max(gap + 2, 8));
      const x = (h) => L + h / span * (W - L - R), y = (v) => T + (1 - v / mg) * (H - T - B);
      const pts = (half) => Array.from({ length: 49 }, (_, i) => { const h = i / 48 * span; return `${x(h).toFixed(1)},${y(rest(h, half)).toFixed(1)}`; });
      const top = pts(6), bottom = pts(3).reverse();
      const bx = x(gap);
      const anchor = bx > W - 60 ? 'end' : bx < 60 ? 'start' : 'middle';
      chart.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img"><path d="M${L},${T}H${W - R}M${L},${H - B}H${W - R}" stroke="rgba(255,255,255,.1)" fill="none"/>`
        + `<polygon points="${top.concat(bottom).join(' ')}" fill="rgba(255,179,71,.28)"/>`
        + `<polyline points="${top.join(' ')}" fill="none" stroke="#FFB347" stroke-width="1.5"/><polyline points="${pts(3).join(' ')}" fill="none" stroke="#FFB347" stroke-width="1.5" stroke-dasharray="3 3"/>`
        + `<line x1="${bx}" x2="${bx}" y1="${T - 6}" y2="${H - B}" stroke="#F6F3FF" stroke-width="1.5"/>`
        + `<text x="${L}" y="${H - 6}">${esc(fmt(at))}</text><text x="${bx}" y="${H - 6}" text-anchor="${anchor}">bed ${esc(fmt(bed))}</text>`
        + `<text x="${W - R}" y="${T - 2}" text-anchor="end">${mg} mg</text></svg>`;
    },

    // Сколько спал: от отбоя до подъёма (через полночь), минус засыпание и бодрствование ночью.
    'sleep-hours-calculator'() {
      const bed = parse(value('sh-bed')), wake = parse(value('sh-wake'));
      const lat = num('sh-lat', 0), awake = num('sh-awake', 0);
      const age = ageRange('sh-age');
      const big = $('[data-big]'), sub = $('[data-sub]'), verdict = $('[data-verdict]'), gauge = $('[data-gauge]');
      if (bed == null || wake == null) { big.textContent = '–'; sub.textContent = 'Enter both times.'; verdict.textContent = ''; return; }
      const inBed = mod(wake - bed);
      if (!inBed) { big.textContent = '–'; sub.textContent = 'Bedtime and wake-up time are the same.'; verdict.textContent = ''; return; }
      const slept = Math.max(0, inBed - lat - awake);
      big.textContent = dur(slept);
      sub.textContent = `${fmt(bed)} to ${fmt(wake)}: ${dur(inBed)} in bed, minus ${dur(lat + awake)} awake.`;
      const lo = age.lo * 60, hi = age.hi == null ? null : age.hi * 60;
      verdict.textContent = slept < lo
        ? `That’s ${dur(lo - slept)} short of the ${age.need} recommended for ${age.who}.`
        : hi != null && slept > hi
          ? `That’s above the ${age.need} recommended for ${age.who}. Once in a while is fine; if you regularly need much more, mention it to a doctor.`
          : `That’s within the ${age.need} recommended for ${age.who}.`;
      const max = 14 * 60, pct = (m) => Math.min(100, m / max * 100);
      gauge.querySelector('.t-range').style.cssText = `left:${pct(lo)}%;width:${pct(hi == null ? lo + 120 : hi) - pct(lo)}%`;
      gauge.querySelector('.t-mark').style.left = pct(slept) + '%';
      setCta(wake);
    },

    // Недосып за неделю: цель × 7 − сумма; ночи сверх цели засчитываются.
    'sleep-debt-calculator'() {
      const target = num('sd-target', 7);
      const nights = [1, 2, 3, 4, 5, 6, 7].map((i) => Math.min(16, Math.max(0, num('sd-n' + i, 0))));
      const total = nights.reduce((a, b) => a + b, 0);
      const debt = target * 7 - total;
      const under = nights.filter((h) => h < target).length;
      $('[data-kicker]').textContent = debt > 0 ? 'Sleep debt this week' : 'No sleep debt this week';
      $('[data-big]').textContent = hours(Math.abs(debt));
      $('[data-sub]').textContent = (debt > 0 ? `Below your ${hours(target)} target over 7 nights. ` : `${debt < 0 ? 'Above' : 'Exactly at'} your ${hours(target)} target over 7 nights. `)
        + `Average: ${hours(total / 7)} a night. Nights under target: ${under} of 7.`;
      const top = Math.max(12, target + 1, ...nights);
      $('[data-bars]').innerHTML = nights.map((h) => `<i class="${h < target ? 'under' : ''}" style="height:${(h / top * 100).toFixed(1)}%"></i>`).join('')
        + `<span class="t-line" style="bottom:${(target / top * 100).toFixed(1)}%"></span>`;
    },

    // Смена часовых поясов: до поездки ±1 час в день (CDC: 2–3 дня), после — 1 ч/день на восток, 1,5 ч/день на запад.
    'jet-lag-calculator'() {
      const dir = checked('dir');
      const zones = Math.min(12, Math.max(1, Math.round(num('jl-zones', 6))));
      const wake = parse(value('jl-wake')), bed = parse(value('jl-bed'));
      const shortTrip = d.getElementById('jl-short').checked;
      const depart = fromIso(value('jl-date'));
      const plan = $('[data-plan]'), arrive = $('[data-arrive]'), icsButton = $('[data-ics]');
      const sign = dir === 'east' ? -1 : 1;
      if (wake == null || bed == null) { plan.innerHTML = '<p class="t-note">Enter your usual wake-up time and bedtime.</p>'; arrive.innerHTML = ''; return; }
      if (shortTrip) {
        plan.innerHTML = `<p class="t-sec">Short trip</p><p class="t-verdict">Stay on home time. For trips of less than 2 days, the CDC suggests not adapting: keep sleep, activity and meals on your home schedule.</p>`;
        arrive.innerHTML = '';
        icsButton.hidden = true;
        steps = [];
        setCta(wake);
        return;
      }
      const pre = Math.min(+value('jl-pre') || 0, zones);
      steps = [];
      for (let i = 1; i <= pre; i++) {
        const night = depart ? addDays(depart, i - pre - 1) : null;
        steps.push({ night, morning: night ? addDays(night, 1) : null, label: `Day −${pre - i + 1}`, bed: bed + sign * 60 * i, wake: wake + sign * 60 * i });
      }
      plan.innerHTML = pre
        ? `<p class="t-sec">Before the trip: ${dir === 'east' ? 'earlier' : 'later'} by 1 hour a day</p>`
          + '<table class="t-plan"><thead><tr><th scope="col">Night</th><th scope="col">Bedtime</th><th scope="col">Alarm</th></tr></thead><tbody>'
          + steps.map((s) => `<tr><td>${s.night ? esc(dayName(s.night)) : s.label}</td><td><b>${esc(fmt(s.bed))}</b></td><td><b>${esc(fmt(s.wake))}</b></td></tr>`).join('')
          + '</tbody></table>'
        : '<p class="t-note">No shifting before the trip. You can still set the first alarm on local time.</p>';
      icsButton.hidden = !pre || !depart;
      const rate = dir === 'east' ? 1 : 1.5;
      const half = (h) => Math.round(h / rate * 2) / 2;
      const best = half(zones - pre), none = half(zones);
      const span = best === none ? `≈ ${none}` : `≈ ${best}–${none}`;
      const lightTip = dir === 'west'
        ? '<li><b>Light:</b> avoid bright light early in the morning; evening light helps (CDC).</li>'
        : zones >= 8
          ? '<li><b>Light:</b> after a jump this big, researchers suggest avoiding sunlight before midday and getting it in the 3–6 hours after midday for the first few days.</li>'
          : '<li><b>Light:</b> get bright light early in the morning and avoid it in the evening (CDC).</li>';
      arrive.innerHTML = `<p class="t-sec">After you land</p>`
        + `<p class="t-big">${span} day${none === 1 ? '' : 's'}</p>`
        + `<p class="t-sub">Rough time for your body clock to catch up, at the CDC’s average of ${rate} h a day ${dir === 'east' ? 'after flying east' : 'after flying west'}.`
        + (pre ? ` The lower number assumes your body clock fully follows the ${pre}-hour pre-trip shift; in dim light it may follow only partly.` : '')
        + ` The AASM’s rule of thumb: about ${zones} day${zones === 1 ? '' : 's'}, one per time zone. Averages; people differ.</p>`
        + '<ul class="t-tips">'
        + `<li><b>Alarm:</b> ${esc(fmt(wake))} local time from the first morning.</li>`
        + `<li><b>Naps:</b> short, 20–30 minutes.</li>`
        + `<li><b>Caffeine:</b> none after ${esc(fmt(bed - 360))} local, 6 hours before bed (CDC).</li>`
        + lightTip + '</ul>';
      setCta(steps.length ? steps[0].wake : wake);
    },

    // Вставать раньше: шаг в день до цели, отбой держит выбранную длину сна.
    'wake-up-earlier-calculator'() {
      const now = parse(value('we-now')), goal = parse(value('we-goal'));
      const step = num('we-step', 30), sleep = num('we-sleep', 8) * 60;
      const start = fromIso(value('we-start'));
      const lead = $('[data-lead]'), plan = $('[data-plan]'), icsButton = $('[data-ics]');
      steps = [];
      if (now == null || goal == null) { lead.textContent = 'Enter both times.'; plan.innerHTML = ''; icsButton.hidden = true; return; }
      let diff = mod(goal - now);
      if (diff > 720) diff -= DAY;  // короткий путь: 8:00 → 6:30 — на 90 минут раньше, а не на 22,5 часа позже
      if (!diff) { lead.textContent = 'You already wake up at that time. Keep it every day.'; plan.innerHTML = ''; icsButton.hidden = true; setCta(goal); return; }
      const sign = Math.sign(diff), count = Math.ceil(Math.abs(diff) / step);
      for (let i = 1; i <= count; i++) {
        const wake = now + sign * Math.min(i * step, Math.abs(diff));
        const morning = start ? addDays(start, i - 1) : null;
        steps.push({ morning, label: `Day ${i}`, wake, bed: wake - sleep, goal: i === count });
      }
      lead.innerHTML = `<b>${count} day${count === 1 ? '' : 's'}</b> to move from ${esc(fmt(now))} to ${esc(fmt(goal))}, ${dur(Math.abs(diff))} ${sign < 0 ? 'earlier' : 'later'} in ${dur(step)} steps. Bedtime keeps ${dur(sleep)} of sleep.`;
      plan.innerHTML = '<table class="t-plan"><thead><tr><th scope="col">Morning</th><th scope="col">Bedtime</th><th scope="col">Alarm</th></tr></thead><tbody>'
        + steps.map((s) => `<tr${s.goal ? ' class="goal"' : ''}><td>${s.morning ? esc(dayName(s.morning)) : s.label}</td><td><b>${esc(fmt(s.bed))}</b></td><td><b>${esc(fmt(s.wake))}</b></td></tr>`).join('')
        + '</tbody></table>'
        + `<p class="t-note">After that: ${esc(fmt(goal))} every day, weekends included. Get bright light soon after the alarm.</p>`;
      icsButton.hidden = !start;
      setCta(steps[0].wake);
    },
  };

  let steps = [];
  const name = root.dataset.tool;
  const run = tools[name];
  if (!run) return;
  const render = () => { try { run(); } catch (e) { /* неверный ввод не должен ломать страницу */ } };

  // Значения по умолчанию, которые зависят от «сегодня»
  const today = new Date();
  const dateInput = $('input[type="date"]');
  if (dateInput && !dateInput.value) dateInput.value = isoDay(addDays(today, name === 'jet-lag-calculator' ? 7 : 1));
  if (name === 'nap-calculator') d.getElementById('nap-start').value = hhmm(now5());
  if (name === 'sleep-debt-calculator') {
    // «Mon night» … «Sun night (last night)»: ночь 7 — вчерашняя.
    const short = (() => { try { return new Intl.DateTimeFormat('en-US', { weekday: 'short' }); } catch (e) { return null; } })();
    $$('[data-night]').forEach((label) => {
      const i = +label.dataset.night;
      const night = addDays(today, i - 8);
      if (short) label.textContent = `${short.format(night)} night${i === 7 ? ' (last)' : ''}`;
    });
  }
  // Режим «ложусь сейчас»: подставить текущее время, если пользователь его ещё не трогал.
  if (name === 'sleep-calculator') {
    const time = d.getElementById('sc-time');
    let touched = false;
    time.addEventListener('input', () => { touched = true; });
    root.addEventListener('change', (event) => {
      if (event.target.name !== 'mode' || touched) return;
      time.value = event.target.value === 'bed' ? hhmm(now5()) : '07:00';
    });
  }
  $$('[data-mg]').forEach((b) => b.addEventListener('click', () => { d.getElementById('cf-mg').value = b.dataset.mg; render(); }));
  const icsButton = $('[data-ics]');
  if (icsButton) icsButton.addEventListener('click', () => {
    const jet = name === 'jet-lag-calculator';
    const events = steps.filter((s) => s.morning).map((s) => ({ date: s.morning, time: mod(s.wake), title: `Wake up ${fmt(s.wake)} (${jet ? 'jet lag plan' : 'earlier wake-up plan'})` }));
    if (events.length) ics(events, jet ? 'jet-lag-alarms.ics' : 'wake-up-earlier-alarms.ics');
  });
  // Enter в поле не отправляет ничего — считать и так считается на ходу.
  root.addEventListener('keydown', (event) => { if (event.key === 'Enter' && event.target.matches('input:not([type="checkbox"]):not([type="radio"])')) event.target.blur(); });
  root.addEventListener('input', render);
  root.addEventListener('change', render);
  syncHc();
  render();
})();
